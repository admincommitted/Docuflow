import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse } from '../../core/http/index.js';
import { id, optionalId, optionalIsoDate, requiredText, text } from '../../core/validation/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import * as service from './review.service.js';

/** /api/dsr: Review (open DSRs: status update, close) and Close DSR (closed DSRs: history, reopen). */
const router = Router();
const canRead = requirePage(PAGES.dsrReview, PAGES.dsrClose, PAGES.dsrPlan);
const canPlan = requirePage(PAGES.dsrPlan);
const canReview = requirePage(PAGES.dsrReview);
const canReopen = requirePage(PAGES.dsrClose);

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SEARCH_IN = ['all', 'job', 'besb', 'master', 'house', 'docket', 'importer', 'agent'];

const flag = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((value) => value === 'true' || value === '1');

const listQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(10).max(200).default(25),
    search: text(100),
    searchIn: z.enum(SEARCH_IN).default('all'),
    createdBy: text(100),
    recordType: z
      .enum(['Import', 'Export', ''])
      .optional()
      .transform((value) => value || null),
    clientId: optionalId,
    statusStep: z.coerce.number().int().min(0).max(999).optional().catch(undefined),
    from: optionalIsoDate,
    to: optionalIsoDate,
    priority: flag,
    planned: z.enum(['all', 'mine', 'others', 'none']).catch('all'),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'From date is after the to date',
    path: ['from'],
  });

const idParams = z.object({ id });

// otherStatus: a status not in the list ("Other"); the step then stays where it is
const statusBody = z
  .object({
    statusStep: z.coerce.number().int().min(0).max(999).optional().nullable(),
    otherStatus: z.string().trim().max(100).optional().nullable(),
    text: requiredText(350, "Today's update"),
    isPriority: z.boolean().default(false),
    allowBack: z.boolean().default(false),
  })
  .refine((body) => body.statusStep != null || body.otherStatus, { message: 'Pick a status', path: ['statusStep'] });

const closeBody = z.object({ force: z.boolean().default(false) });

const idsBody = z.object({
  ids: z
    .array(id)
    .min(1, 'Tick at least one row')
    .max(200, 'Tick at most 200 rows at a time')
    .transform((ids) => [...new Set(ids)]),
});

// /reports/... and /checklist/... belong to other routers: only a number is a DSR id here
const numericId = (req, res, next) => (/^\d+$/.test(req.params.id) ? next() : next('route'));

const sendExcel = (open) => async (req, res) => {
  const { buffer, count, capped } = await service.exportDsr(open, req.valid.query, req.user.id);
  res
    .set('X-Row-Count', String(count))
    .set('X-Capped', capped ? '1' : '0')
    .attachment(`${open ? 'open' : 'closed'}-dsr.xlsx`)
    .type(XLSX_TYPE)
    .send(Buffer.from(buffer));
};

router.get('/open', canRead, validate({ query: listQuery }), async (req, res) => {
  ApiResponse.success(res, await service.listDsr(true, req.valid.query, req.user.id));
});
router.get('/closed', canRead, validate({ query: listQuery }), async (req, res) => {
  ApiResponse.success(res, await service.listDsr(false, req.valid.query, req.user.id));
});
router.get('/open/export', canRead, validate({ query: listQuery }), sendExcel(true));
router.get('/closed/export', canRead, validate({ query: listQuery }), sendExcel(false));

// old Operation Status: "Plan" puts ticked open DSRs in the user's planning basket, "Return" sends them back
router.post('/plan', canPlan, validate({ body: idsBody }), async (req, res) => {
  const result = await service.planDsr(req.valid.body.ids, req.user);
  ApiResponse.success(res, result, `${result.count} planned`);
});
router.post('/return', canPlan, validate({ body: idsBody }), async (req, res) => {
  const result = await service.returnDsr(req.valid.body.ids, req.user);
  ApiResponse.success(res, result, `${result.count} returned`);
});

router.get('/:id/history', numericId, canRead, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await service.historyOf(req.valid.params.id));
});
router.post('/:id/status', numericId, canReview, validate({ params: idParams, body: statusBody }), async (req, res) => {
  const result = await service.updateStatus(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, result, 'Status updated');
});
router.post('/:id/close', numericId, canReview, validate({ params: idParams, body: closeBody }), async (req, res) => {
  const result = await service.closeDsr(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, result, result.closed ? 'DSR closed' : undefined);
});
router.post('/:id/reopen', numericId, canReopen, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await service.reopenDsr(req.valid.params.id, req.user.name), 'DSR reopened');
});

export default router;
