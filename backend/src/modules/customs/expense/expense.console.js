import fs from 'node:fs';
import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import { PAGES } from '../../auth/permissions.js';
import { CONSOLE_NOW_TEXT } from '../../approvals/approvals.console.js';
import { physicalPathOf, removeStoredFiles } from '../operation/operation.files.js';

// Expense Filling of a console (old consoleShipment/ExpFormConsole). Lines live in consoleExpenseDetail, joined to the
// console on shipmentNo + shipmentDate (text). Console Account / Billing are not built, so a line is only saved
// (status 1) and the console is released (old CloseConsoleShipment) instead of being sent for approval.

const execObjects = (query, runner = db) => runner.execute(query, 'objects');
const CONSOLE_TODAY_TEXT = sql`CONVERT(varchar(10), DATEADD(MINUTE, 330, GETUTCDATE()), 105)`;

const text = (value) => {
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
};
const flag = (value) => value === true || value === 1 || value === '1';
const hasFile = (value) => Boolean(text(value) && value !== '#');
// the old form saved the "-- Select --" placeholder of its selects
const picked = (value) => (text(value) && !/^--/.test(String(value).trim()) ? text(value) : null);

export async function consoleOf(id, runner = db) {
  const [row] = await execObjects(sql`SELECT * FROM consoleShipment WHERE id = ${id}`, runner);
  if (!row) throw new NotFoundError('Console not found.');
  return row;
}

const sameConsole = (row, alias = sql`ce`) =>
  sql`${alias}.shipmentNo = CAST(${row.shipmentNo} AS varchar(200)) AND ${alias}.shipmentDate = CAST(${row.shipmentDate} AS varchar(100))`;

// old flags (account-billing spec): saved 1; sent 0 -> accounts; paid isPayed 1; billed isBilled 1; rejected NULL
function stageOf(line) {
  if (line.status === true) return 'saved';
  if (line.status == null) return 'rejected';
  if (flag(line.isBilled)) return 'billed';
  if (flag(line.isPayed)) return 'billPending';
  return 'inAccount';
}

const toLine = (line) => ({
  id: Number(line.id),
  charge: text(line.charges),
  amount: text(line.amount),
  paymode: text(line.payMode),
  narration: null,
  date: text(line.created),
  docketNo: text(line.docketNo),
  partyName: text(line.clientName),
  type: 'Expense',
  hasFile: hasFile(line.filePath),
  hasAccountFile: hasFile(line.accountReceipt),
  transactionNo: text(line.transID),
  billNo: text(line.billNo),
  approvedBy: text(line.approveBy),
  accountPerson: text(line.accountPerson),
  operationPerson: text(line.operationPerson || line.createdBy),
  needsDirector: line.isValid === false,
  isApproved: flag(line.isApprove),
  directorActed: false,
  directorRemark: null,
  stage: stageOf(line),
  payable: false,
});

export const consoleFacts = (row) => ({
  id: Number(row.id),
  recordType: 'Console',
  beNo: text(row.shipmentNo),
  beDate: text(row.shipmentDate),
  partyName: text(row.clientName),
  subPartyName: text(row.subClientName),
  docketNo: text(row.docketNo),
  mawbNo: text(row.MAWB_No),
  mawbDate: text(row.MAWB_Date),
  hawbNo: text(row.HAWB_No),
  hawbDate: text(row.HAWB_Date),
  quantityHawb: text(row.quantity_HAWB),
  flightNo: text(row.flight_No),
  flightDate: text(row.flight_Date),
  igmNo: text(row.IGM_No),
  igmDate: text(row.IGM_Date),
  origin: text(row.origin),
  destination: text(row.destination),
  consoleType: text(row.record_type),
  chargableWT: text(row.charableWT),
  containerType: picked(row.containerType),
  containerSize: picked(row.containerSize),
  nosOfContainer: text(row.nosOfContainer),
  containerNo: text(row.containerNo),
  createdBy: text(row.createdBy),
  created: text(row.created),
  isClosed: flag(row.isClose),
  isExpenseFilled: flag(row.isExpenseFilled),
});

export async function consoleFileOf(id, user) {
  const row = await consoleOf(id);
  const [lines, charges] = await Promise.all([
    execObjects(sql`SELECT * FROM consoleExpenseDetail ce WHERE ${sameConsole(row)} ORDER BY ce.id`),
    execObjects(sql`
      SELECT Charge_id, Charge_name, subChargeName, subChargeNameHead, approveByDirector
      FROM Charges WHERE status = 1 ORDER BY Charge_name`),
  ]);
  return {
    isConsole: true,
    canEdit: (user?.pages || []).includes(PAGES.importConsole),
    canApproveExpense: false,
    canApproveBill: false,
    canPay: false,
    bill: null,
    shipment: { ...consoleFacts(row), documents: [], additionalInfo: [] },
    expenses: lines.map(toLine),
    charges: charges.map((charge) => ({
      id: charge.Charge_id,
      name: charge.Charge_name,
      label: [charge.Charge_name, charge.subChargeName, charge.subChargeNameHead]
        .filter((part) => text(part))
        .join(' -> '),
      directToBill: false,
      needsDirector: flag(charge.approveByDirector),
    })),
  };
}

const releasedError = () => new ConflictError('This console is released. Use "Open again" to change its expenses.');

/** Old saveConsoleExpenseDoc: one saved line (status 1); isValid 0 for a charge the director must approve. */
/** storeReceipt: saves the uploaded receipt (only once the line is known to be good) */
export async function addConsoleExpense(id, line, storeReceipt, userName) {
  const row = await consoleOf(id);
  if (flag(row.isClose)) throw releasedError();
  const [charge] = await execObjects(sql`
    SELECT Charge_id, Charge_name, approveByDirector FROM Charges WHERE Charge_id = ${line.chargeId} AND status = 1`);
  if (!charge) throw new BadRequestError('Unknown charge');
  const receipt = await storeReceipt();
  const [created] = await execObjects(sql`
    INSERT INTO consoleExpenseDetail (shipmentNo, shipmentDate, docketNo, charges, clientName, filePath,
      operationPerson, createdBy, created, status, isValid, amount, payMode)
    OUTPUT INSERTED.id
    VALUES (${row.shipmentNo}, ${row.shipmentDate}, ${row.docketNo}, ${charge.Charge_name}, ${row.clientName},
      ${receipt.storedPath}, ${userName}, ${userName}, ${CONSOLE_NOW_TEXT}, 1, ${!flag(charge.approveByDirector)},
      ${line.amount}, ${line.paymode})`);
  await execObjects(
    sql`UPDATE consoleShipment SET isExpenseFilled = 1 WHERE ${sameConsole(row, sql`consoleShipment`)}`,
  );
  return { id: Number(created.id), stage: 'saved' };
}

async function lineOf(row, expenseId) {
  const [line] = await execObjects(
    sql`SELECT * FROM consoleExpenseDetail ce WHERE ce.id = ${expenseId} AND ${sameConsole(row)}`,
  );
  if (!line) throw new NotFoundError('Expense line not found.');
  return line;
}

export async function deleteConsoleExpense(id, expenseId) {
  const row = await consoleOf(id);
  if (flag(row.isClose)) throw releasedError();
  const line = await lineOf(row, expenseId);
  if (line.status !== true || line.isPayed != null) throw new ConflictError('Only a saved line can be deleted.');
  await execObjects(sql`DELETE FROM consoleExpenseDetail WHERE id = ${expenseId} AND status = 1`);
  await execObjects(sql`
    UPDATE consoleShipment SET isExpenseFilled = 0
    WHERE ${sameConsole(row, sql`consoleShipment`)}
      AND NOT EXISTS (SELECT 1 FROM consoleExpenseDetail ce WHERE ${sameConsole(row)})`);
  await removeStoredFiles([line.filePath]);
}

/** Release = old CloseConsoleShipment (every row of that no + date, and their lines); Open again reverses it. */
export async function setConsoleClosed(id, closed, userName) {
  const row = await consoleOf(id);
  const lines = closed
    ? sql`UPDATE consoleExpenseDetail SET isClose = 1, closeExpenseDt = ${CONSOLE_TODAY_TEXT}`
    : sql`UPDATE consoleExpenseDetail SET isClose = NULL, closeExpenseDt = NULL`;
  await execObjects(sql`
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    UPDATE consoleShipment SET isClose = ${closed}, updatedBy = ${userName}, updated = ${CONSOLE_TODAY_TEXT}
    WHERE ${sameConsole(row, sql`consoleShipment`)};
    ${lines} WHERE ${sameConsole(row, sql`consoleExpenseDetail`)};
    COMMIT TRANSACTION;`);
}

export async function consoleReceiptOf(id, expenseId, which) {
  const line = await lineOf(await consoleOf(id), expenseId);
  const fullPath = physicalPathOf(which === 'account' ? line.accountReceipt : line.filePath);
  if (!fullPath || !fs.existsSync(fullPath)) throw new NotFoundError('File not found.');
  return fullPath;
}
