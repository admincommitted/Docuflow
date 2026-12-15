import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ApiResponse, BadRequestError } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { jsonOf, optionalIsoDate, requiredText, text } from '../../core/validation/index.js';
import { PAGES } from '../auth/permissions.js';
import { sendStoredFile } from '../customs/operation/operation.files.js';
import * as service from './companyDocs.service.js';
import { idParams } from './masters.validation.js';

/** /api/masters/company-docs - Company Documents (old Documents > Upload): licences, certificates and their files */
const router = Router();
const canView = requirePage(PAGES.masterCompanyDocs, PAGES.masterCompanyDocsReport);
const canEdit = requirePage(PAGES.masterCompanyDocs);
const MAX_FILE_MB = 10;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 1 } });

const documentFields = z
  .object({
    name: requiredText(100, 'Document name'),
    number: text(100),
    refNo: text(100),
    issueTo: text(100),
    issueFrom: text(100),
    issueDate: optionalIsoDate,
    expiryDate: optionalIsoDate,
    organization: text(100),
  })
  .refine((doc) => !doc.issueDate || !doc.expiryDate || doc.expiryDate >= doc.issueDate, {
    message: 'Expiry date cannot be before the issue date',
    path: ['expiryDate'],
  });
const documentBody = z.object({ document: jsonOf(documentFields) });

// multer's "file too large" as a plain 400
const singleFile = (req, res, next) =>
  upload.single('file')(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return next(new BadRequestError(`The file is over ${MAX_FILE_MB} MB`));
    next(error);
  });

router.get('/', canView, async (req, res) => {
  ApiResponse.success(res, await service.listDocuments());
});
router.post('/', canEdit, singleFile, validate({ body: documentBody }), async (req, res) => {
  if (!req.file) throw new BadRequestError('Choose the file');
  const id = await service.createDocument(req.valid.body.document, req.file, req.user.name);
  ApiResponse.created(res, { id }, 'Document added');
});
router.put('/:id', canEdit, singleFile, validate({ params: idParams, body: documentBody }), async (req, res) => {
  await service.updateDocument(req.valid.params.id, req.valid.body.document, req.file, req.user.name);
  ApiResponse.success(res, null, 'Document saved');
});
router.delete('/:id', canEdit, validate({ params: idParams }), async (req, res) => {
  await service.deleteDocument(req.valid.params.id, req.user.name);
  ApiResponse.success(res, null, 'Document deleted');
});
router.get('/:id/file', canView, validate({ params: idParams }), async (req, res) => {
  const { fullPath } = await service.documentFile(req.valid.params.id);
  await sendStoredFile(res, fullPath);
});

export default router;
