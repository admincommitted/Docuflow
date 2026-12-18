import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse, ForbiddenError } from '../../../core/http/index.js';
import { isoDate, text } from '../../../core/validation/index.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { openRecordTypes } from '../operation/operation.access.js';
import { listMailDocuments, MAIL_KINDS, mailDocumentOf } from './mailDocuments.service.js';

const MAX_DAYS = 92;
const DAY_MS = 24 * 60 * 60 * 1000;

const listQuery = z
  .object({
    kind: z.enum(Object.keys(MAIL_KINDS)).optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
    search: text(60),
  })
  .superRefine((query, context) => {
    const issue = (path, message) => context.addIssue({ code: 'custom', path: [path], message });
    if (query.search) {
      if (query.search.length < 3) issue('search', 'Type at least 3 characters');
      return; // a search looks at every date
    }
    if (!query.from || !query.to) return issue('from', 'From and To dates are required');
    const days = (Date.parse(query.to) - Date.parse(query.from)) / DAY_MS;
    if (days < 0) issue('to', 'To date must be after From date');
    if (days > MAX_DAYS) issue('to', `Pick at most ${MAX_DAYS} days`);
  });
const fileParams = z.object({
  folderNo: z.coerce.number().int().min(0).max(20),
  uid: z.coerce.number().int().positive().max(4294967295),
  part: z.string().regex(/^\d{1,3}(\.\d{1,3}){0,5}$/),
});

/** /api/mail-documents - BOE / SB documents straight from the mailbox: list and open only, nothing is changed there */
const router = Router();

router.use((req, res, next) =>
  openRecordTypes(req.user).length ? next() : next(new ForbiddenError('You do not have access to this page')),
);

router.get('/', validate({ query: listQuery }), async (req, res) => {
  ApiResponse.success(res, await listMailDocuments(req.valid.query));
});

router.get('/:folderNo/:uid/:part', validate({ params: fileParams }), async (req, res) => {
  const { name, type, content } = await mailDocumentOf(req.valid.params);
  res.attachment(name); // writes the name safely; the next line only swaps attachment for inline
  res.setHeader('Content-Disposition', res.getHeader('Content-Disposition').replace(/^attachment/, 'inline'));
  res.setHeader('Content-Type', type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=600');
  res.send(content);
});

export default router;
