import path from 'node:path';
import { ZipArchive } from 'archiver';
import { ApiResponse, NotFoundError } from '../../../core/http/index.js';
import { sendStoredFile } from './operation.files.js';
import * as actions from './operation.actions.service.js';
import * as expenseClose from './operation.expenseClose.service.js';
import * as manual from './operation.manual.service.js';
import * as operationService from './operation.service.js';
import * as summary from './operation.summary.service.js';
import { trackShipment } from './operation.ulip.service.js';
import { labelsOf } from './operation.bulk.service.js';
import { markJobIndexStale } from './operation.jobIndex.js';
import { airportLabelsPdf } from './barcodeLabel.js';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function listShipments(req, res) {
  const { params, query } = req.valid;
  ApiResponse.success(res, await operationService.listShipments(params.recordType, query));
}

export async function downloadDocument(req, res) {
  const { recordType, id, kind } = req.valid.params;
  const filePath = await operationService.documentOf(recordType, id, kind);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(filePath, { headers: { 'Content-Disposition': `inline; filename="${path.basename(filePath)}"` } });
}

// entries: [{ filePath, name }] (name may hold a folder)
async function sendZip(res, zipName, entries) {
  const zip = new ZipArchive({ zlib: { level: 6 } });
  zip.on('error', (error) => res.destroy(error));
  res.attachment(zipName);
  zip.pipe(res);
  for (const { filePath, name } of entries) zip.file(filePath, { name });
  await zip.finalize();
}

export async function supportingFiles(req, res) {
  const { recordType, id } = req.valid.params;
  ApiResponse.success(res, await operationService.supportingFilesOf(recordType, id));
}

export async function supportingFile(req, res) {
  const { recordType, id, docId } = req.valid.params;
  await sendStoredFile(res, await operationService.supportingFileOf(recordType, id, docId));
}

export async function downloadSupportingZip(req, res) {
  const { recordType, id } = req.valid.params;
  const { files, zipName } = await operationService.supportingDocumentsOf(recordType, id);
  await sendZip(
    res,
    zipName,
    files.map((filePath) => ({ filePath, name: path.basename(filePath) })),
  );
}

// a second file of the same name in one folder gets (2), (3) ...
function uniqueName(used, name) {
  const extension = path.extname(name);
  const stem = name.slice(0, name.length - extension.length);
  let candidate = name;
  for (let copy = 2; used.has(candidate.toLowerCase()); copy += 1) candidate = `${stem} (${copy})${extension}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/** Ticked rows: one zip, a folder per job with its supporting documents. */
export async function bulkDocsZip(req, res) {
  const { recordType } = req.valid.params;
  const jobs = (await operationService.supportingDocumentsOfMany(recordType, req.valid.body.ids)).filter(
    (job) => job.files.length,
  );
  if (!jobs.length) throw new NotFoundError('None of the ticked jobs has supporting documents.');
  const entries = jobs.flatMap(({ shipment, files }) => {
    const folder = operationService.zipFolderOf(shipment);
    const used = new Set();
    return files.map((filePath) => ({ filePath, name: `${folder}/${uniqueName(used, path.basename(filePath))}` }));
  });
  res.setHeader('X-Job-Count', String(jobs.length));
  await sendZip(res, `${recordType}_${jobs.length}_jobs_documents.zip`, entries);
}

export async function bulkChallan(req, res) {
  const { html, fileName } = await manual.challanHtml(req.valid.params.recordType, req.valid.body.ids);
  res.attachment(fileName).type('text/html').send(html);
}

export async function bulkLabels(req, res) {
  const { pdf, printed, skipped } = await labelsOf(req.valid.params.recordType, req.valid.body.ids);
  res.setHeader('X-Printed-Jobs', String(printed));
  res.setHeader('X-Skipped-Jobs', encodeURIComponent(skipped.join(', ')));
  res.attachment(`Labels_${printed}_jobs.pdf`).type('application/pdf').send(pdf);
}

export async function jobSummary(req, res) {
  const { recordType, id } = req.valid.params;
  ApiResponse.success(res, await summary.jobSummary(req.user, recordType, id));
}

export async function listMoney(req, res) {
  ApiResponse.success(res, await summary.listMoney(req.valid.params.recordType, req.valid.body.ids));
}

export async function searchJobs(req, res) {
  ApiResponse.success(res, await summary.searchJobs(req.user, req.valid.query.q));
}

export async function partySummary(req, res) {
  ApiResponse.success(res, await summary.partySummary(req.user, req.valid.query.name));
}

export async function conversation(req, res) {
  const { recordType, id } = req.valid.params;
  ApiResponse.success(res, await actions.conversationOf(recordType, id));
}

export async function updateDetails(req, res) {
  const { recordType, id } = req.valid.params;
  await actions.updateDetails(recordType, id, req.valid.body);
  markJobIndexStale();
  ApiResponse.success(res, null, 'Shipment details saved');
}

export async function status(req, res) {
  const { recordType, id } = req.valid.params;
  ApiResponse.success(res, await actions.statusOf(recordType, id));
}

export async function updateStatus(req, res) {
  const { recordType, id } = req.valid.params;
  await actions.updateStatus(recordType, id, req.valid.body, req.user.name);
  ApiResponse.success(res, null, 'Status saved');
}

export async function uploadDocuments(req, res) {
  const { recordType, id } = req.valid.params;
  ApiResponse.success(res, await actions.uploadDocuments(recordType, id, req.files), 'Documents uploaded');
}

export async function uploadDocket(req, res) {
  const { recordType, id } = req.valid.params;
  const saved = await actions.uploadDocket(recordType, id, req.files);
  markJobIndexStale();
  ApiResponse.success(res, saved, 'Docket uploaded');
}

export async function deleteShipment(req, res) {
  const { recordType, id } = req.valid.params;
  await actions.deleteShipment(recordType, id, req.user.roles);
  markJobIndexStale();
  ApiResponse.success(res, null, 'Shipment deleted');
}

export async function barcodeLabels(req, res) {
  const label = req.valid.body;
  res
    .attachment(`Barcode_${label.mawbNo}.pdf`)
    .type('application/pdf')
    .send(await airportLabelsPdf(label));
}

export function airline(req, res) {
  ApiResponse.success(res, { airline: actions.airlineOf(req.valid.query.mawb) });
}

export async function clientAddresses(req, res) {
  ApiResponse.success(res, await manual.clientAddresses(req.valid.query.clientId));
}

export async function addManual(req, res) {
  await manual.addManualShipment(req.valid.params.recordType, req.valid.body, req.file);
  markJobIndexStale();
  ApiResponse.created(res, null, 'Shipment added to the list');
}

export async function addFromExcel(req, res) {
  const result = await manual.addShipmentsFromExcel(req.valid.params.recordType, req.file, req.user.name);
  markJobIndexStale();
  ApiResponse.success(res, result);
}

export async function excelTemplate(req, res) {
  res
    .attachment('shipments-template.xlsx')
    .type(XLSX_TYPE)
    .send(Buffer.from(await manual.excelTemplate()));
}

export async function challan(req, res) {
  const { recordType, id } = req.valid.params;
  const { html, fileName } = await manual.challanHtml(recordType, [id]);
  res.attachment(fileName).type('text/html').send(html);
}

/** LDB / ACMES / ICEGATE answer of one shipment, asked live. */
export async function track(req, res) {
  const { recordType, id, source } = req.valid.params;
  ApiResponse.success(res, await trackShipment(recordType, id, source, req.valid.query));
}

export async function previewExpenseClose(req, res) {
  const { params, query } = req.valid;
  ApiResponse.success(res, await expenseClose.previewExpenseClose(params.recordType, query));
}

export async function applyExpenseClose(req, res) {
  const { params, body } = req.valid;
  const result = await expenseClose.applyExpenseClose(params.recordType, body);
  const verb = body.action === 'close' ? 'closed' : 'opened';
  ApiResponse.success(res, result, `${result.jobs} jobs ${verb} for expenses`);
}
