import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse } from '../../core/http/index.js';
import { id, optionalId, optionalIsoDate, requiredText, text } from '../../core/validation/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import * as accounts from './approvals.accounts.js';
import * as actions from './approvals.actions.js';
import * as consoleBills from './approvals.console.js';
import * as lists from './approvals.service.js';

/**
 * /api/approvals: the Work Queue page lists (one row per job) and the director's / accounts' actions, which the Expense
 * Filling page calls too. Expense lines need the approval-expense page, the bill the approval-bill page, paying
 * lines the account-pay page.
 */
const router = Router();
const expenseApprover = requirePage(PAGES.approvalExpense);
const billApprover = requirePage(PAGES.approvalBill);
const accountsUser = requirePage(PAGES.accountPay);

const listQuery = (statuses, defaultStatus = 'pending') =>
  z
    .object({
      status: z.enum(statuses).default(defaultStatus),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(10).max(200).default(25),
      search: text(100),
      recordType: z
        .enum(['Import', 'Export', ''])
        .optional()
        .transform((value) => value || null),
      expenseById: optionalId,
      from: optionalIsoDate,
      to: optionalIsoDate,
    })
    .refine((query) => !query.from || !query.to || query.from <= query.to, {
      message: 'From date is after the to date',
      path: ['from'],
    });

const jobParams = z.object({ recordType: z.enum(['import', 'export']), id });
const lineIds = z.array(id).min(1).max(500);

const approveLinesBody = z.object({ ids: lineIds.optional(), note: text(500) });
const rejectLinesBody = z.object({ ids: lineIds, reason: requiredText(500, 'Reason') });
const reviseBody = z.object({ instruction: requiredText(1000, 'Instruction') });
const bulkApproveBody = z.object({
  items: z
    .array(z.object({ recordType: z.enum(['import', 'export']), id }))
    .min(1)
    .max(200),
});
const consoleParams = z.object({ id });

// multipart: ids as a JSON array ("[1,2]"), "1,2", or the field repeated (ids / ids[])
const payIds = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return value.split(',');
    }
  },
  z.array(id, { error: 'Pick the lines to pay' }).min(1, 'Pick the lines to pay').max(200),
);
const payBody = z.object({ ids: payIds, transactionNo: requiredText(100, 'Transaction no') });

router.get('/counts', requirePage(PAGES.approvalExpense, PAGES.approvalBill, PAGES.accountPay), async (req, res) => {
  const pages = req.user.pages;
  ApiResponse.success(
    res,
    await lists.pendingCounts({
      expenses: pages.includes(PAGES.approvalExpense),
      bills: pages.includes(PAGES.approvalBill),
      accounts: pages.includes(PAGES.accountPay),
    }),
  );
});

router.get(
  '/accounts',
  accountsUser,
  validate({ query: listQuery(['toPay', 'paid', 'all'], 'toPay') }),
  async (req, res) => {
    ApiResponse.success(res, await accounts.listAccountJobs(req.valid.query));
  },
);
router.post(
  '/accounts/:recordType/:id/pay',
  accountsUser,
  accounts.accountFileUpload,
  validate({ params: jobParams, body: payBody }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    const result = await accounts.payLines(recordType, shipmentId, req.valid.body, req.file, req.user.name);
    ApiResponse.success(res, result, `${result.paid} line(s) paid`);
  },
);

router.get(
  '/expenses',
  expenseApprover,
  validate({ query: listQuery(['pending', 'approved', 'rejected', 'all']) }),
  async (req, res) => {
    ApiResponse.success(res, await lists.listExpenseJobs(req.valid.query));
  },
);
router.get(
  '/bills',
  billApprover,
  validate({ query: listQuery(['pending', 'approved', 'revised', 'all']) }),
  async (req, res) => {
    ApiResponse.success(res, await lists.listBillJobs(req.valid.query));
  },
);

const job = '/:recordType/:id';

router.post(
  `/expenses${job}/approve`,
  expenseApprover,
  validate({ params: jobParams, body: approveLinesBody }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    const result = await actions.approveExpenseLines(recordType, shipmentId, req.valid.body, req.user.name);
    ApiResponse.success(res, result, `${result.approved} line(s) approved`);
  },
);
router.post(
  `/expenses${job}/reject`,
  expenseApprover,
  validate({ params: jobParams, body: rejectLinesBody }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    const result = await actions.rejectExpenseLines(recordType, shipmentId, req.valid.body, req.user.name);
    ApiResponse.success(res, result, `${result.rejected} line(s) rejected`);
  },
);
router.post(`/bills${job}/approve`, billApprover, validate({ params: jobParams }), async (req, res) => {
  const { recordType, id: shipmentId } = req.valid.params;
  ApiResponse.success(res, await actions.approveBill(recordType, shipmentId, req.user.name), 'Bill approved');
});
router.post(
  `/bills${job}/revise`,
  billApprover,
  validate({ params: jobParams, body: reviseBody }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    const result = await actions.reviseBill(recordType, shipmentId, req.valid.body.instruction, req.user.name);
    ApiResponse.success(res, result, 'Bill sent back to billing');
  },
);

router.post('/bills/bulk-approve', billApprover, validate({ body: bulkApproveBody }), async (req, res) => {
  const result = await actions.bulkApproveBills(req.valid.body.items, req.user.name);
  ApiResponse.success(res, result, `${result.approved.length} bill(s) approved, ${result.failed.length} not`);
});

router.get(
  '/console-bills',
  billApprover,
  validate({ query: listQuery(['pending', 'approved', 'revised', 'all']) }),
  async (req, res) => {
    ApiResponse.success(res, await consoleBills.listConsoleBills(req.valid.query));
  },
);
router.get('/console-bills/:id/bill-file', billApprover, validate({ params: consoleParams }), async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(await consoleBills.consoleBillFile(req.valid.params.id));
});
router.post('/console-bills/:id/approve', billApprover, validate({ params: consoleParams }), async (req, res) => {
  ApiResponse.success(res, await consoleBills.approveConsoleBill(req.valid.params.id, req.user.name), 'Bill approved');
});
router.post(
  '/console-bills/:id/revise',
  billApprover,
  validate({ params: consoleParams, body: reviseBody }),
  async (req, res) => {
    const { id: shipmentId } = req.valid.params;
    const result = await consoleBills.reviseConsoleBill(shipmentId, req.valid.body.instruction, req.user.name);
    ApiResponse.success(res, result, 'Bill sent back to billing');
  },
);

export default router;
