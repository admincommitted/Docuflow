import { Router } from 'express';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import * as masters from './masters.service.js';
import { cargoTypeBody, chargeBody, idParams, statusStepBody, statusStepsQuery } from './masters.validation.js';

/** /api/masters - Cargo type, Charges Master, Status Master: list, add, edit */
const router = Router();
router.use(requirePage(PAGES.masters));

function crud(path, { list, listQuery, create, update, body, label }) {
  router.get(path, validate({ query: listQuery }), async (req, res) => {
    ApiResponse.success(res, await list(req.valid.query));
  });
  router.post(path, validate({ body }), async (req, res) => {
    await create(req.valid.body, req.user.name);
    ApiResponse.created(res, null, `${label} added`);
  });
  router.put(`${path}/:id`, validate({ params: idParams, body }), async (req, res) => {
    await update(req.valid.params.id, req.valid.body, req.user.name);
    ApiResponse.success(res, null, `${label} saved`);
  });
}

crud('/charges', {
  list: masters.listCharges,
  create: masters.createCharge,
  update: masters.updateCharge,
  body: chargeBody,
  label: 'Charge',
});
crud('/cargo-types', {
  list: masters.listCargoTypes,
  create: masters.createCargoType,
  update: masters.updateCargoType,
  body: cargoTypeBody,
  label: 'Cargo type',
});
crud('/status-steps', {
  list: ({ recordType }) => masters.listStatusSteps(recordType),
  listQuery: statusStepsQuery,
  create: masters.createStatusStep,
  update: masters.updateStatusStep,
  body: statusStepBody,
  label: 'Status step',
});

export default router;
