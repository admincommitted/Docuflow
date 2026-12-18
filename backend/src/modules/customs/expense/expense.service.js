import fs from 'node:fs';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { emailConfiguration } from '../../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import { PAGES } from '../../auth/permissions.js';
import { billSummaryOf } from '../../approvals/approvals.actions.js';
import { BILL_FLAGS, BILL_STATE, beKey } from '../../approvals/approvals.sql.js';
import { RECORD_TYPES } from '../operation/operation.constants.js';
import {
  isReceiptFile,
  oldStyleName,
  physicalPathOf,
  removeStoredFiles,
  saveUpload,
} from '../operation/operation.files.js';
import * as consoleExpense from './expense.console.js';

// Expense Filling (old /ExpenseFile/ExpenseForm) on the old stored procedures. The approval e-mails are not sent.

const execObjects = (query) => db.execute(query, 'objects');

// India time as the old app wrote it: 'yyyy-mm-dd hh:mm:ss'
const istNow = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

const text = (value) => {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
};
const flag = (value) => value === true || value === 1 || value === '1';

export async function shipmentKeys(recordTypeKey, id) {
  const [row] = await db
    .select({ beNo: emailConfiguration.beOrSENo, beDate: emailConfiguration.beOrSEDate })
    .from(emailConfiguration)
    .where(
      and(
        eq(emailConfiguration.emailConfigurationId, id),
        eq(emailConfiguration.recordType, RECORD_TYPES[recordTypeKey].recordType),
      ),
    );
  if (!row) throw new NotFoundError('Shipment not found');
  return row;
}

// where a line is now. Order matters: a billed line is billed whatever else it says; a line waits for the director
// only while it is sent (status 0), not approved (isValid 0), not paid and not billed (the approvals queue).
// status 3 = deleted in this app (the old app never wrote it; its queues and the totals only read 0 / 1 / 2)
const DELETED = '3';

function stageOf(row) {
  if (String(row.status) === DELETED) return 'deleted';
  if (String(row.status) === '2') return 'rejected';
  if (String(row.status) === '1') return 'saved';
  if (flag(row.isBilled)) return 'billed';
  if (flag(row.isPayed)) return 'billPending';
  if (row.isValid === false) return 'withDirector';
  return 'inAccount';
}

// why a line can no longer be edited / deleted here (null: it can, while the filling is open and no bill is sent)
function lockOf(row) {
  if (String(row.status) === DELETED) return 'Already deleted';
  if (flag(row.isBilled)) return 'Billed: it cannot be changed';
  if (flag(row.isPayed)) return 'Paid by accounts: it cannot be changed';
  return null;
}

const toExpense = (row) => ({
  id: row.Id,
  charge: text(row.Charges),
  chargeId: row.charge_id ?? null,
  amount: text(row.Amount),
  paymode: text(row.Paymode),
  narration: text(row.Narration),
  date: text(row.fileDate),
  docketNo: text(row.Docket_No),
  partyName: text(row.partyName),
  type: text(row.Type),
  hasFile: Boolean(physicalPathOf(row.filePath) || (text(row.filePath) && row.filePath !== '#')),
  hasAccountFile: Boolean(text(row.accountReceipt) && row.accountReceipt !== '#'),
  transactionNo: text(row.transID),
  receiptNo: text(row.receiptNo),
  billNo: text(row.BillNo),
  approvedBy: text(row.approveBy),
  accountPerson: text(row.accountPerson),
  expenseBy: text(row.expenseByName),
  fileName: text(row.fileName),
  operationPerson: text(row.operationPerson),
  needsDirector: row.isValid === false,
  isApproved: flag(row.isApprove),
  // isValidDesc is set only when a director approved / rejected the line: the approval note or the reject reason
  directorActed: row.isValidDesc != null,
  directorRemark: text(row.isValidDesc),
  updated: text(row.updated),
  stage: stageOf(row),
  // who deleted it and when (a deleted line keeps its receipt, shown in red at the end of the list)
  deletedBy: String(row.status) === DELETED ? text(row.updatedBy) : null,
  deletedAt: String(row.status) === DELETED ? text(row.updated) : null,
  lock: lockOf(row),
  // what accounts may pay (approvals.sql LINE_TO_PAY)
  payable: stageOf(row) === 'inAccount' && row.isValid === true,
});

/** user: the signed-in user (req.user); decides the approve buttons and whether the operation buttons show. */
export async function expenseFileOf(recordTypeKey, id, user) {
  if (recordTypeKey === 'console') return consoleExpense.consoleFileOf(id, user);
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const pages = user?.pages || [];
  const [[shipment], expenses, charges, bill] = await Promise.all([
    execObjects(sql`EXEC get_Email_Dtls @BE_Or_SE_No = ${beNo}, @BE_Or_SE_Date = ${beDate}`),
    execObjects(sql`EXEC getAllExpenses @BE_Or_SE_No = ${beNo}, @BE_Or_SE_Date = ${beDate}`),
    execObjects(sql`EXEC getChargesFromQuotationInExpense @BE_Or_SE_No = ${beNo}, @BE_Or_SE_Date = ${beDate}`),
    billSummaryOf(beNo, beDate),
  ]);
  if (!shipment) throw new NotFoundError('Shipment details not found');

  return {
    canEdit: pages.includes(recordTypeKey === 'import' ? PAGES.importOperation : PAGES.exportOperation),
    canApproveExpense: pages.includes(PAGES.approvalExpense),
    canApproveBill: pages.includes(PAGES.approvalBill),
    canPay: pages.includes(PAGES.accountPay),
    canBill: pages.includes(PAGES.billing),
    bill,
    shipment: {
      id,
      recordType: text(shipment.Record_Type),
      beNo,
      beDate,
      beType: text(shipment.BE_Or_SE_Type),
      jobId: text(shipment.Job_Id),
      portCode: text(shipment.Port_Code),
      partyName: text(shipment.ImporterExporter_Name),
      mawbNo: text(shipment.MAWB_NO),
      hawbNo: text(shipment.HAWB_No),
      docketNo: text(shipment.Docket_No),
      clientId: shipment.clientId ?? null,
      clientName: text(shipment.clientName),
      subClientId: shipment.subClientId ?? null,
      // the names too, so a form that sends the job's own values back (the phone) keeps them as they are
      subClientName: text(shipment.subClientName),
      cargoTypeId: shipment.cargoTypeId ?? null,
      chargableWT: text(shipment.chargableWT),
      containerType: text(shipment.containerType),
      containerSize: text(shipment.containerSize),
      nosOfContainer: text(shipment.nosOfContainer),
      containerNo: text(shipment.containerNo),
      clearanceType: text(shipment.clearanceType),
      fileById: shipment.fileById ?? null,
      fileByName: text(shipment.fileByName),
      assessableValue: text(shipment.TOT_ASS_Val),
      dutyValue: text(shipment.Total_Duty),
      additionalInfo: String(shipment.additionalInfo || '')
        .split('^')
        .map((part) => part.trim())
        .filter(Boolean),
      documents: ['customCopyPath', 'emailFirstCopy_Pdf', 'Email_Configuration_Pdf_Url', 'gatepass_url'].filter(
        (column) => text(shipment[column]),
      ),
      isClosed: flag(shipment.isClose),
      isExpenseFilled: flag(shipment.isExpenseFilled),
    },
    expenses: expenses.map(toExpense),
    charges: charges
      .filter((charge) => charge.status !== false)
      .map((charge) => ({
        id: charge.Charge_id,
        name: charge.Charge_name,
        label: [charge.Charge_name, charge.subChargeName, charge.subChargeNameHead]
          .filter((part) => text(part))
          .join(' -> '),
        directToBill: flag(charge.will_Direct_Snd_Frm_Exp_To_Bill),
        needsDirector: flag(charge.approveByDirector),
      })),
  };
}

const CLOSED_MESSAGE = 'The expense filling is closed. Open it again first.';
const BILL_SENT_MESSAGE = {
  pending: 'The bill of this job waits for approval. Its expenses cannot be changed now.',
  approved: 'The bill of this job is approved. Its expenses cannot be changed now.',
};

// lines change only while the filling is open and no bill waits for approval or is approved (the old SPs never check)
async function requireOpenFilling(beNo, beDate) {
  const [row] = await execObjects(sql`
    SELECT e.isClose, ${BILL_STATE} AS state
    FROM (SELECT ${BILL_FLAGS} FROM ExpenseDetails ex
      WHERE ex.BE_or_SE_No = ${beKey(beNo)} AND ex.BE_or_SE_Date = ${beKey(beDate)}) j
    OUTER APPLY (
      SELECT TOP 1 e1.isClose, e1.isApprove, e1.instruction FROM Email_Configuration e1
      WHERE e1.BE_Or_SE_No = ${beKey(beNo)} AND e1.BE_Or_SE_Date = ${beKey(beDate)}
      ORDER BY e1.Email_Configuration_Id DESC) e`);
  if (flag(row?.isClose)) throw new ConflictError(CLOSED_MESSAGE);
  if (BILL_SENT_MESSAGE[row?.state]) throw new ConflictError(BILL_SENT_MESSAGE[row.state]);
}

const ONLY_RECEIPT_FILES = 'Only PDF or image files.';

/** Old saveToServer: receipt to ExpenseDocs, UpdateEmailContainerDetails, then SaveAllDoc. */
export async function addExpense(recordTypeKey, id, line, file, userName) {
  if (file && !isReceiptFile(file.buffer)) throw new BadRequestError(ONLY_RECEIPT_FILES);
  if (recordTypeKey === 'console') return consoleExpense.addConsoleExpense(id, line, () => fileOf(file), userName);
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  await requireOpenFilling(beNo, beDate);
  const [charge] = await execObjects(sql`
    SELECT Charge_id, Charge_name, approveByDirector, will_Direct_Snd_Frm_Exp_To_Bill
    FROM Charges WHERE Charge_id = ${line.chargeId}`);
  if (!charge) throw new BadRequestError('Unknown charge');
  const receipt = await fileOf(file);

  const now = istNow();
  let row = { status: '1', isValid: line.directorApproval ? false : true, isPayed: false, isBilled: false };
  let audit = {
    updated: null,
    sendToBillDt: null,
    sendToAccountDt: null,
    accountPerson: null,
    accountReceipt: null,
    updatedBy: null,
  };
  if (flag(charge.will_Direct_Snd_Frm_Exp_To_Bill)) {
    row = { status: '0', isValid: true, isPayed: true, isBilled: false };
    audit = {
      ...audit,
      updated: now,
      sendToBillDt: now,
      sendToAccountDt: now,
      accountPerson: userName,
      accountReceipt: receipt.storedPath,
    };
  } else if (flag(charge.approveByDirector)) {
    row = { status: '0', isValid: false, isPayed: false, isBilled: false };
    audit = { ...audit, updated: now, sendToAccountDt: now, updatedBy: userName };
  }

  let saved = false;
  try {
    await execObjects(sql`EXEC UpdateEmailContainerDetails
      @BE_Or_SE_No = ${beNo}, @BE_Or_SE_Date = ${beDate}, @chargableWT = ${line.chargableWT},
      @containerType = ${line.containerType}, @containerSize = ${line.containerSize},
      @nosOfContainer = ${line.nosOfContainer}, @containerNo = ${line.containerNo},
      @clearanceType = ${line.clearanceType}, @Docket_No = ${line.docketNo}, @cargoTypeId = ${line.cargoTypeId},
      @clientId = ${line.clientId}, @clientName = ${line.clientName}, @subClientId = ${line.subClientId},
      @subClientName = ${line.subClientName}, @fileById = ${line.fileById}, @fileByName = ${line.fileByName}`);

    // SaveAllDoc catches its own errors and answers Result 0
    const [result] = await execObjects(sql`EXEC SaveAllDoc
      @charge_id = ${charge.Charge_id}, @expenseById = ${line.expenseById ?? 0}, @partyName = ${line.clientName},
      @Docket_No = ${line.docketNo}, @BE_or_SE_No = ${beNo}, @BE_or_SE_Date = ${beDate},
      @Charges = ${charge.Charge_name}, @Narration = ${line.narration}, @Amount = ${line.amount},
      @Type = ${'Expense'}, @Paymode = ${line.paymode}, @fileDate = ${line.date},
      @fileName = ${receipt.name}, @filePath = ${receipt.storedPath}, @operationPerson = ${userName},
      @idDocUploaded = ${true}, @isBilled = ${row.isBilled}, @isValid = ${row.isValid}, @status = ${row.status},
      @Created = ${now}, @saveExpenseDt = ${now}, @isPayed = ${row.isPayed}, @sendToBillDt = ${audit.sendToBillDt},
      @accountPerson = ${audit.accountPerson}, @accountReceipt = ${audit.accountReceipt}, @updated = ${audit.updated},
      @sendToAccountDt = ${audit.sendToAccountDt}, @updatedBy = ${audit.updatedBy}`);
    saved = result?.Result !== 0;
  } finally {
    if (!saved) await removeStoredFiles([receipt.storedPath]).catch(() => {});
  }
  if (!saved) throw new ConflictError('The expense was not saved. Please try again.');

  return { stage: stageOf(row) };
}

async function fileOf(file) {
  if (!file) return { name: '', storedPath: '#' };
  if (!isReceiptFile(file.buffer)) throw new BadRequestError(ONLY_RECEIPT_FILES);
  // the old name: <stamp>_<name> with special characters made "_"
  const stamp = new Date(Date.now() + 330 * 60 * 1000).toISOString().replace(/\D/g, '').slice(0, 17);
  return saveUpload('ExpenseDocs', file, `${stamp}_${oldStyleName(file.originalname)}`);
}

// one line of this shipment with what decides whether it may change
async function lineOf(beNo, beDate, expenseId) {
  const [row] = await execObjects(sql`
    SELECT Id, status, isValid, isValidDesc, isPayed, isBilled, filePath, fileName, charge_id, Amount
    FROM ExpenseDetails
    WHERE Id = ${expenseId} AND BE_or_SE_No = ${beKey(beNo)} AND BE_or_SE_Date = ${beKey(beDate)}`);
  if (!row) throw new NotFoundError('Expense line not found');
  const lock = lockOf(row);
  if (lock) throw new ConflictError(`${lock}.`);
  return row;
}

// the update runs only if the line is still as it was read (no one paid / billed / deleted it meanwhile)
const UNCHANGED = (row) => sql`Id = ${row.Id} AND status = ${String(row.status)}
  AND (isPayed = 0 OR isPayed IS NULL) AND (isBilled = 0 OR isBilled IS NULL)`;
const CHANGED_MEANWHILE = 'This line was changed by someone else just now. Please refresh and try again.';

/**
 * A wrong amount / receipt / date / narration. The charge changes only on a line not sent yet. A line the director
 * approved goes back to the director when its amount changes; a rejected line goes back to the director on any change.
 */
export async function editExpense(recordTypeKey, id, expenseId, change, file, userName) {
  if (recordTypeKey === 'console') throw new BadRequestError('A console line cannot be edited. Delete it and add it again.');
  if (file && !isReceiptFile(file.buffer)) throw new BadRequestError(ONLY_RECEIPT_FILES);
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  await requireOpenFilling(beNo, beDate);
  const row = await lineOf(beNo, beDate, expenseId);
  const status = String(row.status);

  let charge = null;
  if (change.chargeId && Number(change.chargeId) !== Number(row.charge_id)) {
    if (status !== '1') throw new BadRequestError('The charge of a sent line cannot change. Delete it and add a new line.');
    [charge] = await execObjects(sql`
      SELECT Charge_id, Charge_name, approveByDirector, will_Direct_Snd_Frm_Exp_To_Bill
      FROM Charges WHERE Charge_id = ${change.chargeId}`);
    if (!charge) throw new BadRequestError('Unknown charge');
    if (flag(charge.approveByDirector) || flag(charge.will_Direct_Snd_Frm_Exp_To_Bill)) {
      throw new BadRequestError('This charge needs its own line. Delete this line and add it again with the new charge.');
    }
  }

  const hadFile = Boolean(text(row.filePath) && row.filePath !== '#');
  if (change.paymode === 'Receipted' && !file && !hadFile) throw new BadRequestError('Attach the receipt file.');
  const receipt = change.paymode === 'Receipted' && file ? await fileOf(file) : null;
  const dropFile = change.paymode === 'Non-Receipted' && hadFile;

  const amountChanged = Number(change.amount) !== Number(row.Amount);
  const directorActed = row.isValidDesc != null && status === '0' && row.isValid === true;
  const backToDirector = status === '2' || (directorActed && amountChanged);

  let saved = false;
  try {
    const [result] = await execObjects(sql`
      UPDATE ExpenseDetails SET Amount = ${change.amount}, Paymode = ${change.paymode}, fileDate = ${change.date},
        Narration = ${change.narration},
        ${charge ? sql`charge_id = ${charge.Charge_id}, Charges = ${charge.Charge_name},` : sql``}
        ${receipt ? sql`filePath = ${receipt.storedPath}, fileName = ${receipt.name},` : sql``}
        ${dropFile ? sql`filePath = '#', fileName = '',` : sql``}
        ${backToDirector ? sql`status = '0', isValid = 0, isValidDesc = NULL, approveBy = NULL,` : sql``}
        updated = ${istNow()}, updatedBy = ${userName}
      WHERE ${UNCHANGED(row)};
      SELECT @@ROWCOUNT AS changed;`);
    saved = result?.changed === 1;
  } finally {
    if (!saved && receipt) await removeStoredFiles([receipt.storedPath]).catch(() => {});
  }
  if (!saved) throw new ConflictError(CHANGED_MEANWHILE);
  // the replaced receipt is no longer needed
  if ((receipt || dropFile) && hadFile) await removeStoredFiles([row.filePath]).catch(() => {});
  return { backToDirector };
}

/** Marks the line deleted (status 3): it leaves the queues and totals but stays on the page in red, with its receipt. */
export async function deleteExpense(recordTypeKey, id, expenseId, userName) {
  if (recordTypeKey === 'console') return consoleExpense.deleteConsoleExpense(id, expenseId);
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  await requireOpenFilling(beNo, beDate);
  const row = await lineOf(beNo, beDate, expenseId);
  const [result] = await execObjects(sql`
    UPDATE ExpenseDetails SET status = ${DELETED}, updated = ${istNow()}, updatedBy = ${userName}
    WHERE ${UNCHANGED(row)};
    SELECT @@ROWCOUNT AS changed;`);
  if (result?.changed !== 1) throw new ConflictError(CHANGED_MEANWHILE);
}

export async function sendForApproval(recordTypeKey, id, docketNo, userName) {
  if (recordTypeKey === 'console') throw new BadRequestError('Console expenses are not sent for approval.');
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  if (!docketNo) throw new BadRequestError('Fill the docket no first');
  await requireOpenFilling(beNo, beDate);
  const now = istNow();
  await execObjects(sql`EXEC sentTO_Approval_and_Account
    @BE_or_SE_No = ${beNo}, @BE_or_SE_Date = ${beDate}, @Docket_No = ${docketNo}, @operationPerson = ${userName},
    @updated = ${now}, @sendToAccountDt = ${now}, @updatedBy = ${userName}, @status = ${'0'}`);
}

export async function setClosed(recordTypeKey, id, closed, userName) {
  if (recordTypeKey === 'console') return consoleExpense.setConsoleClosed(id, closed, userName);
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  if (closed) await execObjects(sql`EXEC CloseShipment @BE_Or_SE_No = ${beNo}, @BE_Or_SE_Date = ${beDate}`);
  else await execObjects(sql`EXEC fileOpenForExpense @BE_Or_SE_No = ${beNo}, @BE_Or_SE_Date = ${beDate}`);
}

/** which: 'receipt' (the operation's receipt) or 'account' (the file accounts attached) */
export async function expenseReceiptOf(recordTypeKey, id, expenseId, which) {
  if (recordTypeKey === 'console') return consoleExpense.consoleReceiptOf(id, expenseId, which);
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const [row] = await execObjects(sql`
    SELECT filePath, accountReceipt FROM ExpenseDetails
    WHERE Id = ${expenseId} AND BE_or_SE_No = ${beNo} AND BE_or_SE_Date = ${beDate}`);
  const fullPath = physicalPathOf(which === 'account' ? row?.accountReceipt : row?.filePath);
  if (!fullPath || !fs.existsSync(fullPath)) {
    throw new NotFoundError('Receipt file not found.');
  }
  return fullPath;
}
