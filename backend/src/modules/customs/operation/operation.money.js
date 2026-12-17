import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { AMOUNT, BILL_SENT, RECEIPT_CHARGES } from '../../approvals/approvals.sql.js';
import { RECORD_TYPES } from './operation.constants.js';

// Expense vs bill of a job, from its ExpenseDetails lines (BE / SB no + date, index IX_ExpenseDetails_BE_Date). Only
// for users canSeeMoney() allows (operation.access.js); the callers check it before calling.

const execObjects = (query) => db.execute(query, 'objects');
const CHUNK = 500;
const money = (value) => Math.round(Number(value || 0) * 100) / 100;

// a cost line: not a bill receipt, not rejected by the director (status 2)
// not a rejected (2) or deleted (3) line
const COST_LINE = sql`(ex.Charges NOT IN ${RECEIPT_CHARGES} AND ISNULL(ex.status, '') NOT IN ('2', '3'))`;

/** The same states as the Work Queue's BILL_STATE (approvals.sql.js), on one job's flags. */
function billState(row) {
  if (row.isApprove === true && row.hasApproved === 1) return 'approved';
  if (row.isApprove !== true && row.isSent === 1) return 'pending';
  if (row.isApprove === false && row.hasInstruction === 1 && row.isBilled !== 1) return 'revised';
  if (row.isBilled === 1) return 'billed';
  return 'none';
}

function toMoney(row) {
  const expense = money(row.expense);
  const billed = row.billAmount == null ? null : money(row.billAmount);
  const state = billState(row);
  return {
    expense,
    lines: row.lines ?? 0,
    billed,
    billNo: row.billNo ? String(row.billNo).trim() : null,
    difference: billed == null ? null : money(billed - expense),
    state,
    noBill: expense > 0 && state === 'none',
  };
}

async function readChunk(recordTypeKey, ids) {
  return execObjects(sql`
    SELECT e.Email_Configuration_Id AS id, e.isApprove,
      CASE WHEN NULLIF(LTRIM(RTRIM(e.instruction)), '') IS NULL THEN 0 ELSE 1 END AS hasInstruction,
      m.expense, m.lines, m.isSent, m.hasApproved, m.isBilled, r.Amount AS billAmount, r.BillNo AS billNo
    FROM Email_Configuration e
    OUTER APPLY (
      SELECT SUM(CASE WHEN ${COST_LINE} THEN ${AMOUNT} ELSE 0 END) AS expense,
        SUM(CASE WHEN ${COST_LINE} THEN 1 ELSE 0 END) AS lines,
        MAX(CASE WHEN ex.Charges IN ${RECEIPT_CHARGES} THEN ex.Id END) AS receiptId,
        MAX(CASE WHEN ${BILL_SENT} THEN 1 ELSE 0 END) AS isSent,
        MAX(CASE WHEN ex.isApprove = 1 THEN 1 ELSE 0 END) AS hasApproved,
        MAX(CASE WHEN ex.isBilled = 1 THEN 1 ELSE 0 END) AS isBilled
      FROM ExpenseDetails ex
      WHERE ex.BE_or_SE_No = e.BE_Or_SE_No AND ex.BE_or_SE_Date = e.BE_Or_SE_Date
    ) m
    LEFT JOIN ExpenseDetails r ON r.Id = m.receiptId
    WHERE e.Email_Configuration_Id IN (${sql.raw(ids.join(', '))})
      AND e.Record_Type = CAST(${RECORD_TYPES[recordTypeKey].recordType} AS varchar(100))`);
}

/** Map(id -> { expense, lines, billed, billNo, difference, state, noBill }) of the given jobs of one record type. */
export async function moneyOf(recordTypeKey, ids) {
  const clean = [...new Set(ids.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  const chunks = [];
  for (let start = 0; start < clean.length; start += CHUNK) chunks.push(clean.slice(start, start + CHUNK));
  const parts = await Promise.all(chunks.map((chunk) => readChunk(recordTypeKey, chunk)));
  return new Map(parts.flat().map((row) => [row.id, toMoney(row)]));
}

/** Totals of several jobs' money: expense, billed, jobs with expenses and no bill. */
export function moneyTotals(values) {
  const totals = { expense: 0, billed: 0, noBill: 0, jobs: 0 };
  for (const value of values) {
    totals.jobs += 1;
    totals.expense += value.expense;
    totals.billed += value.billed ?? 0;
    if (value.noBill) totals.noBill += 1;
  }
  totals.expense = money(totals.expense);
  totals.billed = money(totals.billed);
  return totals;
}
