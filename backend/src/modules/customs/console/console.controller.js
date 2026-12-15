import path from 'node:path';
import { ZipArchive } from 'archiver';
import { ApiResponse } from '../../../core/http/index.js';
import * as consoleService from './console.service.js';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function listConsoles(req, res) {
  ApiResponse.success(res, await consoleService.listConsoles(req.valid.query));
}

export async function consoleOf(req, res) {
  ApiResponse.success(res, await consoleService.consoleById(req.valid.params.id));
}

export async function createConsole(req, res) {
  const result = await consoleService.createConsole(req.valid.body, req.user.name);
  ApiResponse.created(res, result, `Console ${result.console.beNo} saved`);
}

export async function updateConsole(req, res) {
  const result = await consoleService.updateConsole(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, result, 'Console saved');
}

export async function listDocs(req, res) {
  ApiResponse.success(res, await consoleService.listDocs(req.valid.params.id));
}

export async function uploadDocs(req, res) {
  const result = await consoleService.uploadDocs(req.valid.params.id, req.files, req.user.name);
  ApiResponse.created(res, result, 'Documents uploaded');
}

export async function docsZip(req, res) {
  const { files, zipName } = await consoleService.docsZipOf(req.valid.params.id);
  const zip = new ZipArchive({ zlib: { level: 6 } });
  zip.on('error', (error) => res.destroy(error));
  res.attachment(zipName);
  zip.pipe(res);
  const used = new Set();
  for (const filePath of files) {
    // two uploads can share a name: number the second one
    let name = path.basename(filePath);
    for (let copy = 2; used.has(name); copy += 1) name = `${copy}_${path.basename(filePath)}`;
    used.add(name);
    zip.file(filePath, { name });
  }
  await zip.finalize();
}

export async function exportReport(req, res) {
  const { buffer } = await consoleService.exportReport(req.valid.query);
  res
    .attachment(`console-report-${new Date().toISOString().slice(0, 10)}.xlsx`)
    .type(XLSX_TYPE)
    .send(Buffer.from(buffer));
}
