import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse, ForbiddenError } from '../../../core/http/index.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import {
  canLinkWhatsapp,
  connectWhatsapp,
  disconnectWhatsapp,
  whatsappState,
} from '../../whatsapp/whatsapp.service.js';
import {
  addMailbox,
  listMailboxes,
  removeMailbox,
  testMailbox,
  updateMailbox,
} from '../../conversation/mailboxStore.js';
import { listAppSettings, saveAppSettings } from '../../appSettings/appSettings.service.js';
import { syncConversations, syncStatus } from '../../conversation/conversation.service.js';
import { getAppearance, saveAppearance } from './settings.controller.js';
import { appearanceBody } from './settings.validation.js';

/** /api/settings - the signed-in user's appearance; company WhatsApp + conversation mailboxes (admin only) */
const router = Router();

router.get('/appearance', getAppearance);
router.put('/appearance', validate({ body: appearanceBody }), saveAppearance);

// Settings > WhatsApp: the QR to link the company number that sends documents to agents. Admin / Director only.
const adminOnly = (req, res, next) =>
  canLinkWhatsapp(req.user) ? next() : next(new ForbiddenError('Only an admin can link WhatsApp'));

router.get('/whatsapp', adminOnly, (req, res) => ApiResponse.success(res, whatsappState()));
router.post('/whatsapp/connect', adminOnly, (req, res) =>
  ApiResponse.success(res, connectWhatsapp({ force: req.body?.force === true })),
);
router.post('/whatsapp/disconnect', adminOnly, async (req, res) =>
  ApiResponse.success(res, await disconnectWhatsapp()),
);

// Settings > E-mail: the company mailboxes searched for a shipment's conversation. Admin / Director only.
// An app password is checked (one login) before it is saved, and is never sent back.
const mailboxId = z.object({ id: z.coerce.number().int().positive() });
const appPassword = z
  .string()
  .transform((text) => text.replace(/\s+/g, ''))
  .pipe(z.string().min(8, 'Type the app password').max(100));
const newMailbox = z.object({
  email: z.string().trim().toLowerCase().email('Type a valid e-mail address').max(200),
  label: z.string().trim().max(100).default(''),
  host: z.string().trim().max(200).default('imap.gmail.com'),
  password: appPassword,
});
const mailboxChange = z.object({
  label: z.string().trim().max(100).optional(),
  active: z.boolean().optional(),
  password: appPassword.optional(),
});

const withSync = async (list) => ({ ...list, sync: await syncStatus() });
router.get('/mailboxes', adminOnly, async (req, res) =>
  ApiResponse.success(res, await withSync(await listMailboxes())),
);
// starts a copy now (it runs on in the background); the list comes back at once
router.post('/mailboxes/sync', adminOnly, async (req, res) => {
  syncConversations().catch(() => {});
  ApiResponse.success(res, await withSync(await listMailboxes()), 'Sync started');
});
router.post('/mailboxes', adminOnly, validate({ body: newMailbox }), async (req, res) =>
  ApiResponse.success(res, await withSync(await addMailbox(req.valid.body, req.user.id)), 'Mailbox added'),
);
router.put('/mailboxes/:id', adminOnly, validate({ params: mailboxId, body: mailboxChange }), async (req, res) =>
  ApiResponse.success(res, await withSync(await updateMailbox(req.valid.params.id, req.valid.body)), 'Saved'),
);
router.post('/mailboxes/:id/test', adminOnly, validate({ params: mailboxId }), async (req, res) =>
  ApiResponse.success(res, await withSync(await testMailbox(req.valid.params.id)), 'Login works'),
);
router.delete('/mailboxes/:id', adminOnly, validate({ params: mailboxId }), async (req, res) =>
  ApiResponse.success(res, await withSync(await removeMailbox(req.valid.params.id)), 'Mailbox removed'),
);

// Settings > Switches: company-wide on / off and numbers (df_app_settings) in place of backend/.env. Admin only.
const switchValues = z.record(z.string(), z.union([z.boolean(), z.number(), z.string().max(20)]));
router.get('/app', adminOnly, async (req, res) => ApiResponse.success(res, await listAppSettings()));
router.put('/app', adminOnly, validate({ body: switchValues }), async (req, res) =>
  ApiResponse.success(res, await saveAppSettings(req.valid.body, req.user.id), 'Saved'),
);

export default router;
