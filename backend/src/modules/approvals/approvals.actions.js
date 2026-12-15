import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { ApiError, ConflictError, NotFoundError } from '../../core/http/index.js';
import { physicalPathOf } from '../customs/operation/operation.files.js';
import { shipmentKeys } from '../customs/expense/expense.service.js';
import {
  BILL_FLAGS,
  BILL_STATE,
  IST_NOW,
  IST_NOW_TEXT,
  LINE_PENDING,
  RECEIPT_CHARGES,
  jobShipment,
  latestReceipt,
} from './approvals.sql.js';

// Director actions, written here by line Id in one transaction (the old form matched a line by charge + amount and
// e-mailed on every approval; no e-mail here). The flags stay the old ones, so the old app keeps working.

const execObjects = (query) => db.execute(query, 'objects');
const idList = (ids) =>
  sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
const text = (value) => {
  if (value instanceof Date) return value.toISOString().slice(0, 16).replace('T', ' ');
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
};

/** One batch: run the update, keep it only when it changed exactly `expected` lines. */
export async function inTransaction(update, expected, after = sql``) {
  const [result] = await execObjects(sql`
    SET XACT_ABORT ON;
    DECLARE @ok bit = 0, @changed int = 0;
    BEGIN TRY
      BEGIN TRANSACTION;
      ${update}
      SET @changed = @@ROWCOUNT;
      IF @changed = ${expected}
      BEGIN
        ${after}
        COMMIT TRANSACTION;
        SET @ok = 1;
      END
      ELSE ROLLBACK TRANSACTION;
    END TRY
    BEGIN CATCH
      IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
      THROW;
    END CATCH
    SELECT @ok AS ok, @changed AS changed;`);
  return Boolean(result?.ok);
}

const lineState = (row) => {
  if (row.isBilled) return 'billed';
  if (String(row.status) === '2') return 'rejected';
  if (String(row.status) === '1') return 'saved';
  if (row.isPayed) return 'paid';
  if (row.isValid) return 'approved';
  return 'pending';
};

const NOT_PENDING_MESSAGE = {
  billed: 'is already billed: it cannot be approved or rejected any more',
  rejected: 'is already rejected',
  saved: 'is not sent for approval yet',
  paid: 'is already paid by accounts',
  approved: 'is already approved',
};

/** The job's lines with these ids; throws when one is not of this job or no longer waits for the director. */
async function pendingLinesOf(beNo, beDate, ids) {
  const rows = await execObjects(sql`
    SELECT Id, Charges, Amount, status, isValid, isPayed, isBilled FROM ExpenseDetails
    WHERE BE_or_SE_No = ${beNo} AND BE_or_SE_Date = ${beDate} AND Id IN (${idList(ids)})`);
  if (rows.length !== ids.length) throw new NotFoundError('Expense line not found on this shipment');
  for (const row of rows) {
    const state = lineState(row);
    if (state !== 'pending') throw new ConflictError(`${row.Charges} (₹${row.Amount}) ${NOT_PENDING_MESSAGE[state]}`);
  }
  return rows;
}

async function allPendingIds(beNo, beDate) {
  const rows = await execObjects(sql`
    SELECT ex.Id FROM ExpenseDetails ex
    WHERE ex.BE_or_SE_No = ${beNo} AND ex.BE_or_SE_Date = ${beDate} AND ${LINE_PENDING}`);
  return rows.map((row) => row.Id);
}

const CHANGED_MEANWHILE = 'The lines changed meanwhile (someone else acted on them). Reload and try again.';

/** ids: the lines to approve; none = every line of the job that waits for the director. */
export async function approveExpenseLines(recordTypeKey, id, { ids, note }, userName) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const lineIds = ids?.length ? [...new Set(ids)] : await allPendingIds(beNo, beDate);
  if (!lineIds.length) throw new ConflictError('No expense line of this shipment waits for approval');
  await pendingLinesOf(beNo, beDate, lineIds);
  // like the old approve: isValid 1, status '0', isValidDesc (the note, '' without one), updated, approveBy;
  // Email_Configuration.isValid = 1 as the old per-job form did
  const ok = await inTransaction(
    sql`UPDATE ex SET isValid = 1, status = '0', isValidDesc = ${note || ''}, updated = ${IST_NOW_TEXT},
        approveBy = ${userName}
      FROM ExpenseDetails ex
      WHERE ex.Id IN (${idList(lineIds)}) AND ex.BE_or_SE_No = ${beNo} AND ex.BE_or_SE_Date = ${beDate}
        AND ${LINE_PENDING};`,
    lineIds.length,
    sql`UPDATE Email_Configuration SET isValid = 1, Updated = ${IST_NOW}
      WHERE BE_Or_SE_No = ${beNo} AND BE_Or_SE_Date = ${beDate};`,
  );
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  return { approved: lineIds.length };
}

/** Old "Not Approve": status '2', isValid 0, the reason in isValidDesc (required here; the old bulk popup sent 'testing Desc.'). */
export async function rejectExpenseLines(recordTypeKey, id, { ids, reason }, userName) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const lineIds = [...new Set(ids)];
  await pendingLinesOf(beNo, beDate, lineIds);
  const ok = await inTransaction(
    sql`UPDATE ex SET isValid = 0, status = '2', isValidDesc = ${reason}, updated = ${IST_NOW_TEXT},
        approveBy = ${userName}
      FROM ExpenseDetails ex
      WHERE ex.Id IN (${idList(lineIds)}) AND ex.BE_or_SE_No = ${beNo} AND ex.BE_or_SE_Date = ${beDate}
        AND ${LINE_PENDING};`,
    lineIds.length,
  );
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  return { rejected: lineIds.length };
}

async function billStateOf(beNo, beDate) {
  const [row] = await execObjects(sql`
    SELECT ${BILL_STATE} AS state, e.instruction, e.isApprove, j.isSent, j.hasApproved, j.isBilled
    FROM (SELECT ${BILL_FLAGS} FROM ExpenseDetails ex WHERE ex.BE_or_SE_No = ${beNo} AND ex.BE_or_SE_Date = ${beDate}) j
    OUTER APPLY (${jobShipment(beNo, beDate)}) e`);
  return row;
}

/**
 * The bill card of the Expense Filling page: null when the job has no bill. state: billed (not sent for approval),
 * pending (waits for the director), approved, revised (sent back to billing with an instruction).
 */
export async function billSummaryOf(beNo, beDate) {
  const [[receipt], stateRow] = await Promise.all([
    execObjects(latestReceipt(beNo, beDate)),
    billStateOf(beNo, beDate),
  ]);
  const state = stateRow?.state || null;
  if (!receipt && !state) return null;
  const filePath = text(receipt?.filePath);
  return {
    state: state || 'billed',
    receiptId: receipt?.Id ?? null,
    billNo: text(receipt?.BillNo) || text(receipt?.Narration),
    amount: text(receipt?.Amount),
    kind: receipt?.Charges === 'BULK RECEIPT' ? 'bulk' : 'single',
    billedBy: text(receipt?.billPerson),
    billedAt: text(receipt?.billUploadDate),
    hasFile: Boolean(physicalPathOf(filePath) || (filePath && filePath !== '#')),
    approvedBy: state === 'approved' ? text(receipt?.approveBy) : null,
    approvedAt: state === 'approved' ? text(receipt?.sendToDispatchDt) : null,
    instruction: text(stateRow?.instruction),
  };
}

async function requireWaitingBill(beNo, beDate) {
  const row = await billStateOf(beNo, beDate);
  if (row?.state !== 'pending') {
    const now = { approved: 'already approved', revised: 'sent back to billing', billed: 'not sent for approval yet' };
    throw new ConflictError(`This bill is ${now[row?.state] || 'not made yet'}`);
  }
}

/**
 * Old ApproveBill: Email_Configuration.isApprove = 1; billed, valid lines isApprove = 1, updated, sendToDispatchDt.
 * The old SP also wrote the bill approver into approveBy of every billed line, wiping the expense approver; here a
 * line the director already acted on (isValidDesc set) keeps its expense approver, the others (and the bill receipt
 * line, which the bill card reads) get the bill approver.
 */
export async function approveBill(recordTypeKey, id, userName) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  return approveJobBill(beNo, beDate, userName);
}

async function approveJobBill(beNo, beDate, userName) {
  await requireWaitingBill(beNo, beDate);
  const [{ lines }] = await execObjects(sql`
    SELECT COUNT(*) AS lines FROM ExpenseDetails
    WHERE BE_or_SE_No = ${beNo} AND BE_or_SE_Date = ${beDate} AND isBilled = 1 AND isValid = 1`);
  const ok = await inTransaction(
    sql`UPDATE ExpenseDetails SET isApprove = 1, updated = ${IST_NOW_TEXT}, sendToDispatchDt = ${IST_NOW},
        approveBy = CASE WHEN isValidDesc IS NOT NULL AND Charges NOT IN ${RECEIPT_CHARGES} THEN approveBy
          ELSE ${userName} END
      WHERE BE_or_SE_No = ${beNo} AND BE_or_SE_Date = ${beDate} AND isBilled = 1 AND isValid = 1;`,
    lines,
    sql`UPDATE Email_Configuration SET isApprove = 1, Updated = ${IST_NOW}
      WHERE BE_Or_SE_No = ${beNo} AND BE_Or_SE_Date = ${beDate};`,
  );
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  return { approvedLines: lines };
}

/**
 * Old ReviseBill: Email_Configuration.isApprove = 0 + instruction; every line of the job isBilled = 0 (back to
 * Unbilled Docket). Added: updated on the lines and Updated on the shipment, as a trail.
 */
export async function reviseBill(recordTypeKey, id, instruction, userName) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  await requireWaitingBill(beNo, beDate);
  const [{ lines }] = await execObjects(sql`
    SELECT COUNT(*) AS lines FROM ExpenseDetails WHERE BE_or_SE_No = ${beNo} AND BE_or_SE_Date = ${beDate}`);
  const remark = `${instruction} (by ${userName})`;
  const ok = await inTransaction(
    sql`UPDATE ExpenseDetails SET isBilled = 0, updated = ${IST_NOW_TEXT}
      WHERE BE_or_SE_No = ${beNo} AND BE_or_SE_Date = ${beDate};`,
    lines,
    sql`UPDATE Email_Configuration SET isApprove = 0, instruction = ${remark}, Updated = ${IST_NOW}
      WHERE BE_Or_SE_No = ${beNo} AND BE_Or_SE_Date = ${beDate};`,
  );
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  return { revisedLines: lines };
}

/**
 * Old Bill Approve panel (bulkApprove_ByDirector looped ApproveBill): each job approved on its own, so one job that
 * fails does not stop the others.
 */
export async function bulkApproveBills(items, userName) {
  const approved = [];
  const failed = [];
  const unique = [...new Map(items.map((item) => [`${item.recordType}|${item.id}`, item])).values()];
  for (const { recordType, id } of unique) {
    let beNo = null;
    try {
      const keys = await shipmentKeys(recordType, id);
      beNo = keys.beNo;
      await approveJobBill(keys.beNo, keys.beDate, userName);
      approved.push({ recordType, id, beNo });
    } catch (error) {
      failed.push({
        recordType,
        id,
        beNo,
        message: error instanceof ApiError ? error.message : 'Could not be approved',
      });
    }
  }
  return { approved, failed };
}
