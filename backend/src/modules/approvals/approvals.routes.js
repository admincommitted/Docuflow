import { Router } from 'express';
import { z } from 'zod';
import { ApiResponse, ForbiddenError } from '../../core/http/index.js';
import { id, jsonOf, optionalId, optionalIsoDate, requiredText, text } from '../../core/validation/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { PAGES } from '../auth/permissions.js';
import { requireRecordTypePage } from '../customs/operation/operation.access.js';
import { sendStoredFile } from '../customs/operation/operation.files.js';
import * as accounts from './approvals.accounts.js';
import * as billing from './approvals.billing.js';
import * as quotation from './approvals.quotation.js';
import * as actions from './approvals.actions.js';
import * as consoleBills from './approvals.console.js';
import { exportWorkQueue } from './approvals.export.js';
import * as lists from './approvals.service.js';
import { cachedRead } from './approvals.cache.js';

// tab counts 30 s; the "All" lists of Accounts / Bills (every job, 1-2 s to build) 45 s
const COUNTS_TTL_MS = 30 * 1000;
const ALL_LIST_TTL_MS = 45 * 1000;
const cachedAll = (kind, query, read) =>
  query.status === 'all' ? cachedRead(`${kind}:${JSON.stringify(query)}`, ALL_LIST_TTL_MS, read) : read();

/**
 * /api/approvals: the Work Queue page lists (one row per job) and the director's / accounts' actions, which the Expense
 * Filling page calls too. Expense lines need the approval-expense page, the bill the approval-bill page, paying
 * lines the account-pay page.
 */
const router = Router();
const expenseApprover = requirePage(PAGES.approvalExpense);
const billApprover = requirePage(PAGES.approvalBill);
const accountsUser = requirePage(PAGES.accountPay);
const billingUser = requirePage(PAGES.billing);
// the bill approver may check a bill against the rate card too
const quotationReader = requirePage(PAGES.billing, PAGES.approvalBill);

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

const accountsQuery = listQuery(['toPay', 'paid', 'all'], 'toPay').and(
  z.object({ charge: text(100), dateBy: z.enum(['be', 'sent', 'paid']).default('be') }),
);

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const istToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
const oneYearAgo = () => {
  const day = new Date(`${istToday()}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 366);
  return day.toISOString().slice(0, 10);
};
/** The tab's list as Excel: every row of the filters; file work-queue-<tab>-<yyyy-mm-dd>.xlsx */
const sendExcel =
  (kind, fileKind = kind) =>
  async (req, res) => {
    const buffer = await exportWorkQueue(kind, req.valid.query);
    res.attachment(`work-queue-${fileKind}-${istToday()}.xlsx`).type(XLSX_TYPE).send(buffer);
  };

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

router.get(
  '/counts',
  requirePage(PAGES.approvalExpense, PAGES.approvalBill, PAGES.accountPay, PAGES.billing),
  async (req, res) => {
    const pages = req.user.pages;
    const kinds = {
      expenses: pages.includes(PAGES.approvalExpense),
      bills: pages.includes(PAGES.approvalBill),
      accounts: pages.includes(PAGES.accountPay),
      billing: pages.includes(PAGES.billing),
    };
    ApiResponse.success(
      res,
      await cachedRead(`counts:${JSON.stringify(kinds)}`, COUNTS_TTL_MS, () => lists.pendingCounts(kinds)),
    );
  },
);

router.get('/accounts', accountsUser, validate({ query: accountsQuery }), async (req, res) => {
  const { query } = req.valid;
  ApiResponse.success(res, await cachedAll('accounts', query, () => accounts.listAccountJobs(query)));
});
router.get('/accounts/export', accountsUser, validate({ query: accountsQuery }), sendExcel('accounts'));
router.get('/accounts/charges', accountsUser, async (req, res) => {
  ApiResponse.success(res, await accounts.chargeOptions());
});
router.post(
  '/accounts/:recordType/:id/pay',
  accountsUser,
  accounts.accountFileUpload,
  validate({ params: jobParams, body: payBody }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    const result = await accounts.payLines(recordType, shipmentId, req.valid.body, req.file, req.user.name);
    billing.clearBillingCache();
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
    const { query } = req.valid;
    ApiResponse.success(res, await cachedAll('bills', query, () => lists.listBillJobs(query)));
  },
);

const expenseQuery = listQuery(['pending', 'approved', 'rejected', 'all']);
const billQuery = listQuery(['pending', 'approved', 'revised', 'all']);
router.get('/expenses/export', expenseApprover, validate({ query: expenseQuery }), sendExcel('expenses'));
router.get('/bills/export', billApprover, validate({ query: billQuery }), sendExcel('bills'));
router.get(
  '/console-bills/export',
  billApprover,
  validate({ query: billQuery }),
  sendExcel('console-bills', 'break-bulk-bills'),
);

const job = '/:recordType/:id';

router.post(
  `/expenses${job}/approve`,
  expenseApprover,
  validate({ params: jobParams, body: approveLinesBody }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    const result = await actions.approveExpenseLines(recordType, shipmentId, req.valid.body, req.user.name);
    billing.clearBillingCache();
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
    billing.clearBillingCache();
    ApiResponse.success(res, result, `${result.rejected} line(s) rejected`);
  },
);
router.post(`/bills${job}/approve`, billApprover, validate({ params: jobParams }), async (req, res) => {
  const { recordType, id: shipmentId } = req.valid.params;
  const result = await actions.approveBill(recordType, shipmentId, req.user.name);
  billing.clearBillingCache();
  ApiResponse.success(res, result, 'Bill approved');
});
router.post(
  `/bills${job}/revise`,
  billApprover,
  validate({ params: jobParams, body: reviseBody }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    const result = await actions.reviseBill(recordType, shipmentId, req.valid.body.instruction, req.user.name);
    billing.clearBillingCache();
    ApiResponse.success(res, result, 'Bill sent back to billing');
  },
);

router.post('/bills/bulk-approve', billApprover, validate({ body: bulkApproveBody }), async (req, res) => {
  const result = await actions.bulkApproveBills(req.valid.body.items, req.user.name);
  billing.clearBillingCache();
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
  await sendStoredFile(res, await consoleBills.consoleBillFile(req.valid.params.id));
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

// ---------- Billing ----------
const billingFilters = z
  .object({
    search: text(100),
    branch: z
      .string()
      .trim()
      .max(10)
      .regex(/^[A-Za-z]*$/, 'Branch is letters only')
      .optional()
      .transform((value) => value?.toUpperCase() || null),
    division: z
      .enum(['AI', 'AE', 'SI', 'SE', ''])
      .optional()
      .transform((value) => value || null),
    party: text(200),
    // no start date: the last 60 days (the tab's default); an older start reads every job since then
    from: optionalIsoDate.transform((value) => value || billing.billingDefaultFrom()),
    to: optionalIsoDate,
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'From date is after the to date',
    path: ['from'],
  })
  // every job since From is read and summed (2 years: 29k jobs, 11 s), so From goes back one year at most
  .refine((query) => query.from >= oneYearAgo(), {
    message: 'Pick a From date within the last year.',
    path: ['from'],
  });
const billingListQuery = billingFilters.and(
  z.object({
    status: z.enum([...billing.BILLING_STATUSES, 'all']).default('unbilled'),
    refresh: z
      .enum(['1', ''])
      .optional()
      .transform((value) => value === '1'),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(10).max(200).default(25),
  }),
);
const jobItems = z
  .array(z.object({ recordType: z.enum(['import', 'export']), id }))
  .min(1, 'Tick the jobs first')
  .max(200);
const amountText = z
  .string({ error: 'Amount is required' })
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Amount must be a number with up to 2 decimals')
  .refine((value) => Number(value) > 0, 'Amount must be more than 0');
const yes = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((value) => value === 'true' || value === '1');
// closeExpense: with sendNow, an open expense filling is closed first (same transaction)
const billBody = z.object({
  billNo: requiredText(100, 'Bill no'),
  amount: amountText,
  sendNow: yes,
  closeExpense: yes,
});
const bulkBillBody = billBody.extend({ items: jsonOf(jobItems), from: optionalIsoDate, to: optionalIsoDate });
const proformaQuery = z.object({
  keys: z
    .string()
    .trim()
    .max(4000)
    .transform((value) => value.split(',').filter(Boolean)),
});

router.get('/billing', billingUser, validate({ query: billingListQuery }), async (req, res) => {
  ApiResponse.success(res, await billing.listBillingJobs(req.valid.query));
});
router.get('/billing/export', billingUser, validate({ query: billingListQuery }), sendExcel('billing'));
router.get('/billing/counts', billingUser, validate({ query: billingFilters }), async (req, res) => {
  ApiResponse.success(res, await billing.billingCounts(req.valid.query));
});
router.get('/billing/options', billingUser, validate({ query: billingFilters }), async (req, res) => {
  ApiResponse.success(res, await billing.billingOptions(req.valid.query));
});
router.post(
  '/billing/:recordType/:id/bill',
  billingUser,
  accounts.accountFileUpload,
  validate({ params: jobParams, body: billBody }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    assertCanClose(req, [recordType]);
    const result = await billing.makeBill(recordType, shipmentId, req.valid.body, req.file, req.user.name);
    const message = result.closed
      ? 'Expenses closed, bill made and sent for approval'
      : result.sent
        ? 'Bill made and sent for approval'
        : 'Bill made';
    ApiResponse.success(res, result, message);
  },
);
router.post('/billing/:recordType/:id/send', billingUser, validate({ params: jobParams }), async (req, res) => {
  const { recordType, id: shipmentId } = req.valid.params;
  ApiResponse.success(res, await billing.sendBillForApproval(recordType, shipmentId), 'Bill sent for approval');
});
// Expense Filling: close the expense filling (the record type's page, as its own close) and send the bill, at once
router.post(
  '/billing/:recordType/:id/close-and-send',
  billingUser,
  requireRecordTypePage,
  validate({ params: jobParams }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    const result = await billing.closeAndSendBill(recordType, shipmentId);
    ApiResponse.success(
      res,
      result,
      result.closed ? 'Expenses closed and bill sent for approval' : 'Bill sent for approval',
    );
  },
);
router.post('/billing/send', billingUser, validate({ body: z.object({ items: jobItems }) }), async (req, res) => {
  const result = await billing.sendBillsForApproval(req.valid.body.items);
  ApiResponse.success(res, result, `${result.sent.length} bill(s) sent for approval, ${result.failed.length} not`);
});
router.post(
  '/billing/bulk/mark',
  billingUser,
  validate({ body: z.object({ items: jobItems, marked: z.boolean() }) }),
  async (req, res) => {
    const { items, marked } = req.valid.body;
    const result = await billing.setBulkMark(items, marked);
    ApiResponse.success(res, result, marked ? `${result.jobs} job(s) marked for bulk` : `Bulk mark taken off`);
  },
);
router.post(
  '/billing/bulk/bill',
  billingUser,
  accounts.accountFileUpload,
  validate({ body: bulkBillBody }),
  async (req, res) => {
    const { items, ...input } = req.valid.body;
    assertCanClose(
      req,
      items.map((item) => item.recordType),
    );
    const result = await billing.bulkBill(items, input, req.file, req.user.name);
    ApiResponse.success(res, result, `Bulk bill made for ${result.jobs} job(s)`);
  },
);
/** closing an expense filling with a bill needs the record type's page, as the filling's own close button */
function assertCanClose(req, recordTypes) {
  const { sendNow, closeExpense } = req.valid.body;
  if (!sendNow || !closeExpense) return;
  const page = { import: PAGES.importOperation, export: PAGES.exportOperation };
  if (recordTypes.some((type) => !req.user.pages?.includes(page[type]))) {
    throw new ForbiddenError('You cannot close this expense filling. Make the bill without sending it.');
  }
}

router.get('/billing/:recordType/:id/quotation', quotationReader, validate({ params: jobParams }), async (req, res) => {
  const { recordType, id: shipmentId } = req.valid.params;
  ApiResponse.success(res, await quotation.jobQuotation(recordType, shipmentId));
});
router.get(
  '/billing/:recordType/:id/proforma',
  quotationReader,
  validate({ params: jobParams, query: proformaQuery }),
  async (req, res) => {
    const { recordType, id: shipmentId } = req.valid.params;
    res.type('text/html').send(await quotation.proforma(recordType, shipmentId, req.valid.query.keys));
  },
);

export default router;
