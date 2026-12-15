import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse, BadRequestError } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { id, optionalId, text } from '../../core/validation/index.js';
import { PAGES } from '../auth/permissions.js';
import { columnCatalogue } from './reportColumns.js';
import * as service from './report.service.js';

/** /api/dsr/reports - DSR Report (old "DSR Report Designer"): per-agent column layouts, run, Excel. */
const router = Router();
const canUse = requirePage(PAGES.dsrReport);

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const idParams = z.object({ id });
const columnName = z.string().trim().min(1).max(100);
const columnList = z.array(columnName).min(1, 'Pick at least one column').max(120);
const closedQuery = z.object({ closedLimit: z.coerce.number().int().min(1).max(1000).default(30) });

const createBody = z
  .object({ clientId: optionalId, agentName: text(100), columns: columnList })
  .refine((body) => body.clientId || body.agentName, { message: 'Pick the agent', path: ['clientId'] });

const updateBody = z
  .object({ columns: columnList.optional(), active: z.boolean().optional() })
  .refine((body) => body.columns || body.active !== undefined, { message: 'Nothing to change' });

const previewQuery = closedQuery.extend({
  clientId: optionalId,
  agentName: text(100),
  columns: z
    .string()
    .trim()
    .min(1, 'Pick at least one column')
    .transform((value) =>
      value
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
    ),
});

router.get('/columns', canUse, (req, res) => {
  ApiResponse.success(res, columnCatalogue());
});

router.get('/preview', canUse, validate({ query: previewQuery }), async (req, res) => {
  const { closedLimit, ...input } = req.valid.query;
  if (!input.clientId && !input.agentName) throw new BadRequestError('Pick the agent');
  ApiResponse.success(res, await service.previewReport(input, closedLimit));
});

router.get('/', canUse, async (req, res) => {
  ApiResponse.success(res, await service.listLayouts());
});

router.get('/:id', canUse, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await service.getLayout(req.valid.params.id));
});

router.get('/:id/run', canUse, validate({ params: idParams, query: closedQuery }), async (req, res) => {
  ApiResponse.success(res, await service.runLayout(req.valid.params.id, req.valid.query.closedLimit));
});

router.get('/:id/excel', canUse, validate({ params: idParams, query: closedQuery }), async (req, res) => {
  const { buffer, fileName } = await service.layoutExcel(req.valid.params.id, req.valid.query.closedLimit);
  res.attachment(fileName).type(XLSX_TYPE).send(buffer);
});

router.post('/', canUse, validate({ body: createBody }), async (req, res) => {
  const layoutId = await service.createLayout(req.valid.body, req.user.name);
  ApiResponse.created(res, { id: layoutId }, 'Report layout saved');
});

// no delete (the old page had none): a layout is switched off with active: false
router.put('/:id', canUse, validate({ params: idParams, body: updateBody }), async (req, res) => {
  await service.updateLayout(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, null, 'Report layout updated');
});

export default router;
