import { Router } from 'express';
import { z } from 'zod';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import { counts } from './dashboard.controller.js';
import analyticsRoutes from './analytics.routes.js';

/** /api/dashboard - ?refresh=1 reads the numbers again instead of the cached copy */
const router = Router();
const countsQuery = z.object({ refresh: z.enum(['0', '1']).optional() });

router.use('/analytics', analyticsRoutes);
router.get('/counts', requirePage(PAGES.dashboard), validate({ query: countsQuery }), counts);

export default router;
