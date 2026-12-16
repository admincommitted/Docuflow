import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { BadRequestError } from '../../../core/http/index.js';
import { dmyDayList } from '../../../core/sql/dmyDays.js';
import { clearBillingCache } from '../../approvals/approvals.billing.js';
import { RECORD_TYPES } from './operation.constants.js';

// Old Miscellaneous > Expense Open-Close (SPs closeAllExpense / openAllExpense): every BE / SB of one type whose BE / SB
// date is in the range gets isClose = 1 (close) or NULL (open) on Email_Configuration and on its ExpenseDetails lines.
// Same rows and columns as the SPs; here inside one transaction, with a preview count first. The old page had no
// "billed" check and no other filter, so neither is added.

const execObjects = (query) => db.execute(query, 'objects');

// up to a month the BE / SB date is matched as text against the range's days (no convert of every row: 144k -> 16-40k
// reads); a longer range reads the whole table either way, and there the long IN list is the slower of the two
const TEXT_DATES_MAX_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;

const dateWhere = (from, to) => {
  if (Date.parse(to) - Date.parse(from) > TEXT_DATES_MAX_DAYS * DAY_MS) {
    return sql`TRY_CONVERT(date, BE_Or_SE_Date, 105) >= ${from} AND TRY_CONVERT(date, BE_Or_SE_Date, 105) <= ${to}`;
  }
  const days = dmyDayList(from, to);
  return days ? sql`BE_Or_SE_Date IN (${days})` : sql`1 = 0`;
};

const jobsWhere = (recordType, { from, to, action }) => sql`
  Record_Type = CAST(${RECORD_TYPES[recordType].recordType} AS varchar(10))
  AND ${action === 'close' ? sql`isClose IS NULL` : sql`isClose = 1`}
  AND ${dateWhere(from, to)}`;

/** How many jobs (BE / SB no + date) and expense lines the action would change. */
export async function previewExpenseClose(recordType, filters) {
  const [row] = await execObjects(sql`
    WITH jobs AS (
      SELECT DISTINCT BE_Or_SE_No, BE_Or_SE_Date FROM Email_Configuration WHERE ${jobsWhere(recordType, filters)}
    )
    SELECT (SELECT COUNT(*) FROM jobs) AS jobs,
      (SELECT COUNT(*) FROM ExpenseDetails ex
        JOIN jobs j ON ex.BE_or_SE_No = j.BE_Or_SE_No AND ex.BE_or_SE_Date = j.BE_Or_SE_Date) AS expenseLines`);
  return { jobs: row?.jobs ?? 0, expenseLines: row?.expenseLines ?? 0 };
}

/** Runs the action when the job count is still the one the user confirmed; otherwise changes nothing. */
export async function applyExpenseClose(recordType, { expected, ...filters }) {
  const value = filters.action === 'close' ? sql`1` : sql`NULL`;
  const [result] = await execObjects(sql`
    BEGIN TRY
      BEGIN TRANSACTION;
      DECLARE @jobs TABLE (BE_Or_SE_No varchar(100), BE_Or_SE_Date varchar(100));
      INSERT INTO @jobs (BE_Or_SE_No, BE_Or_SE_Date)
        SELECT DISTINCT BE_Or_SE_No, BE_Or_SE_Date FROM Email_Configuration
        WHERE ${jobsWhere(recordType, filters)};
      DECLARE @jobCount INT = @@ROWCOUNT, @shipments INT = 0, @lines INT = 0;
      IF @jobCount = ${expected}
      BEGIN
        UPDATE ec SET ec.isClose = ${value} FROM Email_Configuration ec
          JOIN @jobs j ON ec.BE_Or_SE_No = j.BE_Or_SE_No AND ec.BE_Or_SE_Date = j.BE_Or_SE_Date;
        SET @shipments = @@ROWCOUNT;
        UPDATE ex SET ex.isClose = ${value} FROM ExpenseDetails ex
          JOIN @jobs j ON ex.BE_or_SE_No = j.BE_Or_SE_No AND ex.BE_or_SE_Date = j.BE_Or_SE_Date;
        SET @lines = @@ROWCOUNT;
        COMMIT TRANSACTION;
      END
      ELSE ROLLBACK TRANSACTION;
      SELECT @jobCount AS jobs, @shipments AS shipments, @lines AS expenseLines;
    END TRY
    BEGIN CATCH
      IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
      THROW;
    END CATCH`);
  clearBillingCache();
  if (result.jobs !== expected) {
    throw new BadRequestError(
      `The number of jobs changed since the preview (${expected} -> ${result.jobs}). Check the count again. Nothing was changed.`,
    );
  }
  return result;
}
