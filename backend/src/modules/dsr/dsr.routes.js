import { Router } from 'express';
import { z } from 'zod';
import { asc, eq, isNotNull, ne, and } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { dsrForm, statusSegment } from '../../db/schema/index.js';
import { ApiResponse } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import checklistRoutes from './checklist.routes.js';
import reviewRoutes from './review.routes.js';
import reportRoutes from './report.routes.js';

/** /api/dsr - the DSR page: Checklist, Review, Close DSR, DSR Report. Each tab checks its own page key. */
const router = Router();
const anyDsrTab = requirePage(PAGES.dsrChecklist, PAGES.dsrReview, PAGES.dsrClose, PAGES.dsrReport, PAGES.dsrPlan);

const recordTypeQuery = z.object({ recordType: z.enum(['Import', 'Export']) });

/** The status steps of a record type (statusSegment), in order: the Status list of the form and the update popup. */
router.get('/statuses', anyDsrTab, validate({ query: recordTypeQuery }), async (req, res) => {
  const rows = await db
    .select({
      step: statusSegment.statusStep,
      text: statusSegment.statusDesc,
      section: statusSegment.statusSectionStep,
    })
    .from(statusSegment)
    .where(eq(statusSegment.recordType, req.valid.query.recordType))
    .orderBy(asc(statusSegment.statusStep));
  ApiResponse.success(res, rows);
});

/** Everyone who made a DSR (the "Created by" filter). */
router.get('/users', anyDsrTab, async (req, res) => {
  const rows = await db
    .selectDistinct({ name: dsrForm.createdBy })
    .from(dsrForm)
    .where(and(isNotNull(dsrForm.createdBy), ne(dsrForm.createdBy, '')))
    .orderBy(asc(dsrForm.createdBy));
  ApiResponse.success(
    res,
    rows.map((row) => row.name),
  );
});

router.use('/checklist', checklistRoutes);
router.use('/', reviewRoutes);
router.use('/reports', reportRoutes);

export default router;
