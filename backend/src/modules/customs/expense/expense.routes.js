import { Router } from 'express';
import multer from 'multer';
import { requirePage } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { PAGES } from '../../auth/permissions.js';
import { requireExpenseViewer, requireRecordTypePage } from '../operation/operation.access.js';
import * as controller from './expense.controller.js';
import {
  addConsoleLineBody,
  addLineBody,
  approvalBody,
  consoleFileParams,
  editLineBody,
  fileParams,
  lineParams,
  receiptQuery,
} from './expense.validation.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } });

/** /api/expense/:recordType/:id - Expense Filling of one shipment (old /ExpenseFile/ExpenseForm) */
const router = Router();
const file = '/:recordType/:id';
const forFile = [requireRecordTypePage, validate({ params: fileParams })];
const forViewer = [requireExpenseViewer, validate({ params: fileParams })];
const forLine = [requireRecordTypePage, validate({ params: lineParams })];

router.get(file, forViewer, controller.expenseFile);
// a console line has its own (shorter) form; registered before the shared route so it answers first
router.post(
  '/console/:id/lines',
  requirePage(PAGES.importConsole),
  upload.single('file'),
  validate({ params: consoleFileParams, body: addConsoleLineBody }),
  controller.addConsoleExpense,
);
router.post(
  `${file}/lines`,
  requireRecordTypePage,
  upload.single('file'),
  validate({ params: fileParams, body: addLineBody }),
  controller.addExpense,
);
router.get(
  `${file}/lines/:expenseId/file`,
  requireExpenseViewer,
  validate({ params: lineParams, query: receiptQuery }),
  controller.receipt,
);
// edit: a wrong amount / receipt / date; delete marks the line deleted (status 3), it stays in the list in red
router.patch(
  `${file}/lines/:expenseId`,
  requireRecordTypePage,
  upload.single('file'),
  validate({ params: lineParams, body: editLineBody }),
  controller.editExpense,
);
router.delete(`${file}/lines/:expenseId`, forLine, controller.deleteExpense);
router.post(
  `${file}/send-for-approval`,
  requireRecordTypePage,
  validate({ params: fileParams, body: approvalBody }),
  controller.sendForApproval,
);
router.post(`${file}/close`, forFile, controller.close);
router.post(`${file}/reopen`, forFile, controller.reopen);

export default router;
