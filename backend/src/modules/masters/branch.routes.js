import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { requiredText, text } from '../../core/validation/index.js';
import { PAGES } from '../auth/permissions.js';
import * as service from './branch.service.js';
import { activeBody, idParams } from './masters.validation.js';

/** /api/masters/branches - Branch Master (add / edit / on-off) and Branch Report (list) */
const router = Router();
const canEdit = requirePage(PAGES.masterBranch);

const branchBody = z.object({ name: requiredText(100, 'Branch name'), code: text(50) });

router.get('/', requirePage(PAGES.masterBranch, PAGES.masterBranchReport), async (req, res) => {
  ApiResponse.success(res, await service.listBranches());
});
router.post('/', canEdit, validate({ body: branchBody }), async (req, res) => {
  await service.createBranch(req.valid.body, req.user.name);
  ApiResponse.created(res, null, 'Branch added');
});
router.put('/:id', canEdit, validate({ params: idParams, body: branchBody }), async (req, res) => {
  await service.updateBranch(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, null, 'Branch saved');
});
router.patch('/:id/active', canEdit, validate({ params: idParams, body: activeBody }), async (req, res) => {
  await service.setBranchActive(req.valid.params.id, req.valid.body.active);
  ApiResponse.success(res, null, req.valid.body.active ? 'Branch enabled' : 'Branch disabled');
});

export default router;
