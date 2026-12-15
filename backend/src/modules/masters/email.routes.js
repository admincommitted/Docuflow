import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { id } from '../../core/validation/index.js';
import { PAGES } from '../auth/permissions.js';
import * as service from './email.service.js';
import { activeBody, idParams } from './masters.validation.js';

/** /api/masters/email-notifications - E-mail Master (add / edit / on-off) and E-mail Report (list) */
const router = Router();
const canRead = requirePage(PAGES.masterEmail, PAGES.masterEmailReport);
const canEdit = requirePage(PAGES.masterEmail);

const sendTo = z
  .string({ error: 'Send To is required' })
  .trim()
  .toLowerCase()
  .min(1, 'Send To is required')
  .max(250)
  .pipe(z.email('Send To is not a valid e-mail'));

// CC comes as a list (or a comma text); kept unique, joined by "," when saved as the old app did
const sendCC = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .nullable()
  .transform((value) => {
    const items = Array.isArray(value) ? value : String(value ?? '').split(/[,;]/);
    return [...new Set(items.map((mail) => mail.trim().toLowerCase()).filter(Boolean))];
  })
  .pipe(z.array(z.email('A CC address is not a valid e-mail')).max(50, 'Too many CC addresses'));

const notificationBody = z.object({
  recordType: z.enum(['Import', 'Export'], { error: 'Pick Import or Export' }),
  typeId: id,
  clientId: id,
  sendTo,
  sendCC,
});

router.get('/', canRead, async (req, res) => {
  ApiResponse.success(res, await service.listNotifications());
});
router.get('/types', canRead, async (req, res) => {
  ApiResponse.success(res, await service.listTypes());
});
router.post('/', canEdit, validate({ body: notificationBody }), async (req, res) => {
  await service.createNotification(req.valid.body);
  ApiResponse.created(res, null, 'E-mail notification added');
});
router.put('/:id', canEdit, validate({ params: idParams, body: notificationBody }), async (req, res) => {
  await service.updateNotification(req.valid.params.id, req.valid.body);
  ApiResponse.success(res, null, 'E-mail notification saved');
});
router.patch('/:id/active', canEdit, validate({ params: idParams, body: activeBody }), async (req, res) => {
  const { active } = req.valid.body;
  await service.setNotificationActive(req.valid.params.id, active);
  ApiResponse.success(res, null, active ? 'E-mail notification enabled' : 'E-mail notification disabled');
});

export default router;
