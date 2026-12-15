import { ApiResponse } from '../../../core/http/index.js';
import * as service from './manifest.service.js';
import { billHtml, mawbHtml, tpLetterHtml, tr6Html } from './manifest.print.js';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const sendHtml = (res, html) => res.type('text/html').send(html);

export async function listManifests(req, res) {
  ApiResponse.success(res, await service.listManifests(req.valid.query));
}

export async function exportReport(req, res) {
  const buffer = await service.reportOf(req.valid.query);
  res
    .attachment(`ManifestRpt-${new Date().toISOString().slice(0, 10)}.xlsx`)
    .type(XLSX_TYPE)
    .send(buffer);
}

export async function upload(req, res) {
  const { fileName, buffer, summary } = await service.uploadManifest(req.files, req.user.name);
  res
    .attachment(fileName)
    .type('application/zip')
    .set('X-Manifest-Summary', encodeURIComponent(JSON.stringify(summary)))
    .send(buffer);
}

export async function houses(req, res) {
  ApiResponse.success(res, await service.housesOf(req.valid.params.mawbNo));
}

export async function setHold(req, res) {
  const result = await service.setHold(req.valid.params.id, req.valid.body);
  const { level, hold } = req.valid.body;
  const what = level === 'master' ? 'MAWB' : 'House';
  ApiResponse.success(res, result, hold ? `${what} put on hold` : `${what} released`);
}

export async function zip(req, res) {
  const { fileName, buffer } = await service.zipOf(req.valid.params.mawbNo);
  res.attachment(fileName).type('application/zip').send(buffer);
}

export async function tpLetter(req, res) {
  const { summary, houses } = await service.activeManifestOf(req.valid.params.mawbNo);
  sendHtml(res, tpLetterHtml(summary, houses));
}

export async function mawb(req, res) {
  const { summary } = await service.activeManifestOf(req.valid.params.mawbNo);
  sendHtml(res, mawbHtml(summary));
}

export async function tr6(req, res) {
  const { summary } = await service.manifestOf(req.valid.params.mawbNo);
  sendHtml(res, tr6Html(summary.mawbNo));
}

export async function bill(req, res) {
  ApiResponse.success(res, await service.billOf(req.valid.params.mawbNo));
}

export async function billPrint(req, res) {
  const bill = await service.billOf(req.valid.params.mawbNo);
  sendHtml(res, billHtml(bill.summary, bill));
}
