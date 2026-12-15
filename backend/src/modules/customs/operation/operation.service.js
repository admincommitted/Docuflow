import fs from 'node:fs';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { emailConfiguration } from '../../../db/schema/index.js';
import { BadRequestError, NotFoundError } from '../../../core/http/index.js';
import { RECORD_TYPES, ROW_DOCUMENTS } from './operation.constants.js';
import { toShipmentRow } from './operation.mapper.js';
import { physicalPathOf } from './operation.files.js';

const MAX_ROWS = 5000;

const execObjects = (query) => db.execute(query, 'objects');

/** The list for one record type, read by the old stored procedures (same rows as the old pages show). */
export async function listShipments(recordTypeKey, query) {
  const { recordType, listProcedure, paramProcedure } = RECORD_TYPES[recordTypeKey];
  let rows;

  if (query.mode === 'today') {
    rows = await execObjects(sql`EXEC ${sql.raw(listProcedure)}`);
  } else if (query.mode === 'pending' || query.mode === 'released') {
    if (recordTypeKey !== 'import') throw new BadRequestError('Release lists are only for Import');
    // the released procedure skips the text filter only for '' (not NULL)
    rows =
      query.mode === 'pending'
        ? await execObjects(sql`EXEC ViewReleasePendingAtOperation`)
        : await execObjects(sql`EXEC ViewReleaseOrHandoverAtOperation
            @from = ${query.from}, @to = ${query.to}, @recordType = ${recordType},
            @shipment_type = ${query.shipmentType}, @search = ${query.search ?? ''}, @boeSbType = ${query.boeType},
            @start = 0, @length = ${MAX_ROWS + 1}`);
  } else if (query.mode === 'param') {
    rows = await execObjects(
      sql`EXEC ${sql.raw(paramProcedure)} @para = ${query.search}, @paraType = ${query.paramField ?? null}, @PageNo = NULL, @PageSize = NULL`,
    );
  } else {
    const procedure = query.mode === 'gatepass' ? 'BEO_BY_GATEPASS_DATE' : 'Shipping_BY_Date';
    if (query.mode === 'gatepass' && recordTypeKey !== 'import') {
      throw new BadRequestError('Gatepass date search is only for Import');
    }
    // named parameters: the old app passed them by position and put the Export search text into @boeSbType
    rows = await execObjects(sql`EXEC ${sql.raw(procedure)}
      @from = ${query.from}, @to = ${query.to}, @record_type = ${recordType},
      @shipment_type = ${query.shipmentType}, @boeSbType = ${query.boeType}, @searchPara = ${query.search}`);
  }

  const shipments = rows.slice(0, MAX_ROWS).map(toShipmentRow);
  return { shipments, total: rows.length, truncated: rows.length > MAX_ROWS };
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
