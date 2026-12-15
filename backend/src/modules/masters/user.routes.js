import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { requiredText, text } from '../../core/validation/index.js';
import { PAGES } from '../auth/permissions.js';
import * as service from './user.service.js';
import * as permissions from './userPermission.service.js';
import { activeBody, idParams } from './masters.validation.js';

/** /api/masters/users - User Master (add / edit / on-off), User Report (list), User Permission (old menu rows) */
const router = Router();
const canEdit = requirePage(PAGES.masterUser);
const canPermit = requirePage(PAGES.masterUserPermission);

// like the old check, but any domain ending length (the old one stopped at 4 letters)
const EMAIL = /^[\w.+-]+@([\w-]+\.)+[a-zA-Z]{2,}$/;
const designation = z.enum(service.DESIGNATIONS, { error: 'Pick the designation' });
const secret = z
  .string()
  .max(200)
  .optional()
  .nullable()
  .transform((value) => value || null);

const userBody = z
  .object({
    name: requiredText(200, 'User name'),
    email: requiredText(200, 'E-mail').regex(EMAIL, 'E-mail is not valid'),
    password: secret,
    confirmPassword: secret,
    smtpPass: secret,
    mobile: z
      .string({ error: 'Contact no is required' })
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Contact no must be 10 digits starting with 6-9'),
    branch: requiredText(100, 'Branch'),
    department: text(100),
    designation,
    roles: z.array(designation).max(20).default([]),
    reportPerson1: text(200),
    reportPerson2: text(200),
  })
  .refine((body) => (body.password || '') === (body.confirmPassword || ''), {
    message: 'Re-password must be the same as the password',
    path: ['confirmPassword'],
  });

const permissionBody = z.object({ values: z.array(z.string().trim().min(1).max(200)).max(500) });

router.get('/', requirePage(PAGES.masterUser, PAGES.masterUserReport, PAGES.masterUserPermission), async (req, res) => {
  ApiResponse.success(res, await service.listUsers());
});
router.get('/options', requirePage(PAGES.masterUser, PAGES.masterUserPermission), async (req, res) => {
  ApiResponse.success(res, await service.listOptions());
});
router.post('/', canEdit, validate({ body: userBody }), async (req, res) => {
  const id = await service.createUser(req.valid.body, req.user.name);
  ApiResponse.created(res, { id }, 'User added');
});
router.put('/:id', canEdit, validate({ params: idParams, body: userBody }), async (req, res) => {
  await service.updateUser(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, null, 'User saved');
});
router.patch('/:id/active', canEdit, validate({ params: idParams, body: activeBody }), async (req, res) => {
  await service.setUserActive(req.valid.params.id, req.valid.body.active, req.user.id);
  ApiResponse.success(res, null, req.valid.body.active ? 'User enabled' : 'User disabled');
});
router.get('/:id/permissions', canPermit, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await permissions.getPermissions(req.valid.params.id));
});
router.put('/:id/permissions', canPermit, validate({ params: idParams, body: permissionBody }), async (req, res) => {
  const count = await permissions.savePermissions(req.valid.params.id, req.valid.body.values);
  ApiResponse.success(res, { count }, 'Permissions saved');
});

export default router;
