import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../../config/env.js';
import { BadRequestError, NotFoundError } from '../../core/http/index.js';
import { physicalPathOf, removeStoredFiles, safeName } from '../customs/operation/operation.files.js';

// Shipment Condition photos: <DOCS_ROOT>/WarehouseDocs/<yyyyMMdd_HHmmss> IN|OUT <i> <name>, stored as
// "../D Drive/WarehouseDocs/..." in ShippingDocs.Docs_Url, the same as the old app (its report tells IN from OUT by the name).

export const FOLDER = 'WarehouseDocs';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 10;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES, fields: 40 },
}).fields([
  { name: 'files', maxCount: MAX_FILES },
  { name: 'files[]', maxCount: MAX_FILES },
]);

const UPLOAD_ERRORS = {
  LIMIT_FILE_SIZE: 'A file is larger than 10 MB',
  LIMIT_FILE_COUNT: `At most ${MAX_FILES} files at a time`,
  LIMIT_UNEXPECTED_FILE: `Send the photos as "files" (at most ${MAX_FILES})`,
};

/** multipart: text fields to req.body, photos to req.files (an array); multer errors as a 400 */
export const photoUpload = (req, res, next) =>
  upload(req, res, (error) => {
    if (error) return next(new BadRequestError(UPLOAD_ERRORS[error.code] || error.message || 'Upload failed'));
    const files = [...(req.files?.files || []), ...(req.files?.['files[]'] || [])];
    if (files.length > MAX_FILES) return next(new BadRequestError(UPLOAD_ERRORS.LIMIT_FILE_COUNT));
    req.files = files;
    return next();
  });

const TYPES = [
  { type: 'image/jpeg', ext: ['.jpg', '.jpeg', '.jfif'], test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/png', ext: ['.png'], test: (b) => b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
  { type: 'image/gif', ext: ['.gif'], test: (b) => b.subarray(0, 4).toString('latin1') === 'GIF8' },
  {
    type: 'image/webp',
    ext: ['.webp'],
    test: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  },
  { type: 'image/bmp', ext: ['.bmp'], test: (b) => b.subarray(0, 2).toString('latin1') === 'BM' },
  { type: 'application/pdf', ext: ['.pdf'], test: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
];

const typeOf = (buffer) => TYPES.find((entry) => buffer?.length >= 12 && entry.test(buffer));

/** Images / PDF only, by their first bytes (not the name or the browser's mime type). */
export function checkPhotos(files) {
  for (const file of files) {
    if (!typeOf(file.buffer)) {
      throw new BadRequestError(`"${safeName(file.originalname)}" is not an image or a PDF`);
    }
  }
}

const pad = (value) => String(value).padStart(2, '0');
const OLD_REPLACED = /[*'",&#^@/?%$!~():-]/g;

function istStamp(withMs) {
  const d = new Date(Date.now() + 330 * 60 * 1000);
  const stamp =
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}_` +
    `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  return withMs ? `${stamp}${String(d.getUTCMilliseconds()).padStart(3, '0')}` : stamp;
}

// the stored name keeps the original one, with the right extension added when it does not match the content
function nameFor(file) {
  const name = safeName(file.originalname);
  const { ext } = typeOf(file.buffer);
  return ext.includes(path.extname(name).toLowerCase()) ? name : `${name}${ext[0]}`;
}

/** Writes the files (never over an existing one); returns [{ name, storedPath }]. Removes what it wrote on a failure. */
export async function savePhotos(files, kind) {
  const directory = path.join(path.resolve(env.docs.root), FOLDER);
  await fs.promises.mkdir(directory, { recursive: true });
  const saved = [];
  try {
    for (const [index, file] of files.entries()) {
      const name = nameFor(file);
      let fileName = `${istStamp(false)} ${kind} ${index} ${name}`.replace(OLD_REPLACED, '_');
      try {
        await fs.promises.writeFile(path.join(directory, fileName), file.buffer, { flag: 'wx' });
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        fileName = `${istStamp(true)} ${kind} ${index} ${name}`.replace(OLD_REPLACED, '_');
        await fs.promises.writeFile(path.join(directory, fileName), file.buffer, { flag: 'wx' });
      }
      saved.push({ name: safeName(file.originalname), storedPath: `${env.docs.viewPrefix}${FOLDER}/${fileName}` });
    }
  } catch (error) {
    await removePhotos(saved);
    throw error;
  }
  return saved;
}

export async function removePhotos(saved) {
  try {
    await removeStoredFiles(saved.map((file) => file.storedPath));
  } catch (error) {
    console.error('[warehouse] could not remove uploaded files:', error.message);
  }
}

const KIND_IN_NAME = /^\d{8}_\d{6,9} (IN|OUT) \d+ /;

/** 'IN' / 'OUT' from the stored file name (the old report used a looser regex on the whole path). */
export function kindOf(storedPath) {
  const fileName = String(storedPath || '')
    .replace(/\\/g, '/')
    .split('/')
    .pop();
  return fileName.match(KIND_IN_NAME)?.[1] || (/ IN \d/.test(fileName) ? 'IN' : 'OUT');
}

const SHOWN_INLINE = Object.fromEntries(TYPES.flatMap(({ type, ext }) => ext.map((extension) => [extension, type])));

/** A stored link -> the file on disk, only inside DOCS_ROOT/WarehouseDocs. */
export function warehouseFile(storedPath) {
  const fullPath = physicalPathOf(storedPath);
  const folder = path.join(path.resolve(env.docs.root), FOLDER);
  const inside = fullPath && path.relative(folder, fullPath);
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) {
    throw new BadRequestError('Only warehouse photos can be opened here');
  }
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    throw new NotFoundError('Photo not found.');
  }
  const type = SHOWN_INLINE[path.extname(fullPath).toLowerCase()];
  return { fullPath, type: type || 'application/octet-stream', inline: Boolean(type) };
}
