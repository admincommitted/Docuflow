import fs from 'node:fs';
import mssql from 'mssql';
import { and, eq, sql } from 'drizzle-orm';
import { db, pool } from '../../../config/database.js';
import { emailConfiguration } from '../../../db/schema/index.js';
import { BadRequestError, NotFoundError } from '../../../core/http/index.js';
import { dmyDayList } from '../../../core/sql/dmyDays.js';
import { RECORD_TYPES, ROW_DOCUMENTS } from './operation.constants.js';
import { toShipmentRow } from './operation.mapper.js';
import { physicalPathOf } from './operation.files.js';

const MAX_ROWS = 5000;
const LONG_RANGE_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;

const execObjects = (query) => db.execute(query, 'objects');

// The columns of the old list procedures (Shipping_BY_Date, AllBEO, AllLEO, ViewReleaseOrHandoverAtOperation) without
// df.currStatus: the whole DSR history, ~40% of a list, and the grid never shows it.
const SHIPMENT_COLUMNS = [
  'BE_Or_SE_Type',
  'Job_Id',
  'Port_Code',
  'ImporterExporter_Name',
  'PKG',
  'WT',
  'Port_Of_Final_Destination',
  'BE_Or_SE_No',
  'BE_Or_SE_Date',
  'Invoice_No',
  'INV_Value',
  'TOT_ASS_Val',
  'FOB_Value',
  'Description',
  'MAWB_NO',
  'HAWB_No',
  'IGM_No',
  'IGM_Date',
  'Total_Duty',
  'Scheme_Desc',
  'Reward_Benefit',
  'Email_Configuration_Pdf_Url',
  'Email_Configuration_Id',
  'Leo_date',
  'eGatepass_Date AS Gatepass_Date',
  'gatepass_url',
  'dutyValue',
  'customCopyPath',
  'IsDocumentUploaded',
  'isExpenseFilled',
  'isClose',
  'emailFirstCopy_Pdf',
  'isDocketUploaded',
  'clientId',
  'clientName AS partyName',
  'shipmentStatus',
  'Docket_No',
  'gatepassNo',
  'Record_Type',
  'fileById',
  'fileByName',
  'containerNo',
];

const SEARCH_COLUMNS = [
  'Job_Id',
  'BE_Or_SE_No',
  'MAWB_NO',
  'HAWB_No',
  'Docket_No',
  'ImporterExporter_Name',
  'clientName',
];

const varchar = (value, length) => sql`CAST(${value} AS varchar(${sql.raw(String(length))}))`;

const searchFilter = (search, length) =>
  sql` AND (${sql.join(
    SEARCH_COLUMNS.map((column) => sql`e.${sql.raw(column)} LIKE '%' + ${varchar(search, length)} + '%'`),
    sql` OR `,
  )})`;

const portFilter = (shipmentType, length, strict) =>
  sql`${strict ? sql` AND e.Port_Code IS NOT NULL AND e.Port_Code <> ''` : sql``}
    AND e.Port_Code IN (SELECT Port_Code FROM fun_GetPortCodes(${varchar(shipmentType, length)}))`;

const boeTypeFilter = (boeType, length) => sql` AND LTRIM(RTRIM(e.BE_Or_SE_Type)) = ${varchar(boeType, length)}`;

const LOCATION_APPLY = sql`
  OUTER APPLY (SELECT TOP 1 currentlocation FROM UlipLdbTrackLog ultl
    WHERE ultl.be_or_se_no = e.be_or_se_no AND ultl.be_or_se_date = e.be_or_se_date ORDER BY ultl.id DESC) ultl`;

/**
 * The rows of the old date-list procedures, written by hand. They compare CONVERT(date, BE_Or_SE_Date, 105), a convert
 * on each of ~600k rows, and join ExpenseDetails only to GROUP BY ~50 columns back out of it; here the date is matched
 * as text and the dsrForm / tracking joins are their own. `released` keeps the ExpenseDetails join:
 * ViewReleaseOrHandoverAtOperation has no GROUP BY, so it lists a job once per expense line.
 */
function shipmentListQuery({ dateMatch, recordType, top, omit = [], released = false, filters = [], count = false }) {
  const from = sql`
    FROM Email_Configuration e
    ${released ? sql`LEFT JOIN ExpenseDetails ex ON e.BE_or_SE_No = ex.BE_or_SE_No AND e.BE_Or_SE_Date = ex.BE_Or_SE_Date` : sql``}
    LEFT JOIN dsrForm df ON df.boeno = e.BE_or_SE_No AND CAST(df.boeFilled AS DATE) = CONVERT(DATE, e.BE_Or_SE_Date, 105)`;
  const where = sql`WHERE ${dateMatch} AND e.Record_Type = ${varchar(recordType, 100)}${sql.join(filters, sql``)}`;
  // the tracking OUTER APPLY gives at most one row, so it never changes the count
  if (count) return sql`SELECT COUNT(*) AS total ${from} ${where}`;
  const columns = SHIPMENT_COLUMNS.filter((column) => !omit.includes(column)).map((column) => `e.${column}`);
  const withLocation = !omit.includes('currentlocation');
  // that procedure is not dynamic SQL, so its '''' is a quote character and not an empty text
  const blankUser = released ? "''''" : "''";
  return sql`
    SELECT ${top ? sql.raw(`TOP (${top})`) : sql``} ${sql.raw(columns.join(', '))},
      df.planingStatus, df.boeStatus, df.id AS dsrFormId, ${withLocation ? sql`ultl.currentlocation,` : sql``}
      CASE WHEN df.updated_by IS NULL OR df.updated_by = ${sql.raw(blankUser)} THEN df.created_by ELSE df.updated_by END
        AS updated_by
    ${from}
    ${withLocation ? LOCATION_APPLY : sql``}
    ${where}
    ORDER BY e.Email_Configuration_Id DESC`;
}

/** AllBEO / AllLEO: today's shipments (India date), at most 1000, with each procedure's own columns. */
const todayQuery = (recordTypeKey, recordType) =>
  shipmentListQuery({
    dateMatch: sql`e.BE_Or_SE_Date = CONVERT(varchar(10), CAST(DATEADD(MINUTE, 330, GETUTCDATE()) AS DATE), 105)`,
    recordType,
    top: 1000,
    omit: recordTypeKey === 'import' ? ['Invoice_No'] : ['BE_Or_SE_Type', 'currentlocation'],
  });

/**
 * Shipping_BY_Date. A range over a month asks for the first MAX_ROWS + 1 rows (+ a count when capped): the newest rows
 * are read first and a 93-day Export list (~15k rows) reads 33k pages, not 165k. A shorter range has fewer rows than
 * that, and there the row limit makes SQL Server read the whole table backwards, so it gets no limit.
 */
const dateRangeQuery = (recordType, query, days, { top, count = false } = {}) =>
  shipmentListQuery({
    dateMatch: sql`e.BE_Or_SE_Date IN (${days})`,
    recordType,
    top,
    count,
    filters: [
      query.shipmentType !== 'both' && portFilter(query.shipmentType, 100, true),
      query.boeType != null && boeTypeFilter(query.boeType, 100),
      query.search != null && searchFilter(query.search, 100),
    ].filter(Boolean),
  });

/** ViewReleaseOrHandoverAtOperation, first MAX_ROWS + 1 rows: the planned (released) jobs. */
const releasedQuery = (recordType, query, days) =>
  shipmentListQuery({
    dateMatch: sql`e.BE_Or_SE_Date IN (${days})`,
    recordType,
    top: MAX_ROWS + 1,
    released: true,
    filters: [
      sql` AND df.planingStatus IS NOT NULL`,
      query.shipmentType !== 'both' && portFilter(query.shipmentType, 50, false),
      query.boeType != null && boeTypeFilter(query.boeType, 200),
      query.search != null && searchFilter(query.search, 200),
    ].filter(Boolean),
  });

/** BEObyPara / LEObyPara, first page of MAX_ROWS + 1 rows (the procedure pages when both are given) + its count. */
async function paramSearch(procedure, query) {
  const { recordsets } = await pool
    .request()
    .input('para', mssql.NVarChar(500), query.search)
    .input('paraType', mssql.NVarChar(500), query.paramField ?? null)
    .input('PageNo', mssql.Int, 1)
    .input('PageSize', mssql.Int, MAX_ROWS + 1)
    .execute(procedure);
  const rows = recordsets[0] ?? [];
  return { rows, total: Number(recordsets[1]?.[0]?.TotalCount ?? rows.length) };
}

/** The list for one record type: the same rows as the old stored procedures (old pages) give. */
export async function listShipments(recordTypeKey, query) {
  const { recordType, paramProcedure } = RECORD_TYPES[recordTypeKey];
  let rows;
  let total;

  if (query.mode === 'today') {
    rows = await execObjects(todayQuery(recordTypeKey, recordType));
  } else if (query.mode === 'pending' || query.mode === 'released') {
    if (recordTypeKey !== 'import') throw new BadRequestError('Release lists are only for Import');
    if (query.mode === 'pending') {
      rows = await execObjects(sql`EXEC ViewReleasePendingAtOperation`);
    } else {
      const days = dmyDayList(query.from, query.to);
      rows = days ? await execObjects(releasedQuery(recordType, query, days)) : [];
    }
  } else if (query.mode === 'param') {
    ({ rows, total } = await paramSearch(paramProcedure, query));
  } else if (query.mode === 'gatepass') {
    if (recordTypeKey !== 'import') throw new BadRequestError('Gatepass date search is only for Import');
    // named parameters: the old app passed them by position and put the Export search text into @boeSbType
    rows = await execObjects(sql`EXEC BEO_BY_GATEPASS_DATE
      @from = ${query.from}, @to = ${query.to}, @record_type = ${recordType},
      @shipment_type = ${query.shipmentType}, @boeSbType = ${query.boeType}, @searchPara = ${query.search}`);
  } else {
    const days = dmyDayList(query.from, query.to);
    const top = Date.parse(query.to) - Date.parse(query.from) > LONG_RANGE_DAYS * DAY_MS ? MAX_ROWS + 1 : undefined;
    rows = days ? await execObjects(dateRangeQuery(recordType, query, days, { top })) : [];
    // a capped list gets its full count from a second, narrow query (no tracking lookups, no wide columns)
    if (top && rows.length > MAX_ROWS) {
      [{ total }] = await execObjects(dateRangeQuery(recordType, query, days, { count: true }));
    }
  }

  total ??= rows.length;
  const shipments = rows.slice(0, MAX_ROWS).map(toShipmentRow);
  return { shipments, total, truncated: total > MAX_ROWS };
}

async function shipmentById(recordTypeKey, id) {
  const [shipment] = await db
    .select({
      id: emailConfiguration.emailConfigurationId,
      beNo: emailConfiguration.beOrSENo,
      customCopyPath: emailConfiguration.customCopyPath,
      emailFirstCopy_Pdf: emailConfiguration.emailFirstCopyPdf,
      Email_Configuration_Pdf_Url: emailConfiguration.emailConfigurationPdfUrl,
      gatepass_url: emailConfiguration.gatepassUrl,
    })
    .from(emailConfiguration)
    .where(
      and(
        eq(emailConfiguration.emailConfigurationId, id),
        eq(emailConfiguration.recordType, RECORD_TYPES[recordTypeKey].recordType),
      ),
    );
  if (!shipment) throw new NotFoundError('Shipment not found');
  return shipment;
}

function existingFile(storedPath) {
  const fullPath = physicalPathOf(storedPath);
  if (!fullPath || !fs.existsSync(fullPath)) {
    throw new NotFoundError('File not found.');
  }
  return fullPath;
}

/** One document of a row by its kind (never by a path the browser sends). */
export async function documentOf(recordTypeKey, id, kind) {
  const column = ROW_DOCUMENTS[kind];
  if (!column) throw new BadRequestError('Unknown document');
  const shipment = await shipmentById(recordTypeKey, id);
  return existingFile(shipment[column]);
}

/** The supporting documents uploaded for a row (old "Docs" zip), as paths that exist on this server. */
export async function supportingDocumentsOf(recordTypeKey, id) {
  const shipment = await shipmentById(recordTypeKey, id);
  // as old downloadSupporting, but the old console pages saved their documents under the console's own id in the same
  // column, so a console document whose number is not this job's is left out of the job's zip
  const rows = await execObjects(sql`
    SELECT sd.Docs_Url FROM ShippingDocs sd
    WHERE sd.Email_Configuration_Id = ${id}
      AND NOT EXISTS (SELECT 1 FROM consoleShipment cs
        WHERE cs.id = sd.Email_Configuration_Id AND cs.shipmentNo = sd.BE_or_SE_No
          AND ISNULL(sd.BE_or_SE_No, '') <> ISNULL(${shipment.beNo}, ''))`);
  const files = rows
    .map((row) => physicalPathOf(row.Docs_Url ?? row.docs_Url ?? row.docsUrl))
    .filter((fullPath) => fullPath && fs.existsSync(fullPath));
  if (!files.length) throw new NotFoundError('No supporting documents found for this row.');
  return { files, zipName: `${String(shipment.beNo || id).replace(/[^\w-]/g, '_')}_documents.zip` };
}
