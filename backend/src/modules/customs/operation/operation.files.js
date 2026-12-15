import fs from 'node:fs';
import path from 'node:path';
import { env } from '../../../config/env.js';

// Tables keep links like "../D Drive/ShippingDocs/<stamp> name.pdf"; DOCS_ROOT is that "D Drive" folder here.

/** null when the link points outside DOCS_ROOT */
export function physicalPathOf(storedPath) {
  const text = String(storedPath || '').replace(/\\/g, '/');
  const marker = text.toLowerCase().lastIndexOf('d drive/');
  if (marker < 0) return null;
  const relative = text.slice(marker + 'd drive/'.length);
  const root = path.resolve(env.docs.root);
  const fullPath = path.resolve(root, relative);
  // path.relative, not startsWith(root + sep): a drive root like "D:\" already ends with the separator
  const inside = path.relative(root, fullPath);
  return inside && !inside.startsWith('..') && !path.isAbsolute(inside) ? fullPath : null;
}

const pad = (value, size = 2) => String(value).padStart(size, '0');

// yyyyMMddHHmmssfff, as the old app named files
export function fileStamp(date = new Date()) {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}${pad(date.getMilliseconds(), 3)}`
  );
}

// a name from the browser: no folders, no characters Windows refuses
const safeName = (name) =>
  path
    .basename(String(name || 'file'))
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .slice(-150) || 'file';

// the old apps' names: characters they replaced made "_"; the name part is cut, never the stamp put before it
const OLD_NAME_CHARS = /[*'",&#^@/?%$!~():\\+<>|-]/g;
export const oldStyleName = (name) => safeName(name).replace(OLD_NAME_CHARS, '_');

/** Returns { name, storedPath }; storedPath is the link form the old tables keep. */
export async function saveUpload(folder, file, fileName = `${fileStamp()} ${safeName(file.originalname)}`) {
  const directory = path.join(path.resolve(env.docs.root), folder);
  await fs.promises.mkdir(directory, { recursive: true });
  await fs.promises.writeFile(path.join(directory, fileName), file.buffer);
  return { name: safeName(file.originalname), storedPath: `${env.docs.viewPrefix}${folder}/${fileName}` };
}

export async function removeStoredFiles(storedPaths) {
  for (const storedPath of storedPaths) {
    const fullPath = physicalPathOf(storedPath);
    if (fullPath) await fs.promises.rm(fullPath, { force: true });
  }
}

export { safeName };

// by the first bytes, not the name or the browser's type: the only files the browser may open in a tab
const VIEWABLE_TYPES = [
  { type: 'application/pdf', test: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  { type: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/png', test: (b) => b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
];
const viewableTypeOf = (buffer) =>
  (buffer?.length >= 8 && VIEWABLE_TYPES.find((entry) => entry.test(buffer))?.type) || null;

/** PDF, JPG or PNG */
export const isReceiptFile = (buffer) => Boolean(viewableTypeOf(buffer));

const zipStart = (b) => b.subarray(0, 4).equals(Buffer.from('504b0304', 'hex'));
const oleStart = (b) => b.subarray(0, 8).equals(Buffer.from('d0cf11e0a1b11ae1', 'hex'));
const OFFICE_TYPES = {
  '.xlsx': { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', test: zipStart },
  '.docx': { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', test: zipStart },
  '.xls': { type: 'application/vnd.ms-excel', test: oleStart },
  '.doc': { type: 'application/msword', test: oleStart },
};
const officeTypeOf = (buffer, name) => {
  const office = OFFICE_TYPES[path.extname(String(name || '')).toLowerCase()];
  return buffer?.length >= 8 && office?.test(buffer) ? office.type : null;
};

/** PDF, JPG, PNG, or a Word / Excel file whose first bytes and extension agree */
export const isDocumentFile = (buffer, name) => isReceiptFile(buffer) || Boolean(officeTypeOf(buffer, name));

async function firstBytes(fullPath) {
  const handle = await fs.promises.open(fullPath, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(8), 0, 8, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/**
 * Sends a stored upload. Only a PDF / JPG / PNG (by its first bytes) may open in the browser; anything else (older
 * uploads were not checked) goes as a download, never with a type the browser runs (html, svg).
 */
export async function sendStoredFile(res, fullPath) {
  const start = await firstBytes(fullPath);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const viewable = viewableTypeOf(start);
  if (viewable) res.type(viewable);
  else res.attachment(path.basename(fullPath)).type(officeTypeOf(start, fullPath) || 'application/octet-stream');
  res.sendFile(fullPath);
}
