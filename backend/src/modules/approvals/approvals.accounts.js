import multer from 'multer';
import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { BadRequestError, ConflictError } from '../../core/http/index.js';
import { shipmentKeys } from '../customs/expense/expense.service.js';
import { isReceiptFile, oldStyleName, removeStoredFiles, saveUpload } from '../customs/operation/operation.files.js';
import { inTransaction } from './approvals.actions.js';
import {
  AMOUNT,
  BE_DATE,
  BILL_FLAGS,
  BILL_STATE,
  IST_NOW,
  IST_NOW_TEXT,
  LINE_ACCOUNT_PAID,
  LINE_TO_PAY,
  beKey,
  likeText,
} from './approvals.sql.js';

// Accounts (old Account > Expense Shipment + Expense History): the jobs whose expense lines wait for accounts, and the
// payment of lines (old send_Account_To_Bill), written by line Id in one transaction. No e-mail (old SFATB).

const execObjects = (query) => db.execute(query, 'objects');
const idList = (ids) =>
  sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
const money = (value) => Number(value || 0);
const text = (value) => {
  if (value instanceof Date) return value.toISOString().slice(0, 16).replace('T', ' ');
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
};
const andAll = (parts) => (parts.length ? sql.join(parts, sql` AND `) : sql`1 = 1`);

const RECORD_TYPE_KEY = { Import: 'import', Export: 'export' };

const STATUS_HAVING = {
  toPay: sql`SUM(CASE WHEN ${LINE_TO_PAY} THEN 1 ELSE 0 END) > 0`,
  paid: sql`SUM(CASE WHEN ${LINE_ACCOUNT_PAID} THEN 1 ELSE 0 END) > 0`,
  all: sql`COUNT(*) > 0`,
};

// newest first: when the job reached accounts (to pay) or was last paid (paid); fixed text, picked by the checked status
const STATUS_SORT = {
  toPay: 'sentAtSort DESC, lastId DESC',
  paid: 'lastPaidSort DESC, lastId DESC',
  all: 'COALESCE(sentAtSort, lastPaidSort) DESC, lastId DESC',
};

function shipmentFilters({ recordType, search }) {
  const parts = [];
  if (recordType) parts.push(sql`e.Record_Type = CAST(${recordType} AS varchar(20))`);
  if (search) {
    const pattern = likeText(search);
    parts.push(sql`(j.beNo LIKE ${pattern} OR e.Job_Id LIKE ${pattern} OR e.Docket_No LIKE ${pattern}
      OR e.ImporterExporter_Name LIKE ${pattern} OR e.clientName LIKE ${pattern})`);
  }
  return parts;
}

// newest Email_Configuration row of the job in alias j / p (BE / SB no + date are not unique there)
const newestShipment = (alias) => sql`
  SELECT TOP 1 e1.Email_Configuration_Id, e1.Record_Type, e1.Job_Id, e1.ImporterExporter_Name, e1.clientName,
    e1.Docket_No, e1.isApprove, e1.instruction
  FROM Email_Configuration e1
  WHERE e1.BE_Or_SE_No = ${alias}.beNo AND e1.BE_Or_SE_Date = ${alias}.beDate
  ORDER BY e1.Email_Configuration_Id DESC`;

const STATUS_LINE = {
  toPay: LINE_TO_PAY,
  paid: LINE_ACCOUNT_PAID,
  all: sql`(${LINE_TO_PAY} OR ${LINE_ACCOUNT_PAID})`,
};
// "Date by": the BE / SB date (text, on every line), sent to accounts (old Expense Shipment) or paid (old Expense
// History: sendToBillDt). Both datetimes and Charges are in IX_df_ExpenseDetails_status, so the job keys come from it.
const LINE_DATE = { sent: sql`ex.sendToAccountDt`, paid: sql`ex.sendToBillDt` };

/** the lines that pick a job: status + charge + sent / paid date */
function keyLineWhere({ status, charge, dateBy, from, to }) {
  const column = LINE_DATE[dateBy];
  return andAll([
    STATUS_LINE[status],
    ...(charge ? [sql`ex.Charges = CAST(${charge} AS varchar(100))`] : []),
    ...(column && from ? [sql`${column} >= CAST(${from} AS date)`] : []),
    ...(column && to ? [sql`${column} < DATEADD(day, 1, CAST(${to} AS date))`] : []),
  ]);
}

/**
 * One row per job (BE / SB no + date) with lines to pay and / or lines paid by accounts. status: toPay | paid | all;
 * charge: only jobs with such a line of that charge; dateBy (be | sent | paid): what from / to filter.
 */
export async function listAccountJobs(filters) {
  const { status, page, pageSize, from, to, charge, dateBy = 'be' } = filters;
  const byBeDate = !LINE_DATE[dateBy];
  const lineWhere = andAll([
    sql`(${LINE_TO_PAY} OR ${LINE_ACCOUNT_PAID})`,
    ...(byBeDate && from ? [sql`${BE_DATE(sql`ex.BE_or_SE_Date`)} >= ${from}`] : []),
    ...(byBeDate && to ? [sql`${BE_DATE(sql`ex.BE_or_SE_Date`)} <= ${to}`] : []),
  ]);
  // "to pay", a charge or a sent / paid date: only the jobs with such a line (~600 to pay), then their lines job by
  // job (LOOP join on IX_ExpenseDetails_BE_Date), instead of grouping every paid line (~114k): 1.2 s -> 0.13 s
  const byKeys = status === 'toPay' || Boolean(charge) || !byBeDate;
  // the shipment (newest Email_Configuration row) is read for every job only when a filter needs it, else per page row
  const shipmentWhere = shipmentFilters(filters);
  const rows = await execObjects(sql`
    WITH k AS (
      SELECT DISTINCT ex.BE_or_SE_No, ex.BE_or_SE_Date FROM ExpenseDetails ex
      WHERE ${byKeys ? keyLineWhere({ status, charge, dateBy, from, to }) : sql`1 = 0`}
    ), j AS (
      SELECT ex.BE_or_SE_No AS beNo, ex.BE_or_SE_Date AS beDate, MAX(ex.Docket_No) AS lineDocketNo, MAX(ex.Id) AS lastId,
        SUM(CASE WHEN ${LINE_TO_PAY} THEN 1 ELSE 0 END) AS toPayCount,
        SUM(CASE WHEN ${LINE_TO_PAY} THEN ${AMOUNT} ELSE 0 END) AS toPayAmount,
        SUM(CASE WHEN ${LINE_ACCOUNT_PAID} THEN 1 ELSE 0 END) AS paidCount,
        SUM(CASE WHEN ${LINE_ACCOUNT_PAID} THEN ${AMOUNT} ELSE 0 END) AS paidAmount,
        MAX(CASE WHEN ${LINE_TO_PAY} THEN ex.sendToAccountDt END) AS sentAtSort,
        MAX(CASE WHEN ${LINE_TO_PAY} THEN ex.Id END) AS lastToPayId,
        MAX(CASE WHEN ${LINE_ACCOUNT_PAID} THEN ex.sendToBillDt END) AS lastPaidSort
      FROM ${byKeys ? sql`k INNER LOOP JOIN ExpenseDetails ex ON ex.BE_or_SE_No = k.BE_or_SE_No AND ex.BE_or_SE_Date = k.BE_or_SE_Date` : sql`ExpenseDetails ex`}
      WHERE ${lineWhere}
      GROUP BY ex.BE_or_SE_No, ex.BE_or_SE_Date
      HAVING ${STATUS_HAVING[status]}
    ), p AS (
      SELECT j.*, COUNT(*) OVER () AS total
      FROM j
      ${shipmentWhere.length ? sql`OUTER APPLY (${newestShipment(sql`j`)}) e WHERE ${andAll(shipmentWhere)}` : sql``}
    ), pageRows AS (
      SELECT p.* FROM p
      ORDER BY ${sql.raw(STATUS_SORT[status])}
      OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY
    )
    SELECT p.*, e.Email_Configuration_Id AS shipmentId, e.Record_Type AS recordType, e.Job_Id AS jobId,
      e.ImporterExporter_Name AS party, e.clientName AS agent, COALESCE(e.Docket_No, p.lineDocketNo) AS docketNo,
      ${BILL_STATE} AS billState, l.operationPerson AS filedBy, lp.accountPerson AS lastPaidBy,
      CONVERT(varchar(16), p.sentAtSort, 120) AS sentAt, CONVERT(varchar(16), p.lastPaidSort, 120) AS lastPaidAt
    FROM pageRows p
    OUTER APPLY (${newestShipment(sql`p`)}) e
    OUTER APPLY (
      SELECT ${BILL_FLAGS} FROM ExpenseDetails ex WHERE ex.BE_or_SE_No = p.beNo AND ex.BE_or_SE_Date = p.beDate
    ) j
    OUTER APPLY (SELECT operationPerson FROM ExpenseDetails WHERE Id = COALESCE(p.lastToPayId, p.lastId)) l
    OUTER APPLY (
      SELECT TOP 1 ex.accountPerson FROM ExpenseDetails ex
      WHERE ex.BE_or_SE_No = p.beNo AND ex.BE_or_SE_Date = p.beDate AND ${LINE_ACCOUNT_PAID}
      ORDER BY ex.sendToBillDt DESC, ex.Id DESC
    ) lp
    ORDER BY ${sql.raw(STATUS_SORT[status])}`);

  return {
    rows: rows.map((row) => ({
      key: `${row.beNo}|${row.beDate}`,
      shipmentId: row.shipmentId ?? null,
      recordType: RECORD_TYPE_KEY[row.recordType] || null,
      beNo: row.beNo,
      beDate: row.beDate,
      jobId: text(row.jobId),
      party: text(row.party),
      agent: text(row.agent),
      docketNo: text(row.docketNo),
      toPayCount: row.toPayCount,
      toPayAmount: money(row.toPayAmount),
      paidCount: row.paidCount,
      paidAmount: money(row.paidAmount),
      sentAt: text(row.sentAt),
      filedBy: text(row.filedBy),
      lastPaidBy: text(row.lastPaidBy),
      lastPaidAt: text(row.lastPaidAt),
      billState: row.billState || 'none',
    })),
    total: rows[0]?.total ?? 0,
    page,
    pageSize,
  };
}

/** Charge names of the Charges master (the Accounts tab's Charge filter). */
export async function chargeOptions() {
  const rows = await execObjects(sql`
    SELECT DISTINCT LTRIM(RTRIM(Charge_name)) AS name FROM Charges
    WHERE status = 1 AND NULLIF(LTRIM(RTRIM(Charge_name)), '') IS NOT NULL
    ORDER BY name`);
  return rows.map((row) => row.name);
}

/** Jobs with at least one line waiting for accounts (the tab label). */
export async function accountsPendingCount() {
  const [row] = await execObjects(sql`
    SELECT COUNT(*) AS n FROM (
      SELECT 1 AS one FROM ExpenseDetails ex WHERE ${LINE_TO_PAY}
      GROUP BY ex.BE_or_SE_No, ex.BE_or_SE_Date) t`);
  return row.n;
}

const MAX_FILE_MB = 25;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 1, fields: 20 },
}).single('file');

const UPLOAD_ERRORS = {
  LIMIT_FILE_SIZE: `The file is larger than ${MAX_FILE_MB} MB.`,
  LIMIT_FILE_COUNT: 'Attach one file only.',
  LIMIT_UNEXPECTED_FILE: 'Attach one file only.',
};

/** multipart: the fields to req.body, the receipt to req.file; upload errors as a 400 */
export const accountFileUpload = (req, res, next) =>
  upload(req, res, (error) =>
    error ? next(new BadRequestError(UPLOAD_ERRORS[error.code] || 'The file could not be read.')) : next(),
  );

// the old name: D:\Account_Docs\<yyyyMMddHHmmssfff IST>_<name>, special characters made "_"
function accountFileName(file) {
  const stamp = new Date(Date.now() + 330 * 60 * 1000).toISOString().replace(/\D/g, '').slice(0, 17);
  return `${stamp}_${oldStyleName(file.originalname)}`;
}

const NOT_PAYABLE = {
  saved: 'is not sent on yet',
  rejected: 'was rejected by the director',
  withDirector: 'still waits for the director',
  paid: 'is already paid',
  billed: 'is already billed',
};

function notPayableReason(row) {
  if (String(row.status) === '2') return NOT_PAYABLE.rejected;
  if (String(row.status) !== '0') return NOT_PAYABLE.saved;
  if (row.isBilled) return NOT_PAYABLE.billed;
  if (row.isPayed) return NOT_PAYABLE.paid;
  if (row.isValid !== true) return NOT_PAYABLE.withDirector;
  return null;
}

const CHANGED_MEANWHILE = 'The lines changed meanwhile (someone else acted on them). Reload and try again.';

/**
 * Old send_Account_To_Bill, per picked line: isPayed 1, transID, accountReceipt (one file for all the lines),
 * accountPerson, sendToBillDt; then Email_Configuration.isExpenseVerify = 1. Here by line Id (old: charge + amount,
 * without the isValid check) and the transaction no is kept (old dropped it without a file). updated is new.
 */
export async function payLines(recordTypeKey, id, { ids, transactionNo }, file, userName) {
  if (!file) throw new BadRequestError('Attach the payment receipt (PDF, JPG or PNG).');
  if (!isReceiptFile(file.buffer)) throw new BadRequestError('The receipt must be a PDF, JPG or PNG file.');
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const lineIds = [...new Set(ids)];
  const rows = await execObjects(sql`
    SELECT Id, Charges, Amount, status, isValid, isPayed, isBilled FROM ExpenseDetails
    WHERE BE_or_SE_No = ${beKey(beNo)} AND BE_or_SE_Date = ${beKey(beDate)} AND Id IN (${idList(lineIds)})`);
  if (rows.length !== lineIds.length) {
    throw new ConflictError('A picked line is not an expense of this shipment. Reload and try again.');
  }
  for (const row of rows) {
    const reason = notPayableReason(row);
    if (reason) throw new ConflictError(`${text(row.Charges)} (₹${text(row.Amount)}) ${reason}`);
  }

  const saved = await saveUpload('Account_Docs', file, accountFileName(file));
  let ok = false;
  try {
    ok = await inTransaction(
      sql`UPDATE ex SET isPayed = 1, transID = ${transactionNo}, accountReceipt = ${saved.storedPath},
          accountPerson = ${userName}, sendToBillDt = ${IST_NOW}, updated = ${IST_NOW_TEXT}
        FROM ExpenseDetails ex
        WHERE ex.Id IN (${idList(lineIds)}) AND ex.BE_or_SE_No = ${beKey(beNo)} AND ex.BE_or_SE_Date = ${beKey(beDate)}
          AND ${LINE_TO_PAY};`,
      lineIds.length,
      sql`UPDATE Email_Configuration SET isExpenseVerify = 1, Updated = ${IST_NOW}
        WHERE BE_Or_SE_No = ${beKey(beNo)} AND BE_Or_SE_Date = ${beKey(beDate)};`,
    );
  } finally {
    if (!ok) await removeStoredFiles([saved.storedPath]).catch(() => {});
  }
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  const amount = rows.reduce((sum, row) => sum + (Number(row.Amount) || 0), 0);
  return { paid: lineIds.length, amount, transactionNo };
}
