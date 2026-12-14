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
