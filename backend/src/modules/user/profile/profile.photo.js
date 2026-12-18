import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { BACKEND_ROOT } from '../../../config/env.js';
import { ApiResponse, BadRequestError, NotFoundError } from '../../../core/http/index.js';

/**
 * Profile pictures: one file per user, uploads/avatars/<userId>.jpg (or AVATARS_DIR). Kept on disk only, so no table
 * changes. The app makes it small (512 px JPEG) before sending.
 */
const AVATARS_DIR = process.env.AVATARS_DIR || path.join(BACKEND_ROOT, 'uploads', 'avatars');
const MAX_BYTES = 3 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const fileOf = (userId) => path.join(AVATARS_DIR, `${Number(userId)}.jpg`);

const takePhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, done) =>
    IMAGE_TYPES.has(file.mimetype) ? done(null, true) : done(new BadRequestError('Pick a JPG, PNG or WebP photo.')),
}).single('photo');

/** reads the 'photo' file; too big or a second file answers a plain 400 */
export function photoUpload(req, res, next) {
  takePhoto(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      return next(new BadRequestError(error.code === 'LIMIT_FILE_SIZE' ? 'The photo is too large (3 MB at most).' : 'Send one photo.'));
    }
    return next(error);
  });
}

/** when the picture last changed (ms), or null: the app adds it to the picture's address so a new one shows at once */
export async function photoVersion(userId) {
  try {
    return Math.round((await fs.stat(fileOf(userId))).mtimeMs);
  } catch {
    return null;
  }
}

export async function savePhoto(req, res) {
  if (!req.file?.buffer?.length) throw new BadRequestError('Pick a photo.');
  await fs.mkdir(AVATARS_DIR, { recursive: true });
  await fs.writeFile(fileOf(req.user.id), req.file.buffer);
  ApiResponse.success(res, { photoVersion: await photoVersion(req.user.id) }, 'Photo saved');
}

export async function removePhoto(req, res) {
  await fs.rm(fileOf(req.user.id), { force: true });
  ApiResponse.success(res, { photoVersion: null }, 'Photo removed');
}

export async function sendPhoto(req, res) {
  const file = fileOf(req.user.id);
  if ((await photoVersion(req.user.id)) == null) throw new NotFoundError('No photo.');
  res.set('Cache-Control', 'private, max-age=31536000'); // the address changes with each new photo (?v=)
  res.sendFile(file);
}
