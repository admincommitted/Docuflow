import { ApiResponse } from '../../../core/http/index.js';
import { clearBillingCache } from '../../approvals/approvals.billing.js';
import { sendStoredFile } from '../operation/operation.files.js';
import * as expenseService from './expense.service.js';

export async function expenseFile(req, res) {
  const { recordType, id } = req.valid.params;
  ApiResponse.success(res, await expenseService.expenseFileOf(recordType, id, req.user));
}

export async function addExpense(req, res) {
  const { recordType, id } = req.valid.params;
  const result = await expenseService.addExpense(recordType, id, req.valid.body.line, req.file, req.user.name);
  clearBillingCache();
  ApiResponse.created(res, result, 'Expense saved');
}

export async function addConsoleExpense(req, res) {
  const result = await expenseService.addExpense(
    'console',
    req.valid.params.id,
    req.valid.body.line,
    req.file,
    req.user.name,
  );
  ApiResponse.created(res, result, 'Expense saved');
}

export async function editExpense(req, res) {
  const { recordType, id, expenseId } = req.valid.params;
  const result = await expenseService.editExpense(recordType, id, expenseId, req.valid.body.line, req.file, req.user.name);
  clearBillingCache();
  ApiResponse.success(res, result, result.backToDirector ? 'Expense line changed, sent to the director again' : 'Expense line changed');
}

export async function deleteExpense(req, res) {
  const { recordType, id, expenseId } = req.valid.params;
  await expenseService.deleteExpense(recordType, id, expenseId, req.user.name);
  clearBillingCache();
  ApiResponse.success(res, null, 'Expense line deleted');
}

export async function receipt(req, res) {
  const { recordType, id, expenseId } = req.valid.params;
  await sendStoredFile(res, await expenseService.expenseReceiptOf(recordType, id, expenseId, req.valid.query.which));
}

export async function sendForApproval(req, res) {
  const { recordType, id } = req.valid.params;
  await expenseService.sendForApproval(recordType, id, req.valid.body.docketNo, req.user.name);
  clearBillingCache();
  ApiResponse.success(res, null, 'Sent for approval');
}

export async function close(req, res) {
  const { recordType, id } = req.valid.params;
  await expenseService.setClosed(recordType, id, true, req.user.name);
  clearBillingCache();
  ApiResponse.success(res, null, recordType === 'console' ? 'Console released' : 'Expenses closed');
}

export async function reopen(req, res) {
  const { recordType, id } = req.valid.params;
  await expenseService.setClosed(recordType, id, false, req.user.name);
  clearBillingCache();
  ApiResponse.success(res, null, 'Expenses opened again');
}
