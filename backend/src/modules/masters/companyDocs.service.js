import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { docsManagement } from '../../db/schema/index.js';
import { BadRequestError, NotFoundError } from '../../core/http/index.js';
import {
  fileStamp,
  isDocumentFile,
  oldStyleName,
  physicalPathOf,
  saveUpload,
} from '../customs/operation/operation.files.js';
import { istNow, stamp } from './common.js';

// Company Documents (old Documents > Upload, /DocsManagement): licences and certificates with their file.
// Files go to the old folder (DocsMng) under the old name, so the rows saved by the old app still open.

const FOLDER = 'DocsMng';

const ymd = (value) => (value ? String(value instanceof Date ? value.toISOString() : value).slice(0, 10) : null);

const columns = {
  id: docsManagement.id,
  name: docsManagement.docsName,
  number: docsManagement.docsNo,
  refNo: docsManagement.docsRefNo,
  issueTo: docsManagement.issueTo,
  issueFrom: docsManagement.issueFrom,
  issueDate: docsManagement.issueDate,
  expiryDate: docsManagement.expiryDate,
  organization: docsManagement.organization,
  filePath: docsManagement.filePath,
  createdBy: docsManagement.createdBy,
  created: docsManagement.created,
  updatedBy: docsManagement.updatedBy,
  updated: docsManagement.updated,
};

const toDocument = ({ filePath, issueDate, expiryDate, created, updated, name, ...row }) => ({
  ...row,
  name: name?.trim() || '',
  issueDate: ymd(issueDate),
  expiryDate: ymd(expiryDate),
  created: stamp(created),
  updated: stamp(updated),
  hasFile: Boolean(filePath),
});

const isLive = eq(docsManagement.status, true);

/** Every live document (status 1), newest first, as the old list. */
export async function listDocuments() {
  const rows = await db
    .select(columns)
    .from(docsManagement)
    .where(isLive)
    .orderBy(desc(docsManagement.created), desc(docsManagement.id));
  return rows.map(toDocument);
}

async function findDocument(id) {
  const [row] = await db
    .select(columns)
    .from(docsManagement)
    .where(and(eq(docsManagement.id, id), isLive));
  if (!row) throw new NotFoundError('Document not found');
  return row;
}

// the old name: "yyyyMMddHHmmss <file name>" (server time) with special characters made "_"; here to the millisecond
// and a short random part, so two uploads of the same file name never meet
const oldFileName = (originalName) => `${fileStamp()}_${randomBytes(2).toString('hex')} ${oldStyleName(originalName)}`;

const ONLY_DOCUMENT_FILES = 'Only PDF, image, Word or Excel files.';

function checkDocumentFile(file) {
  if (file && !isDocumentFile(file.buffer, file.originalname)) throw new BadRequestError(ONLY_DOCUMENT_FILES);
}

const documentValues = (input) => ({
  docsName: input.name,
  docsNo: input.number ?? '',
  docsRefNo: input.refNo ?? '',
  issueTo: input.issueTo ?? '',
  issueFrom: input.issueFrom ?? '',
  issueDate: input.issueDate,
  expiryDate: input.expiryDate,
  organization: input.organization ?? '',
});

export async function createDocument(input, file, userName) {
  checkDocumentFile(file);
  const { storedPath } = await saveUpload(FOLDER, file, oldFileName(file.originalname));
  const [created] = await db
    .insert(docsManagement)
    .output({ id: docsManagement.id })
    .values({
      ...documentValues(input),
      filePath: storedPath,
      status: true,
      created: istNow(),
      createdBy: userName,
    });
  return created.id;
}

/** A new file replaces the link; without one the old file stays (the old update blanked it). */
export async function updateDocument(id, input, file, userName) {
  checkDocumentFile(file);
  await findDocument(id);
  const values = { ...documentValues(input), updated: istNow(), updatedBy: userName };
  if (file) values.filePath = (await saveUpload(FOLDER, file, oldFileName(file.originalname))).storedPath;
  await db.update(docsManagement).set(values).where(eq(docsManagement.id, id));
}

/** Marked deleted (status 0); the row and the file stay, so it can be brought back from the database. */
export async function deleteDocument(id, userName) {
  await findDocument(id);
  await db
    .update(docsManagement)
    .set({ status: false, updated: istNow(), updatedBy: userName })
    .where(eq(docsManagement.id, id));
}

export async function documentFile(id) {
  const { filePath, name } = await findDocument(id);
  const fullPath = physicalPathOf(filePath);
  if (!fullPath || !fs.existsSync(fullPath)) throw new NotFoundError('File not found.');
  return { fullPath, name };
}
