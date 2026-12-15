import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse } from '../../core/http/index.js';
import { isoDate } from '../../core/validation/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import * as analytics from './analytics.service.js';

/** /api/dashboard/analytics - the Analytics tab; ?refresh=1 reads again instead of the kept copy */
const router = Router();
const canView = requirePage(PAGES.dashboardAnalytics);
const MAX_DAYS = 366;
const refresh = z.enum(['0', '1']).optional();

const summaryQuery = z
  .object({ from: isoDate.optional(), to: isoDate.optional(), refresh })
  .transform(({ from, to, refresh: again }) => ({
    ...analytics.defaultRange(),
    ...(from && to && { from, to }),
    again,
  }))
  .refine((range) => range.from <= range.to, { message: 'The "from" date is after the "to" date', path: ['from'] })
  .refine((range) => (new Date(range.to) - new Date(range.from)) / 86400000 < MAX_DAYS, {
    message: `Pick at most ${MAX_DAYS} days`,
    path: ['from'],
  });
const yearlyQuery = z.object({
  type: z.enum(['Import', 'Export']).default('Import'),
  via: z.enum(['Both', 'Air', 'Sea']).default('Both'),
  refresh,
});
const pendingQuery = z.object({ refresh });

router.get('/summary', canView, validate({ query: summaryQuery }), async (req, res) => {
  const { from, to, again } = req.valid.query;
  ApiResponse.success(res, await analytics.getSummary({ from, to, force: again === '1' }));
});
router.get('/yearly', canView, validate({ query: yearlyQuery }), async (req, res) => {
  const { type, via, refresh: again } = req.valid.query;
  ApiResponse.success(res, await analytics.getYearly({ type, via, force: again === '1' }));
});
router.get('/pending', canView, validate({ query: pendingQuery }), async (req, res) => {
  ApiResponse.success(res, await analytics.getPending({ force: req.valid.query.refresh === '1' }));
});

export default router;
