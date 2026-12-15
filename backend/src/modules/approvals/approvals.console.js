import fs from 'node:fs';
import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { ConflictError, NotFoundError } from '../../core/http/index.js';
import { physicalPathOf } from '../customs/operation/operation.files.js';
import { inTransaction } from './approvals.actions.js';
import { BE_DATE, likeText } from './approvals.sql.js';

// Break bulk (console) bills: old consoleShipment/currentConsoleBillApproveList. Tables consoleShipment (the shipment)
// and consoleExpenseDetail (its lines, joined on shipmentNo + shipmentDate). A few shipments repeat the same no + date;
// the list shows the newest row and an action changes every row of that no + date, as the old SPs did.

const execObjects = (query) => db.execute(query, 'objects');
const text = (value) => {
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
};
const andAll = (parts) => (parts.length ? sql.join(parts, sql` AND `) : sql`1 = 1`);

// consoleExpenseDetail / consoleShipment keep their dates as 'dd-mm-yyyy hh:mm:ss' text (India time)
export const CONSOLE_NOW_TEXT = sql`(CONVERT(varchar(10), DATEADD(MINUTE, 330, GETUTCDATE()), 105) + ' '
  + CONVERT(varchar(8), DATEADD(MINUTE, 330, GETUTCDATE()), 108))`;

// old getCurrentConsoleBillApproveShipment: a closed, verified shipment with billed lines sent for approval
const LINE_SENT = sql`(ce.status = 0 AND ce.isValid = 1 AND ce.isBilled = 1 AND ce.isBillFinal = 1)`;

const CONSOLE_STATE = sql`CASE
  WHEN k.isApprove = 1 THEN 'approved'
  WHEN ISNULL(k.isApprove, 0) = 0 AND k.isExpenseverify = 1 AND k.isClose = 1 AND f.isSent = 1 THEN 'pending'
  WHEN k.isApprove = 0 AND NULLIF(LTRIM(RTRIM(k.validDesc)), '') IS NOT NULL AND ISNULL(f.isBilled, 0) = 0 THEN 'revised'
END`;

const STATUS_WHERE = {
  pending: sql`s.state = 'pending'`,
  approved: sql`s.state = 'approved'`,
  revised: sql`s.state = 'revised'`,
  all: sql`s.state IS NOT NULL`,
};

function shipmentWhere({ search, recordType, from, to, id }) {
  const parts = [];
  if (id) parts.push(sql`c.id = ${id}`);
  if (recordType) parts.push(sql`c.record_type = CAST(${recordType} AS varchar(100))`);
  if (from) parts.push(sql`${BE_DATE(sql`c.shipmentDate`)} >= ${from}`);
  if (to) parts.push(sql`${BE_DATE(sql`c.shipmentDate`)} <= ${to}`);
  if (search) {
    const pattern = likeText(search);
    parts.push(sql`(c.shipmentNo LIKE ${pattern} OR c.docketNo LIKE ${pattern} OR c.clientName LIKE ${pattern}
      OR c.subClientName LIKE ${pattern} OR c.MAWB_No LIKE ${pattern})`);
  }
  return andAll(parts);
}

/** newest consoleShipment row per no + date (k), its line flags (f) and bill state (s.state) */
const stateQuery = (filters) => sql`
  WITH k AS (
    SELECT c.*, ROW_NUMBER() OVER (PARTITION BY c.shipmentNo, c.shipmentDate ORDER BY c.id DESC) AS rn
    FROM consoleShipment c
    WHERE ${shipmentWhere(filters)}
  ), s AS (
    SELECT k.*, f.isSent, f.isBilled, f.lineBillNo, ${CONSOLE_STATE} AS state
    FROM k
    OUTER APPLY (
      SELECT MAX(CASE WHEN ${LINE_SENT} THEN 1 ELSE 0 END) AS isSent,
        MAX(CASE WHEN ce.isBilled = 1 THEN 1 ELSE 0 END) AS isBilled, MAX(NULLIF(ce.billNo, '')) AS lineBillNo
      FROM consoleExpenseDetail ce
      WHERE ce.shipmentNo = k.shipmentNo AND ce.shipmentDate = k.shipmentDate
    ) f
    WHERE k.rn = 1
  )`;

// the newest bill receipt line (SaveConsoleSingleBill adds one per bill; its amount is the bill amount)
const RECEIPT_APPLY = sql`
  OUTER APPLY (
    SELECT TOP 1 r.id, r.billNo, r.amount, COALESCE(NULLIF(r.filePath, ''), NULLIF(r.billPath, '')) AS billFile,
      r.billPerson, r.billUploadDate, r.approveBy, r.updated
    FROM consoleExpenseDetail r
    WHERE r.shipmentNo = s.shipmentNo AND r.shipmentDate = s.shipmentDate AND r.charges = 'BILL RECEIPT'
    ORDER BY r.id DESC
  ) b`;

const hasFile = (path) => Boolean(path && path !== '#');

export async function listConsoleBills(filters) {
  const { status, page, pageSize } = filters;
  const rows = await execObjects(sql`
    ${stateQuery(filters)}
    SELECT s.id, s.shipmentNo, s.shipmentDate, s.docketNo, s.clientName, s.subClientName, s.MAWB_No, s.MAWB_Date,
      s.quantity_HAWB, s.record_type, s.validDesc, s.state, s.lineBillNo, b.billNo, b.amount, b.billFile,
      b.billPerson, b.billUploadDate, b.approveBy, b.updated, COUNT(*) OVER () AS total
    FROM s
    ${RECEIPT_APPLY}
    WHERE ${STATUS_WHERE[status]}
    ORDER BY s.id DESC
    OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`);

  return {
    rows: rows.map((row) => {
      const amount = Number(row.amount);
      return {
        key: `console|${row.id}`,
        id: Number(row.id),
        shipmentNo: text(row.shipmentNo),
        shipmentDate: text(row.shipmentDate),
        docketNo: text(row.docketNo),
        client: text(row.clientName),
        subClient: text(row.subClientName),
        mawbNo: text(row.MAWB_No),
        mawbDate: text(row.MAWB_Date),
        hawbQuantity: text(row.quantity_HAWB),
        recordType: text(row.record_type),
        state: row.state,
        billNo: text(row.billNo) || text(row.lineBillNo),
        billAmount: row.amount == null || Number.isNaN(amount) ? null : amount,
        hasFile: hasFile(text(row.billFile)),
        billedBy: text(row.billPerson),
        billedAt: text(row.billUploadDate),
        approvedBy: row.state === 'approved' ? text(row.approveBy) : null,
        approvedAt: row.state === 'approved' ? text(row.updated) : null,
        instruction: row.state === 'revised' ? text(row.validDesc) : null,
      };
    }),
    total: rows[0]?.total ?? 0,
    page,
    pageSize,
  };
}

export async function pendingConsoleCount() {
  const [row] = await execObjects(sql`${stateQuery({})} SELECT COUNT(*) AS n FROM s WHERE s.state = 'pending'`);
  return row.n;
}

async function waitingShipment(id) {
  const [row] = await execObjects(sql`${stateQuery({ id })} SELECT s.shipmentNo, s.shipmentDate, s.state FROM s`);
  if (!row) throw new NotFoundError('Break bulk shipment not found');
  if (row.state !== 'pending') {
    const now = { approved: 'already approved', revised: 'sent back to billing' };
    throw new ConflictError(`This bill is ${now[row.state] || 'not sent for approval'}`);
  }
  return { shipmentNo: row.shipmentNo, shipmentDate: row.shipmentDate };
}

const CHANGED_MEANWHILE = 'The bill changed meanwhile (someone else acted on it). Reload and try again.';

/** Old ConsoleApproveSingleBill; added: approveBy + updated on the approved lines, updatedBy + updated on the shipment. */
export async function approveConsoleBill(id, userName) {
  const { shipmentNo, shipmentDate } = await waitingShipment(id);
  const [{ lines }] = await execObjects(sql`
    SELECT COUNT(*) AS lines FROM consoleExpenseDetail
    WHERE shipmentNo = ${shipmentNo} AND shipmentDate = ${shipmentDate} AND isBilled = 1 AND isValid = 1`);
  const ok = await inTransaction(
    sql`UPDATE consoleExpenseDetail SET isApprove = 1, approveBy = ${userName}, updated = ${CONSOLE_NOW_TEXT}
      WHERE shipmentNo = ${shipmentNo} AND shipmentDate = ${shipmentDate} AND isBilled = 1 AND isValid = 1;`,
    lines,
    sql`UPDATE consoleShipment SET isApprove = 1, updatedBy = ${userName}, updated = ${CONSOLE_NOW_TEXT}
      WHERE shipmentNo = ${shipmentNo} AND shipmentDate = ${shipmentDate};`,
  );
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  return { approvedLines: lines };
}

/** Old ConsoleReviseSingleBill: shipment isApprove 0 + validDesc, every line isBilled 0 + validDesc (back to billing). */
export async function reviseConsoleBill(id, instruction, userName) {
  const { shipmentNo, shipmentDate } = await waitingShipment(id);
  const [{ lines }] = await execObjects(sql`
    SELECT COUNT(*) AS lines FROM consoleExpenseDetail WHERE shipmentNo = ${shipmentNo} AND shipmentDate = ${shipmentDate}`);
  const remark = `${instruction} (by ${userName})`;
  const ok = await inTransaction(
    sql`UPDATE consoleExpenseDetail SET isBilled = 0, validDesc = ${remark}, updated = ${CONSOLE_NOW_TEXT}
      WHERE shipmentNo = ${shipmentNo} AND shipmentDate = ${shipmentDate};`,
    lines,
    sql`UPDATE consoleShipment SET isApprove = 0, validDesc = ${remark}, updatedBy = ${userName},
        updated = ${CONSOLE_NOW_TEXT}
      WHERE shipmentNo = ${shipmentNo} AND shipmentDate = ${shipmentDate};`,
  );
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  return { revisedLines: lines };
}

/** The bill PDF of the newest bill receipt line; only a file inside DOCS_ROOT is sent. */
export async function consoleBillFile(id) {
  const [row] = await execObjects(sql`
    WITH s AS (SELECT shipmentNo, shipmentDate FROM consoleShipment WHERE id = ${id})
    SELECT b.billFile FROM s ${RECEIPT_APPLY}`);
  if (!row) throw new NotFoundError('Break bulk shipment not found');
  const fullPath = physicalPathOf(row.billFile);
  if (!fullPath || !fs.existsSync(fullPath)) {
    throw new NotFoundError('Bill file not found.');
  }
  return fullPath;
}
