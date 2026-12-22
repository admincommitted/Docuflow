import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse, ForbiddenError } from '../../../core/http/index.js';
import { isoDate, text } from '../../../core/validation/index.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { openRecordTypes } from '../operation/operation.access.js';
import { RECORD_TYPES } from '../operation/operation.constants.js';
import { listMailDocuments, MAIL_KINDS, mailDocumentOf } from './mailDocuments.service.js';
import { contactsForNumber, sendMailDocuments } from './mailDocuments.share.js';
import { canLinkWhatsapp, sendWhatsappDocument, whatsappState } from '../../whatsapp/whatsapp.service.js';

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
const contactsQuery = z.object({
  beNo: z.string().trim().min(3).max(60),
  recordType: z.enum(Object.keys(RECORD_TYPES)).optional(),
});
const MAX_ADDRESSES = 20;
const addresses = (label) =>
  z
    .array(z.string().trim().toLowerCase().email(`${label}: not a valid e-mail address`).max(200))
    .max(MAX_ADDRESSES, `${label}: at most ${MAX_ADDRESSES} addresses`)
    .default([])
    .transform((list) => [...new Set(list)]);
const sendBody = z
  .object({
    files: z.array(fileParams).length(1, 'Send one document at a time'),
    to: addresses('To'),
    cc: addresses('CC'),
    bcc: addresses('BCC'),
    subject: z.string().trim().min(1, 'Subject is required').max(200),
    message: z.string().trim().max(5000).default(''),
  })
  .refine((body) => body.to.length + body.cc.length + body.bcc.length > 0, {
    path: ['to'],
    message: 'Add at least one e-mail address',
  });

/** /api/mail-documents - BOE / SB documents straight from the mailbox: list, open and send on (by mail). The mailbox itself is never changed */
const router = Router();

router.use((req, res, next) =>
  openRecordTypes(req.user).length ? next() : next(new ForbiddenError('You do not have access to this page')),
);

router.get('/', validate({ query: listQuery }), async (req, res) => {
  ApiResponse.success(res, await listMailDocuments(req.valid.query));
});

// the agent of the job with this BE / SB no, to fill the mail's CC and the WhatsApp number
router.get('/contacts', validate({ query: contactsQuery }), async (req, res) => {
  const { beNo, recordType } = req.valid.query;
  if (recordType && !openRecordTypes(req.user).includes(recordType))
    throw new ForbiddenError('You do not have access to this page');
  ApiResponse.success(res, await contactsForNumber(beNo, recordType && RECORD_TYPES[recordType].recordType));
});

// mails the picked documents from the no-reply mailbox; replies go to the user who sent them
router.post('/send', validate({ body: sendBody }), async (req, res) => {
  ApiResponse.success(res, await sendMailDocuments(req.valid.body, req.user), 'Mail sent');
});

// ---- WhatsApp: one file straight to the agent's WhatsApp from the company number (WhatsApp Web, QR login) ----
// Linking the number (QR) is in Settings, admin only (/api/settings/whatsapp); here only "is it linked" and send.
const whatsappBody = z.object({
  file: fileParams,
  to: z.string().trim().min(10, 'Type a 10-digit mobile no').max(20),
  caption: z.string().trim().max(1000).default(''),
});

router.get('/whatsapp', (req, res) => {
  const { enabled, status, number } = whatsappState();
  ApiResponse.success(res, { enabled, status, number, canConnect: canLinkWhatsapp(req.user) });
});
router.post('/whatsapp/send', validate({ body: whatsappBody }), async (req, res) => {
  const { file, to, caption } = req.valid.body;
  const { name, type, content } = await mailDocumentOf(file);
  await sendWhatsappDocument({ to, name, type, content, caption });
  console.log(`[WhatsApp] user ${req.user.id} sent ${name}`);
  ApiResponse.success(res, { name }, 'Sent on WhatsApp');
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
