import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ApiResponse, BadRequestError } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { id, text } from '../../core/validation/index.js';
import { PAGES } from '../auth/permissions.js';
import * as service from './checklist.service.js';

/** /api/dsr/checklist - DSR > Checklist (read a BE checklist PDF, save a DSR) and the shared one-DSR get / edit. */
const router = Router();
const canChecklist = requirePage(PAGES.dsrChecklist);
const canOpenDsr = requirePage(PAGES.dsrChecklist, PAGES.dsrReview);

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_BYTES, files: 1 },
  fileFilter: (req, file, done) =>
    done(file.mimetype === 'application/pdf' ? null : new BadRequestError('Only PDF files can be read'), true),
}).single('file');

// multer errors (too large, extra files) as a 400 with a readable message
const pdfUpload = (req, res, next) =>
  upload(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') return next(new BadRequestError('The PDF is larger than 10 MB'));
    return next(new BadRequestError(error.message || 'Upload failed'));
  });

const isPdf = (file) => file?.buffer?.subarray(0, 5).toString('latin1') === '%PDF-';

const fieldsBody = z.record(z.string(), z.union([z.string().max(10000), z.number(), z.null()]));

const lookupQuery = z.object({
  boeNo: text(100),
  boeFilled: text(20),
  recordType: text(10),
  jobId: text(100),
});

const saveBody = z.object({
  fields: fieldsBody,
  statusStep: z.coerce.number().int().positive().optional().nullable().catch(null),
  statusText: text(500),
  targetId: id.optional().nullable(),
});

const idParams = z.object({ id });
const updateBody = z.object({ fields: fieldsBody });

router.post('/read', canChecklist, pdfUpload, async (req, res) => {
  if (!req.file) throw new BadRequestError('Choose a checklist PDF');
  if (!isPdf(req.file)) throw new BadRequestError('This file is not a PDF');
  ApiResponse.success(res, await service.readChecklist(req.file.buffer));
});

router.get('/lookup', canOpenDsr, validate({ query: lookupQuery }), async (req, res) => {
  ApiResponse.success(res, await service.lookup(req.valid.query));
});

router.post('/', canChecklist, validate({ body: saveBody }), async (req, res) => {
  const result = await service.saveChecklist(req.valid.body, req.user);
  ApiResponse.success(res, result, result.created ? `DSR #${result.id} saved` : `DSR #${result.id} updated`);
});

router.get('/:id', canOpenDsr, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await service.getDsr(req.valid.params.id));
});

router.put('/:id', canOpenDsr, validate({ params: idParams, body: updateBody }), async (req, res) => {
  const result = await service.updateDsr(req.valid.params.id, req.valid.body.fields, req.user);
  ApiResponse.success(res, result, result.changed ? `DSR #${result.id} saved` : 'Nothing changed');
});

export default router;
