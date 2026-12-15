import path from 'node:path';
import { ZipArchive } from 'archiver';
import { ApiResponse } from '../../../core/http/index.js';
import * as actions from './operation.actions.service.js';
import * as expenseClose from './operation.expenseClose.service.js';
import * as manual from './operation.manual.service.js';
import * as operationService from './operation.service.js';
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

export async function downloadSupportingZip(req, res) {
  const { recordType, id } = req.valid.params;
  const { files, zipName } = await operationService.supportingDocumentsOf(recordType, id);
  const zip = new ZipArchive({ zlib: { level: 6 } });
  zip.on('error', (error) => res.destroy(error));
  res.attachment(zipName);
  zip.pipe(res);
  for (const filePath of files) zip.file(filePath, { name: path.basename(filePath) });
  await zip.finalize();
}

export async function conversation(req, res) {
  const { recordType, id } = req.valid.params;
  ApiResponse.success(res, await actions.conversationOf(recordType, id));
}

export async function updateDetails(req, res) {
  const { recordType, id } = req.valid.params;
  await actions.updateDetails(recordType, id, req.valid.body);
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
  ApiResponse.success(res, await actions.uploadDocket(recordType, id, req.files), 'Docket uploaded');
}

export async function deleteShipment(req, res) {
  const { recordType, id } = req.valid.params;
  await actions.deleteShipment(recordType, id, req.user.roles);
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
  ApiResponse.created(res, null, 'Shipment added to the list');
}

export async function addFromExcel(req, res) {
  ApiResponse.success(res, await manual.addShipmentsFromExcel(req.valid.params.recordType, req.file, req.user.name));
}

export async function excelTemplate(req, res) {
  res
    .attachment('shipments-template.xlsx')
    .type(XLSX_TYPE)
    .send(Buffer.from(await manual.excelTemplate()));
}

export async function challan(req, res) {
  const { recordType, id } = req.valid.params;
  const { html, fileName } = await manual.challanHtml(recordType, id);
  res.attachment(fileName).type('text/html').send(html);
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
