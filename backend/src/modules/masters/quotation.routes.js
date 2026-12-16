import { Router } from 'express';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import * as service from './quotation.service.js';
import { estimateHtml, rateCardHtml } from './quotation.print.js';
import { activeBody, idParams } from './masters.validation.js';
import { estimateBody, quotationBody, quotationListQuery, renewBody } from './quotation.validation.js';

/** /api/masters/quotations - client rate cards (old Quotation Master + Quotation View) */
const router = Router();
const canView = requirePage(PAGES.masterQuotation, PAGES.masterQuotationReport);
const canEdit = requirePage(PAGES.masterQuotation);

router.get('/', canView, validate({ query: quotationListQuery }), async (req, res) => {
  ApiResponse.success(res, await service.listQuotations(req.valid.query));
});
router.get('/options', canEdit, async (req, res) => {
  ApiResponse.success(res, await service.quotationOptions());
});
router.get('/:id', canView, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await service.quotationDetails(req.valid.params.id));
});
router.get('/:id/print', canView, validate({ params: idParams }), async (req, res) => {
  const card = await service.quotationDetails(req.valid.params.id);
  res.type('text/html').send(rateCardHtml(card));
});
router.post('/:id/estimate', canView, validate({ params: idParams, body: estimateBody }), async (req, res) => {
  ApiResponse.success(res, await service.estimateQuotation(req.valid.params.id, req.valid.body));
});
router.post('/:id/estimate/print', canView, validate({ params: idParams, body: estimateBody }), async (req, res) => {
  res.type('text/html').send(estimateHtml(await service.estimateForPrint(req.valid.params.id, req.valid.body)));
});
router.post('/:id/renew', canEdit, validate({ params: idParams, body: renewBody }), async (req, res) => {
  const newId = await service.renewQuotation(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.created(res, { id: newId }, `Quotation #${req.valid.params.id} renewed as #${newId}`);
});
router.post('/', canEdit, validate({ body: quotationBody }), async (req, res) => {
  const id = await service.createQuotation(req.valid.body, req.user.name);
  ApiResponse.created(res, { id }, `Quotation #${id} saved`);
});
router.put('/:id', canEdit, validate({ params: idParams, body: quotationBody }), async (req, res) => {
  await service.updateQuotation(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, null, 'Quotation saved');
});
router.patch('/:id/active', canEdit, validate({ params: idParams, body: activeBody }), async (req, res) => {
  await service.setQuotationActive(req.valid.params.id, req.valid.body.active, req.user.name);
  ApiResponse.success(res, null, req.valid.body.active ? 'Quotation made active' : 'Quotation made inactive');
});

export default router;
