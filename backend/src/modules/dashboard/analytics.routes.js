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
  .object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    refresh,
    // client = the agent (clientName, e.g. one forwarder with many importers); party = one importer / exporter name
    // as the lists show it; port = one port code. Any of them together.
    client: z.string().trim().max(500).optional().default(''),
    party: z.string().trim().max(300).optional().default(''),
    port: z.string().trim().toUpperCase().max(20).optional().default(''),
  })
  .transform(({ from, to, refresh: again, client, party, port }) => ({
    ...analytics.defaultRange(),
    ...(from && to && { from, to }),
    client: client.replace(/\s+/g, ' '),
    party: party.replace(/\s+/g, ' '),
    port,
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
const importersQuery = z.object({ client: z.string().trim().min(1).max(500) });
const pendingQuery = z.object({ refresh });

router.get('/summary', canView, validate({ query: summaryQuery }), async (req, res) => {
  const { from, to, client, party, port, again } = req.valid.query;
  ApiResponse.success(res, await analytics.getSummary({ from, to, client, party, port, force: again === '1' }));
});
// the filter's two lists: every agent, and every importer / exporter of one agent (all years)
router.get('/agents', canView, async (req, res) => {
  ApiResponse.success(res, await analytics.getAgents());
});
router.get('/importers', canView, validate({ query: importersQuery }), async (req, res) => {
  ApiResponse.success(res, await analytics.getImportersOf(req.valid.query.client));
});
router.get('/yearly', canView, validate({ query: yearlyQuery }), async (req, res) => {
  const { type, via, refresh: again } = req.valid.query;
  ApiResponse.success(res, await analytics.getYearly({ type, via, force: again === '1' }));
});
router.get('/pending', canView, validate({ query: pendingQuery }), async (req, res) => {
  ApiResponse.success(res, await analytics.getPending({ force: req.valid.query.refresh === '1' }));
});

export default router;
