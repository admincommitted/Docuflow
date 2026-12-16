import { ForbiddenError } from '../../../core/http/index.js';
import { PAGES } from '../../auth/permissions.js';

// console = the break bulk register (Console tab of Import Operation); only the expense routes take it
const PAGE_OF_RECORD_TYPE = {
  import: PAGES.importOperation,
  export: PAGES.exportOperation,
  console: PAGES.importConsole,
};

/** :recordType import needs the Import Operation page, export the Export Operation page, console the Console tab. */
export function requireRecordTypePage(req, res, next) {
  const page = PAGE_OF_RECORD_TYPE[req.params.recordType];
  if (page && req.user.pages?.includes(page)) return next();
  return next(new ForbiddenError('You do not have access to this page'));
}

/** Reading an Expense Filling file (and its receipts): the record type's page, an approver, accounts or billing. */
export function requireExpenseViewer(req, res, next) {
  const page = PAGE_OF_RECORD_TYPE[req.params.recordType];
  const pages = req.user.pages || [];
  // console lines never go to the expense approvers or accounts; the bill approver sees break bulk bills
  const others =
    req.params.recordType === 'console'
      ? [PAGES.approvalBill]
      : [PAGES.approvalExpense, PAGES.approvalBill, PAGES.accountPay, PAGES.billing];
  if (page && [page, ...others].some((allowed) => pages.includes(allowed))) return next();
  return next(new ForbiddenError('You do not have access to this page'));
}

const MONEY_ROLES = ['ADMIN', 'DIRECTOR'];
const MONEY_PAGES = [PAGES.billing, PAGES.accountPay, PAGES.approvalBill];

/** Expense / bill figures of a job: Admin / Director, or the Billing, Accounts or Bill approval pages. */
export const canSeeMoney = (user) =>
  (user?.roles || []).some((role) => MONEY_ROLES.includes(role)) ||
  (user?.pages || []).some((page) => MONEY_PAGES.includes(page));

/** The record types (Import / Export) the user may open, by the operation page. */
export const openRecordTypes = (user) =>
  [
    (user?.pages || []).includes(PAGES.importOperation) && 'import',
    (user?.pages || []).includes(PAGES.exportOperation) && 'export',
  ].filter(Boolean);
