import { Router } from 'express';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import * as masters from './masters.service.js';
import agentRoutes from './agent.routes.js';
import branchRoutes from './branch.routes.js';
import companyDocsRoutes from './companyDocs.routes.js';
import departmentRoutes from './department.routes.js';
import emailRoutes from './email.routes.js';
import quotationRoutes from './quotation.routes.js';
import userRoutes from './user.routes.js';
import { cargoTypeBody, chargeBody, idParams, statusStepBody, statusStepsQuery } from './masters.validation.js';

/** /api/masters - every master; each one checks its own page (PAGES in modules/auth/permissions.js) */
const router = Router();

router.use('/branches', branchRoutes);
router.use('/departments', departmentRoutes);
router.use('/agents', agentRoutes);
router.use('/users', userRoutes);
router.use('/email-notifications', emailRoutes);
router.use('/quotations', quotationRoutes);
router.use('/company-docs', companyDocsRoutes);

// Cargo type, Charges Master, Status Master: list, add, edit
function crud(path, { page, list, listQuery, create, update, body, label }) {
  router.get(path, requirePage(page), validate({ query: listQuery }), async (req, res) => {
    ApiResponse.success(res, await list(req.valid.query));
  });
  router.post(path, requirePage(page), validate({ body }), async (req, res) => {
    await create(req.valid.body, req.user.name);
    ApiResponse.created(res, null, `${label} added`);
  });
  router.put(`${path}/:id`, requirePage(page), validate({ params: idParams, body }), async (req, res) => {
    await update(req.valid.params.id, req.valid.body, req.user.name);
    ApiResponse.success(res, null, `${label} saved`);
  });
}

crud('/charges', {
  page: PAGES.masterCharges,
  list: masters.listCharges,
  create: masters.createCharge,
  update: masters.updateCharge,
  body: chargeBody,
  label: 'Charge',
});
crud('/cargo-types', {
  page: PAGES.masterCargoType,
  list: masters.listCargoTypes,
  create: masters.createCargoType,
  update: masters.updateCargoType,
  body: cargoTypeBody,
  label: 'Cargo type',
});
crud('/status-steps', {
  page: PAGES.masterStatus,
  list: ({ recordType }) => masters.listStatusSteps(recordType),
  listQuery: statusStepsQuery,
  create: masters.createStatusStep,
  update: masters.updateStatusStep,
  body: statusStepBody,
  label: 'Status step',
});

export default router;
