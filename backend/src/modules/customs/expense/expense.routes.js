import { Router } from 'express';
import multer from 'multer';
import { validate } from '../../../middlewares/validate.middleware.js';
import { requireRecordTypePage } from '../operation/operation.access.js';
import * as controller from './expense.controller.js';
import { addLineBody, approvalBody, fileParams, lineParams, receiptQuery } from './expense.validation.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } });

/** /api/expense/:recordType/:id - Expense Filling of one shipment (old /ExpenseFile/ExpenseForm) */
const router = Router();
const file = '/:recordType/:id';
const forFile = [requireRecordTypePage, validate({ params: fileParams })];
const forLine = [requireRecordTypePage, validate({ params: lineParams })];

router.get(file, forFile, controller.expenseFile);
router.post(
  `${file}/lines`,
  requireRecordTypePage,
  upload.single('file'),
  validate({ params: fileParams, body: addLineBody }),
  controller.addExpense,
);
router.get(
  `${file}/lines/:expenseId/file`,
  requireRecordTypePage,
  validate({ params: lineParams, query: receiptQuery }),
  controller.receipt,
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
