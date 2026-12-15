import { sql } from 'drizzle-orm';

// The approval states, as SQL on ExpenseDetails (alias ex) and Email_Configuration (alias e). Kept on the old flags so
// the old app (still on this database) reads the same thing.

export const AMOUNT = sql`ISNULL(TRY_CAST(ex.Amount AS decimal(18, 2)), 0)`;

// waits for the director: sent on (status 0), not approved (isValid 0), not paid, not billed. Old queue SP
// expenseApprovalListTable used isPayed = 0; a sent draft can have isPayed NULL, so NULL counts as 0 here.
export const LINE_PENDING = sql`(ex.status = '0' AND ex.isValid = 0 AND (ex.isBilled = 0 OR ex.isBilled IS NULL)
  AND (ex.isPayed = 0 OR ex.isPayed IS NULL))`;
// approved by a director: only director-actioned lines carry isValidDesc (the old Approved list was every isValid = 1 row)
export const LINE_APPROVED = sql`(ex.status = '0' AND ex.isValid = 1 AND ex.isValidDesc IS NOT NULL)`;
export const LINE_REJECTED = sql`(ex.status = '2')`;
export const DIRECTOR_LINE = sql`(${LINE_PENDING} OR ${LINE_APPROVED} OR ${LINE_REJECTED})`;

export const RECEIPT_CHARGES = sql`('BILL RECEIPT', 'BULK RECEIPT')`;

// waits for accounts (old getAccExpenseDocs / accountExpenseShipment: status 0, isValid 1, not billed, not paid)
// written without ISNULL so the index IX_df_ExpenseDetails_status (status, isValid, isPayed, isBilled) can seek
export const LINE_TO_PAY = sql`(ex.status = '0' AND ex.isValid = 1 AND (ex.isPayed = 0 OR ex.isPayed IS NULL)
  AND (ex.isBilled = 0 OR ex.isBilled IS NULL))`;
// paid by accounts: a direct-to-bill line is paid at saving with accountPerson = operationPerson and no transaction
// no, so only a line with a transaction no or paid by someone else than its filer counts (~17k of the 114k paid lines)
export const LINE_ACCOUNT_PAID = sql`(ex.status = '0' AND ex.isValid = 1 AND ex.isPayed = 1
  AND ex.Charges NOT IN ${RECEIPT_CHARGES} AND NULLIF(LTRIM(RTRIM(ex.accountPerson)), '') IS NOT NULL
  AND (NULLIF(LTRIM(RTRIM(ex.transID)), '') IS NOT NULL OR ex.accountPerson <> ISNULL(ex.operationPerson, '')))`;

// a bill line sent for the director's approval (old SendToApprove: isBillFinal = 1 on billed, valid lines)
export const BILL_SENT = sql`(ex.status = '0' AND ex.isValid = 1 AND ex.isBilled = 1 AND ex.isBillFinal = 1)`;

/**
 * The bill state of a job from its line flags (isSent / hasApproved / isBilled = 0 or 1) and Email_Configuration e:
 * approved, pending (waiting for the director), revised (sent back, not billed again yet), billed (not sent yet).
 */
export const BILL_STATE = sql`CASE
  WHEN e.isApprove = 1 AND j.hasApproved = 1 THEN 'approved'
  WHEN ISNULL(e.isApprove, 0) = 0 AND j.isSent = 1 THEN 'pending'
  WHEN e.isApprove = 0 AND NULLIF(LTRIM(RTRIM(e.instruction)), '') IS NOT NULL AND j.isBilled = 0 THEN 'revised'
  WHEN j.isBilled = 1 THEN 'billed'
END`;

export const BILL_FLAGS = sql`
  MAX(CASE WHEN ${BILL_SENT} THEN 1 ELSE 0 END) AS isSent,
  MAX(CASE WHEN ex.isApprove = 1 THEN 1 ELSE 0 END) AS hasApproved,
  MAX(CASE WHEN ex.isBilled = 1 THEN 1 ELSE 0 END) AS isBilled`;

// BE / SB no + date are varchar: a parameter sent as nvarchar cannot seek their indexes (a scan, ~0.5 s), so cast it
export const beKey = (value) => sql`CAST(${value} AS varchar(100))`;

/** the newest Email_Configuration row of a job (BE / SB no + date are not unique there) */
export const jobShipment = (beNo, beDate) => sql`
  SELECT TOP 1 e.Email_Configuration_Id, e.Record_Type, e.Job_Id, e.ImporterExporter_Name, e.clientName, e.Docket_No,
    e.isApprove, e.instruction, e.Updated
  FROM Email_Configuration e
  WHERE e.BE_Or_SE_No = ${beKey(beNo)} AND e.BE_Or_SE_Date = ${beKey(beDate)}
  ORDER BY e.Email_Configuration_Id DESC`;

/** the newest bill receipt line of a job (SaveBill adds one per bill; a revised bill keeps its old one) */
export const latestReceipt = (beNo, beDate) => sql`
  SELECT TOP 1 r.Id, r.BillNo, r.Narration, r.Amount, r.filePath, r.billPerson, r.billUploadDate, r.approveBy,
    r.sendToDispatchDt, r.Charges
  FROM ExpenseDetails r
  WHERE r.BE_or_SE_No = ${beKey(beNo)} AND r.BE_or_SE_Date = ${beKey(beDate)} AND r.Charges IN ${RECEIPT_CHARGES}
  ORDER BY r.Id DESC`;

// India time, as the other modules write it
export const IST_NOW = sql`DATEADD(MINUTE, 330, GETUTCDATE())`;
// ExpenseDetails.updated is text; ApproveBill wrote CONVERT(..., 120): 'yyyy-mm-dd hh:mi:ss'
export const IST_NOW_TEXT = sql`CONVERT(varchar(19), DATEADD(MINUTE, 330, GETUTCDATE()), 120)`;

export const likeText = (value) => sql`CAST(${`%${value.replace(/[[%_]/g, '[$&]')}%`} AS varchar(120))`;

// BE / SB date is text dd-mm-yyyy
export const BE_DATE = (column) => sql`TRY_CONVERT(date, ${column}, 105)`;
