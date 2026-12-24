import fs from 'node:fs';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { emailConfiguration } from '../../../db/schema/index.js';
import { BadRequestError, NotFoundError } from '../../../core/http/index.js';
import { dmyDayList } from '../../../core/sql/dmyDays.js';
import { RECORD_TYPES, ROW_DOCUMENTS } from './operation.constants.js';
import { toShipmentRow } from './operation.mapper.js';
import { portIs } from './portMode.js';
import { HAS_GATEPASS, IS_OUT, JOB_DSR, RELEASE_PENDING } from './releaseStage.sql.js';
import { physicalPathOf } from './operation.files.js';
import {
  UPLOAD_DOC_TYPES,
  delayOf,
  docTypeBits,
  indiaToday,
  missingDocsOf,
  needsUploadedDocs,
} from './operation.insights.js';
import { firstDocIdFor, refreshDocsIndex, uploadedDocCounts } from './operation.docsIndex.js';

const MAX_ROWS = 5000;
const LONG_RANGE_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_MODES = ['date', 'released', 'gatepass'];

const execObjects = (query) => db.execute(query, 'objects');

// The columns of the old list procedures (Shipping_BY_Date, AllBEO, AllLEO, ViewReleaseOrHandoverAtOperation) without
// df.currStatus: the whole DSR history, ~40% of a list, and the grid never shows it.
export const SHIPMENT_COLUMNS = [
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

// Search tab field -> its column; with no field, and in the other tabs' search box, all of them
const SEARCH_COLUMNS = {
  job: 'Job_Id',
  besb: 'BE_Or_SE_No',
  master: 'MAWB_NO',
  house: 'HAWB_No',
  docket: 'Docket_No',
  impExp: 'ImporterExporter_Name',
  agent: 'clientName',
};

const varchar = (value, length) => sql`CAST(${value} AS varchar(${sql.raw(String(length))}))`;

/** the text as typed: % _ [ are characters to find, not wildcards */
const searchFilter = (search, field) => {
  const pattern = varchar(`%${search.replace(/[[%_]/g, '[$&]')}%`, 400);
  const columns = field ? [SEARCH_COLUMNS[field]] : Object.values(SEARCH_COLUMNS);
  return sql`(${sql.join(
    columns.map((column) => sql`e.${sql.raw(column)} LIKE ${pattern}`),
    sql` OR `,
  )})`;
};

export const LOCATION_APPLY = sql`
  OUTER APPLY (SELECT TOP 1 currentlocation FROM UlipLdbTrackLog ultl WITH (NOLOCK)
    WHERE ultl.be_or_se_no = e.be_or_se_no AND ultl.be_or_se_date = e.be_or_se_date ORDER BY ultl.id DESC) ultl`;

/**
 * The rows of every list, one row per job. By hand, not the old procedures: they convert a date on each of ~600k rows,
 * join ExpenseDetails only to group it away again (the Export search counted a job once per expense line), and each one
 * gives other columns. `match`: what puts a job in the list.
 */
function shipmentListQuery({ recordType, match, top, count = false }) {
  const where = sql`WHERE e.Record_Type = ${varchar(recordType, 100)} AND ${sql.join(match, sql` AND `)}`;
  if (count) return sql`SELECT COUNT(*) AS total FROM Email_Configuration e WITH (NOLOCK) ${JOB_DSR} ${where}`;
  return sql`
    SELECT ${top ? sql.raw(`TOP (${top})`) : sql``} ${sql.raw(SHIPMENT_COLUMNS.map((column) => `e.${column}`).join(', '))},
      df.planingStatus, df.boeStatus, df.status AS dsrStatus, df.id AS dsrFormId, ultl.currentlocation,
      CASE WHEN df.updated_by IS NULL OR df.updated_by = '' THEN df.created_by ELSE df.updated_by END AS updated_by
    FROM Email_Configuration e WITH (NOLOCK)
    ${JOB_DSR}
    ${LOCATION_APPLY}
    ${where}
    ORDER BY e.Email_Configuration_Id DESC`;
}

/** Which jobs a tab lists, before the Air / Sea, BOE type and search filters. */
function matchOfMode(recordTypeKey, query) {
  const days = query.from && query.to ? dmyDayList(query.from, query.to) : null;
  switch (query.mode) {
    case 'date':
      return [sql`e.BE_Or_SE_Date IN (${days})`];
    case 'gatepass':
      return [sql`e.eGatepass_Date IN (${days})`, sql`NOT ${IS_OUT}`];
    case 'pending':
      return [RELEASE_PENDING];
    case 'released':
      return [
        sql`e.BE_Or_SE_Date IN (${days})`,
        recordTypeKey === 'import' ? IS_OUT : sql`(${HAS_GATEPASS} OR ${IS_OUT})`,
      ];
    case 'param':
      return [searchFilter(query.search, query.paramField)];
    default:
      return [sql`e.BE_Or_SE_Date = CONVERT(varchar(10), DATEADD(MINUTE, 330, GETUTCDATE()), 105)`];
  }
}

/** The filters next to the tabs: they work the same in every tab. */
const commonFilters = (query) =>
  [
    query.shipmentType && query.shipmentType !== 'both' && portIs(query.shipmentType),
    query.boeType && sql`LTRIM(RTRIM(e.BE_Or_SE_Type)) = ${varchar(query.boeType, 100)}`,
    query.search && query.mode !== 'param' && searchFilter(query.search),
  ].filter(Boolean);

// Up to a month of days has fewer rows than MAX_ROWS, and there a row limit makes SQL Server read the whole table
// backwards, so only the longer lists get one (+ a count when they are capped).
const needsLimit = (query) =>
  query.mode === 'param' ||
  (DATE_MODES.includes(query.mode) && Date.parse(query.to) - Date.parse(query.from) > LONG_RANGE_DAYS * DAY_MS);

// the first BE / SB day a list can hold, so the documents index covers it (null: only the new documents)
const firstListDay = (query) =>
  DATE_MODES.includes(query.mode)
    ? query.from
    : query.mode === 'today'
      ? new Date(indiaToday()).toISOString().slice(0, 10)
      : null;

/**
 * Each row's delay alert and missing documents. The uploaded documents come from the in-memory index, which read the
 * new uploads while the list query ran; when it cannot be read the rows go out without the upload checks.
 */
async function addInsights(recordTypeKey, shipments, docsReady) {
  let uploaded = null;
  if (docsReady) {
    try {
      await docsReady;
      uploaded = await uploadedDocCounts(shipments);
    } catch (error) {
      console.warn('[Docs index]', error.message);
    }
  }
  const today = indiaToday();
  for (const row of shipments) {
    row.delay = delayOf(recordTypeKey, row, today);
    row.missingDocs = missingDocsOf(recordTypeKey, row, uploaded?.get(row.id) ?? null);
  }
}

/** The list of one tab. Every tab has the same columns and filters, one row per job. */
export async function listShipments(recordTypeKey, query) {
  const { recordType } = RECORD_TYPES[recordTypeKey];
  const docsReady = needsUploadedDocs(recordTypeKey) ? refreshDocsIndex(firstListDay(query)) : null;
  // the list may fail before the index answers; its own error is the one the user sees
  docsReady?.catch(() => {});

  const filters = commonFilters(query);
  const match = [...matchOfMode(recordTypeKey, query), ...filters];
  const top = needsLimit(query) ? MAX_ROWS + 1 : undefined;
  const countOf = async (parts) => {
    const [{ total }] = await execObjects(shipmentListQuery({ recordType, match: parts, count: true }));
    return total;
  };
  const [rows, handedOver] = await Promise.all([
    execObjects(shipmentListQuery({ recordType, match, top })),
    // the Gatepass tab says how many gatepasses of these dates it leaves out, because they are in Released
    query.mode === 'gatepass'
      ? countOf([sql`e.eGatepass_Date IN (${dmyDayList(query.from, query.to)})`, IS_OUT, ...filters])
      : undefined,
  ]);
  const total = top && rows.length > MAX_ROWS ? await countOf(match) : rows.length;
  const shipments = rows.slice(0, MAX_ROWS).map(toShipmentRow);
  await addInsights(recordTypeKey, shipments, docsReady);
  return { shipments, total, truncated: total > MAX_ROWS, handedOver };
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

const safeFilePart = (value) => String(value ?? '').replace(/[^\w-]/g, '_');

/**
 * The supporting documents of several rows (old "Docs" zip): [{ shipment, files }] in the order of `ids`, files as
 * paths that exist on this server. ShippingDocs has no index on the job id, so only the documents created since the
 * first job's BE / SB day are read (docsId grows with time, a clustered range).
 */
export async function supportingDocumentsOfMany(recordTypeKey, ids) {
  const list = [...new Set(ids.map(Number))];
  const shipments = await execObjects(sql`
    SELECT e.Email_Configuration_Id AS id, e.BE_Or_SE_No AS beNo, e.BE_Or_SE_Date AS beDate, e.Job_Id AS jobId
    FROM Email_Configuration e WITH (NOLOCK)
    WHERE e.Email_Configuration_Id IN (${sql.raw(list.join(', '))})
      AND e.Record_Type = CAST(${RECORD_TYPES[recordTypeKey].recordType} AS varchar(100))`);
  if (!shipments.length) return [];
  const afterId = await firstDocIdFor(shipments.map((shipment) => shipment.beDate));
  // as old downloadSupporting, but the old console pages saved their documents under the console's own id in the same
  // column, so a console document whose number is not this job's is left out of the job's zip
  const rows = await execObjects(sql`
    SELECT sd.Email_Configuration_Id AS jobId, sd.Docs_Url AS url FROM ShippingDocs sd
    INNER JOIN Email_Configuration e ON e.Email_Configuration_Id = sd.Email_Configuration_Id
    WHERE sd.docsId > ${afterId} AND sd.Email_Configuration_Id IN (${sql.raw(shipments.map((s) => s.id).join(', '))})
      AND NOT EXISTS (SELECT 1 FROM consoleShipment cs
        WHERE cs.id = sd.Email_Configuration_Id AND cs.shipmentNo = sd.BE_or_SE_No
          AND ISNULL(sd.BE_or_SE_No, '') <> ISNULL(e.BE_Or_SE_No, ''))
    ORDER BY sd.docsId`);
  const byId = new Map(shipments.map((shipment) => [shipment.id, { shipment, files: [] }]));
  for (const row of rows) {
    const fullPath = physicalPathOf(row.url);
    if (fullPath && fs.existsSync(fullPath)) byId.get(row.jobId)?.files.push(fullPath);
  }
  return list.map((id) => byId.get(id)).filter(Boolean);
}

/** The supporting documents uploaded for a row (old "Docs" zip), as paths that exist on this server. */
export async function supportingDocumentsOf(recordTypeKey, id) {
  const [found] = await supportingDocumentsOfMany(recordTypeKey, [id]);
  if (!found) throw new NotFoundError('Shipment not found');
  if (!found.files.length) throw new NotFoundError('No supporting documents found for this row.');
  return { files: found.files, zipName: `${safeFilePart(found.shipment.beNo || id)}_documents.zip` };
}

// a supporting document's type from its name, as the "docs missing" check reads it
function docTypeLabelOf(name) {
  const bits = docTypeBits(name);
  const type = UPLOAD_DOC_TYPES.find((_, index) => bits & (1 << index));
  return type ? type.label : 'Other';
}

// the job's supporting document rows (same rules as the zip: after the cut-off id, not another console's files)
async function supportingRowsOf(recordTypeKey, id) {
  const [shipment] = await execObjects(sql`
    SELECT e.Email_Configuration_Id AS id, e.BE_Or_SE_Date AS beDate FROM Email_Configuration e WITH (NOLOCK)
    WHERE e.Email_Configuration_Id = ${id}
      AND e.Record_Type = CAST(${RECORD_TYPES[recordTypeKey].recordType} AS varchar(100))`);
  if (!shipment) throw new NotFoundError('Shipment not found');
  const afterId = await firstDocIdFor([shipment.beDate]);
  return execObjects(sql`
    SELECT sd.docsId AS docId, sd.Docs_Name AS name, sd.Docs_Url AS url, sd.Created AS created FROM ShippingDocs sd
    INNER JOIN Email_Configuration e ON e.Email_Configuration_Id = sd.Email_Configuration_Id
    WHERE sd.docsId > ${afterId} AND sd.Email_Configuration_Id = ${id}
      AND NOT EXISTS (SELECT 1 FROM consoleShipment cs
        WHERE cs.id = sd.Email_Configuration_Id AND cs.shipmentNo = sd.BE_or_SE_No
          AND ISNULL(sd.BE_or_SE_No, '') <> ISNULL(e.BE_Or_SE_No, ''))
    ORDER BY sd.docsId DESC`);
}

/** The job's supporting documents one by one (the phone app lists them): [{ id, name, type, uploadedAt }]. */
export async function supportingFilesOf(recordTypeKey, id) {
  const rows = await supportingRowsOf(recordTypeKey, id);
  return rows
    .filter((row) => {
      const fullPath = physicalPathOf(row.url);
      return fullPath && fs.existsSync(fullPath);
    })
    .map((row) => ({
      id: String(row.docId),
      name: row.name || path.basename(physicalPathOf(row.url)),
      type: docTypeLabelOf(row.name || row.url),
      uploadedAt: row.created ? new Date(row.created).toISOString().slice(0, 16).replace('T', ' ') : null,
    }));
}

/** The full path of one supporting document of the job. */
export async function supportingFileOf(recordTypeKey, id, docId) {
  const row = (await supportingRowsOf(recordTypeKey, id)).find((item) => String(item.docId) === String(docId));
  const fullPath = row && physicalPathOf(row.url);
  if (!fullPath || !fs.existsSync(fullPath)) throw new NotFoundError('File not found.');
  return fullPath;
}

/** One folder name per job in the bulk zip: BE / SB no + date (job no when there is no BE / SB no). */
export const zipFolderOf = (shipment) =>
  safeFilePart([shipment.beNo, shipment.beDate].filter(Boolean).join('_') || shipment.jobId || `job_${shipment.id}`);
