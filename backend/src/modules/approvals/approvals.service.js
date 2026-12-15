import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { accountsPendingCount } from './approvals.accounts.js';
import { billingToDoCount } from './approvals.billing.js';
import { pendingConsoleCount } from './approvals.console.js';
import {
  AMOUNT,
  BE_DATE,
  BILL_FLAGS,
  BILL_STATE,
  DIRECTOR_LINE,
  LINE_APPROVED,
  LINE_PENDING,
  LINE_REJECTED,
  RECEIPT_CHARGES,
  likeText,
} from './approvals.sql.js';

// The Approvals page lists (one row per job = BE / SB no + date). Replaces the old Pending / Approved / Rejected
// expense pages and the Pending / Approved / Revised bill pages.

const execObjects = (query) => db.execute(query, 'objects');

const RECORD_TYPE_KEY = { Import: 'import', Export: 'export' };
const money = (value) => Number(value || 0);
const text = (value) => {
  if (value instanceof Date) return value.toISOString().slice(0, 19).replace('T', ' ');
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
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

const dateFilters = (column, { from, to }) => [
  ...(from ? [sql`${BE_DATE(column)} >= ${from}`] : []),
  ...(to ? [sql`${BE_DATE(column)} <= ${to}`] : []),
];

const andAll = (parts) => (parts.length ? sql.join(parts, sql` AND `) : sql`1 = 1`);

const shipmentOf = (row) => ({
  shipmentId: row.shipmentId ?? null,
  recordType: RECORD_TYPE_KEY[row.recordType] || null,
  beNo: row.beNo,
  beDate: row.beDate,
  jobId: text(row.jobId),
  party: text(row.party),
  agent: text(row.agent),
  docketNo: text(row.docketNo),
});

const SHIPMENT_APPLY = sql`
  OUTER APPLY (
    SELECT TOP 1 e1.Email_Configuration_Id, e1.Record_Type, e1.Job_Id, e1.ImporterExporter_Name, e1.clientName,
      e1.Docket_No, e1.isApprove, e1.instruction, e1.Updated
    FROM Email_Configuration e1
    WHERE e1.BE_Or_SE_No = j.beNo AND e1.BE_Or_SE_Date = j.beDate
    ORDER BY e1.Email_Configuration_Id DESC
  ) e`;

const SHIPMENT_COLUMNS = sql`e.Email_Configuration_Id AS shipmentId, e.Record_Type AS recordType, e.Job_Id AS jobId,
  e.ImporterExporter_Name AS party, e.clientName AS agent, COALESCE(e.Docket_No, j.lineDocketNo) AS docketNo`;

const EXPENSE_HAVING = {
  pending: sql`SUM(CASE WHEN ${LINE_PENDING} THEN 1 ELSE 0 END) > 0`,
  approved: sql`SUM(CASE WHEN ${LINE_APPROVED} THEN 1 ELSE 0 END) > 0`,
  rejected: sql`SUM(CASE WHEN ${LINE_REJECTED} THEN 1 ELSE 0 END) > 0`,
  all: sql`COUNT(*) > 0`,
};

/** Jobs with expense lines that went to the director, grouped per job. */
export async function listExpenseJobs(filters) {
  const { status, expenseById, page, pageSize } = filters;
  const lineWhere = andAll([
    DIRECTOR_LINE,
    ...(expenseById ? [sql`ex.expenseById = ${expenseById}`] : []),
    ...dateFilters(sql`ex.BE_or_SE_Date`, filters),
  ]);
  const rows = await execObjects(sql`
    WITH j AS (
      SELECT ex.BE_or_SE_No AS beNo, ex.BE_or_SE_Date AS beDate, MAX(ex.Docket_No) AS lineDocketNo,
        SUM(CASE WHEN ${LINE_PENDING} THEN 1 ELSE 0 END) AS pendingCount,
        SUM(CASE WHEN ${LINE_PENDING} THEN ${AMOUNT} ELSE 0 END) AS pendingAmount,
        SUM(CASE WHEN ${LINE_APPROVED} THEN 1 ELSE 0 END) AS approvedCount,
        SUM(CASE WHEN ${LINE_APPROVED} THEN ${AMOUNT} ELSE 0 END) AS approvedAmount,
        SUM(CASE WHEN ${LINE_REJECTED} THEN 1 ELSE 0 END) AS rejectedCount,
        SUM(CASE WHEN ${LINE_REJECTED} THEN ${AMOUNT} ELSE 0 END) AS rejectedAmount,
        CONVERT(varchar(16), MAX(ex.sendToAccountDt), 120) AS sentAt, MAX(ex.Id) AS lastId
      FROM ExpenseDetails ex
      WHERE ${lineWhere}
      GROUP BY ex.BE_or_SE_No, ex.BE_or_SE_Date
      HAVING ${EXPENSE_HAVING[status]}
    )
    SELECT j.*, ${SHIPMENT_COLUMNS}, l.operationPerson AS filedBy, l.expenseByName AS expenseBy,
      a.approveBy AS actionBy, a.updated AS actionAt, COUNT(*) OVER () AS total
    FROM j
    ${SHIPMENT_APPLY}
    OUTER APPLY (SELECT operationPerson, expenseByName FROM ExpenseDetails WHERE Id = j.lastId) l
    OUTER APPLY (
      SELECT TOP 1 ex.approveBy, ex.updated FROM ExpenseDetails ex
      WHERE ex.BE_or_SE_No = j.beNo AND ex.BE_or_SE_Date = j.beDate AND (${LINE_APPROVED} OR ${LINE_REJECTED})
      ORDER BY ex.Id DESC
    ) a
    WHERE ${andAll(shipmentFilters(filters))}
    ORDER BY j.lastId DESC
    OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`);

  return {
    rows: rows.map((row) => ({
      key: `${row.beNo}|${row.beDate}`,
      ...shipmentOf(row),
      pendingCount: row.pendingCount,
      pendingAmount: money(row.pendingAmount),
      approvedCount: row.approvedCount,
      approvedAmount: money(row.approvedAmount),
      rejectedCount: row.rejectedCount,
      rejectedAmount: money(row.rejectedAmount),
      sentAt: text(row.sentAt),
      filedBy: text(row.filedBy),
      expenseBy: text(row.expenseBy),
      actionBy: text(row.actionBy),
      actionAt: text(row.actionAt),
    })),
    total: rows[0]?.total ?? 0,
    page,
    pageSize,
  };
}

const BILL_STATUS_WHERE = {
  pending: sql`s.state = 'pending'`,
  approved: sql`s.state = 'approved'`,
  revised: sql`s.state = 'revised'`,
  all: sql`s.state IN ('pending', 'approved', 'revised')`,
};

/** Jobs whose bill went to the director (waiting, approved, sent back), one row per job. */
export async function listBillJobs(filters) {
  const { status, page, pageSize } = filters;
  const lineWhere = andAll([
    sql`(ex.isBillFinal = 1 OR ex.isApprove = 1 OR ex.Charges IN ${RECEIPT_CHARGES})`,
    ...dateFilters(sql`ex.BE_or_SE_Date`, filters),
  ]);
  const rows = await execObjects(sql`
    WITH j AS (
      SELECT ex.BE_or_SE_No AS beNo, ex.BE_or_SE_Date AS beDate, MAX(ex.Docket_No) AS lineDocketNo, MAX(ex.Id) AS lastId,
        ${BILL_FLAGS}
      FROM ExpenseDetails ex
      WHERE ${lineWhere}
      GROUP BY ex.BE_or_SE_No, ex.BE_or_SE_Date
    ), s AS (
      SELECT j.*, ${SHIPMENT_COLUMNS}, e.instruction, CONVERT(varchar(16), e.Updated, 120) AS shipmentUpdated,
        ${BILL_STATE} AS state
      FROM j
      ${SHIPMENT_APPLY}
      WHERE ${andAll(shipmentFilters(filters))}
    )
    SELECT s.*, b.Id AS receiptId, COALESCE(NULLIF(b.BillNo, ''), b.Narration) AS billNo, b.Amount AS billAmount,
      b.billPerson, b.billUploadDate, b.approveBy, CONVERT(varchar(16), b.sendToDispatchDt, 120) AS approvedAt,
      COUNT(*) OVER () AS total
    FROM s
    OUTER APPLY (
      SELECT TOP 1 r.Id, r.BillNo, r.Narration, r.Amount, r.billPerson, r.billUploadDate, r.approveBy, r.sendToDispatchDt
      FROM ExpenseDetails r
      WHERE r.BE_or_SE_No = s.beNo AND r.BE_or_SE_Date = s.beDate AND r.Charges IN ${RECEIPT_CHARGES}
      ORDER BY r.Id DESC
    ) b
    WHERE ${BILL_STATUS_WHERE[status]}
    ORDER BY s.lastId DESC
    OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`);

  return {
    rows: rows.map((row) => ({
      key: `${row.beNo}|${row.beDate}`,
      ...shipmentOf(row),
      state: row.state,
      billNo: text(row.billNo),
      billAmount: row.billAmount == null ? null : money(row.billAmount),
      billedBy: text(row.billPerson),
      billedAt: text(row.billUploadDate),
      approvedBy: row.state === 'approved' ? text(row.approveBy) : null,
      approvedAt: row.state === 'approved' ? text(row.approvedAt) : null,
      instruction: row.state === 'revised' ? text(row.instruction) : null,
      updatedAt: text(row.shipmentUpdated),
    })),
    total: rows[0]?.total ?? 0,
    page,
    pageSize,
  };
}

/** Pending numbers for the tab labels; only the kinds the user may see. */
export async function pendingCounts({ expenses, bills, accounts, billing }) {
  const [expenseCount, billCount, consoleCount, accountsCount, billingCount] = await Promise.all([
    expenses
      ? execObjects(sql`
          SELECT COUNT(*) AS n FROM (
            SELECT 1 AS one FROM ExpenseDetails ex WHERE ${LINE_PENDING}
            GROUP BY ex.BE_or_SE_No, ex.BE_or_SE_Date) t`)
      : null,
    bills
      ? execObjects(sql`
          SELECT COUNT(*) AS n FROM (
            SELECT ex.BE_or_SE_No AS beNo, ex.BE_or_SE_Date AS beDate FROM ExpenseDetails ex
            WHERE ex.status = '0' AND ex.isValid = 1 AND ex.isBilled = 1 AND ex.isBillFinal = 1
            GROUP BY ex.BE_or_SE_No, ex.BE_or_SE_Date) j
          OUTER APPLY (
            SELECT TOP 1 e1.isApprove FROM Email_Configuration e1
            WHERE e1.BE_Or_SE_No = j.beNo AND e1.BE_Or_SE_Date = j.beDate ORDER BY e1.Email_Configuration_Id DESC) e
          WHERE ISNULL(e.isApprove, 0) = 0`)
      : null,
    bills ? pendingConsoleCount() : null,
    accounts ? accountsPendingCount() : null,
    billing ? billingToDoCount() : null,
  ]);
  return {
    expenses: expenseCount ? expenseCount[0].n : null,
    bills: billCount ? billCount[0].n : null,
    consoleBills: consoleCount,
    accounts: accountsCount,
    billing: billingCount,
  };
}
