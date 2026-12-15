import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { requiredText } from '../../core/validation/index.js';
import { PAGES } from '../auth/permissions.js';
import * as service from './department.service.js';
import { activeBody, idParams } from './masters.validation.js';

/** /api/masters/departments - Department Master and Department Report */
const router = Router();
const canEdit = requirePage(PAGES.masterDepartment);

const departmentBody = z.object({
  name: requiredText(100, 'Department name'),
  branchName: requiredText(100, 'Branch'),
});

router.get('/', requirePage(PAGES.masterDepartment, PAGES.masterDepartmentReport), async (req, res) => {
  ApiResponse.success(res, await service.listDepartments());
});
router.post('/', canEdit, validate({ body: departmentBody }), async (req, res) => {
  await service.createDepartment(req.valid.body, req.user.name);
  ApiResponse.created(res, null, 'Department added');
});
router.put('/:id', canEdit, validate({ params: idParams, body: departmentBody }), async (req, res) => {
  await service.updateDepartment(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, null, 'Department saved');
});
router.patch('/:id/active', canEdit, validate({ params: idParams, body: activeBody }), async (req, res) => {
  await service.setDepartmentActive(req.valid.params.id, req.valid.body.active);
  ApiResponse.success(res, null, req.valid.body.active ? 'Department enabled' : 'Department disabled');
});

export default router;
