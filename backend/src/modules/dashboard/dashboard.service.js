import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { warmAnalytics } from './analytics.service.js';

// The numbers are the same for every user, so one copy is kept in memory: a request gets it at once, and when it is
// older than FRESH_MS it is refreshed in the background.
const FRESH_MS = 3 * 60 * 1000;

// Same counts as the old SP countDashboard (its READ UNCOMMITTED -> NOLOCK), without the two dispatch counters
// (count7lbl "Today Dispatched", count10lbl "Today's Dispatch Pending"): dispatch is not part of the new app.
// The other keys stay the same so every card keeps its key.
// The SP converted every row's text date (CONVERT(DATE, col, 105) = @Today); every stored BE / SB / gatepass date is
// 'dd-mm-yyyy', so comparing the text to today's text gives the same rows without a convert per row (CPU 4 s -> ~0.5 s).
const COUNTS_SQL = sql`
  DECLARE @SixMonthsAgo DATETIME = DATEADD(MONTH, -6, CAST(GETDATE() AS DATETIME));
  DECLARE @Today DATE = CAST(GETDATE() AS DATE);
  DECLARE @Yesterday DATE = DATEADD(DAY, -1, @Today);
  DECLARE @Tomorrow DATE = DATEADD(DAY, 1, @Today);
  DECLARE @TodayText varchar(10) = CONVERT(varchar(10), @Today, 105);
  DECLARE @YesterdayText varchar(10) = CONVERT(varchar(10), @Yesterday, 105);
  WITH EmailConfigToday AS (
    SELECT * FROM Email_Configuration WITH (NOLOCK) WHERE BE_Or_SE_Date = @TodayText
  ),
  EmailConfigYesterday AS (
    SELECT * FROM Email_Configuration WITH (NOLOCK) WHERE BE_Or_SE_Date = @YesterdayText
  ),
  PendingOutCounts AS (
    SELECT ec.Record_Type AS recordType, COUNT(*) AS count
    FROM Email_Configuration ec WITH (NOLOCK)
    JOIN dsrForm df WITH (NOLOCK)
      ON ec.be_or_se_no = df.boeNo AND ec.BE_Or_SE_Date = CONVERT(varchar(10), CAST(df.boeFilled AS date), 105)
    WHERE ec.Record_Type IN ('Import', 'Export')
      AND TRY_CAST(df.created AS DATETIME) >= @SixMonthsAgo
      AND (df.planingStatus IS NULL OR LTRIM(RTRIM(df.planingStatus)) = 'Pending')
      AND df.status = 1
    GROUP BY ec.Record_Type
  ),
  TodayExpenses AS (
    SELECT e.BE_Or_SE_No, e.isExpenseVerify, e.isBulkBillFilter, e.isApprove,
           ex.status, ex.isValid, ex.isBilled, ex.isPayed, ex.Charges
    FROM EmailConfigToday e
    JOIN ExpenseDetails ex WITH (NOLOCK) ON e.BE_Or_SE_No = ex.BE_or_SE_No AND e.BE_Or_SE_Date = ex.BE_or_SE_Date
  )
  SELECT value, label, reference FROM (
    SELECT COUNT(*) AS value, 'Bill Of Entry' AS label, 'count1lbl' AS reference, 1 AS rowOrder
      FROM EmailConfigToday WHERE Record_Type = 'Import'
    UNION ALL SELECT COUNT(*), 'Yestd. BOE', 'count2lbl', 2 FROM EmailConfigYesterday WHERE Record_Type = 'Import'
    UNION ALL SELECT COUNT(BE_Or_SE_No), 'Shipping Bill', 'count3lbl', 3
      FROM EmailConfigToday WHERE Record_Type = 'Export'
    UNION ALL SELECT COUNT(BE_Or_SE_No), 'Yestd. SB', 'count4lbl', 4
      FROM EmailConfigYesterday WHERE Record_Type = 'Export'
    UNION ALL SELECT COUNT(Leo_Date), 'Today Leo', 'count5lbl', 5
      FROM EmailConfigToday WHERE Leo_date IS NOT NULL AND LTRIM(RTRIM(Leo_date)) <> ''
    UNION ALL SELECT COUNT(*), 'Today''s Gatepass', 'count6lbl', 6
      FROM Email_Configuration WITH (NOLOCK) WHERE eGatepass_Date = @TodayText
    UNION ALL SELECT COUNT(*), 'Today Exp. Booked', 'count8lbl', 8
      FROM ExpenseDetails WITH (NOLOCK) WHERE Created = @Today AND ISNULL(status, '') <> '3'
    UNION ALL SELECT COUNT(DISTINCT BE_Or_SE_No), 'Today''s Bill Pending', 'count9lbl', 9
      FROM TodayExpenses
      WHERE isExpenseVerify = 1 AND isBulkBillFilter != 1 AND (isApprove IS NULL OR isApprove = 0)
        AND status = 0 AND isValid = 1 AND isBilled IN (0, 1) AND isPayed = 1
        AND Charges NOT IN ('BILL RECEIPT', 'BULK RECEIPT')
    UNION ALL SELECT COUNT(*), 'Today''s Bill App. Pend.', 'count11lbl', 11
      FROM TodayExpenses
      WHERE (isExpenseVerify IS NULL OR isExpenseVerify = 1) AND status = 0 AND isValid = 0 AND isBilled = 0
        AND isPayed = 0
    UNION ALL SELECT COUNT(DISTINCT BE_Or_SE_No), 'Today''s Expense App. Pend.', 'count12lbl', 12
      FROM TodayExpenses
      WHERE (isExpenseVerify IS NULL OR isExpenseVerify = 1) AND status = 0 AND isValid = 0 AND isBilled = 0
        AND isPayed = 0
    UNION ALL SELECT COUNT(*), 'Total DSR Open', 'count13lbl', 13 FROM dsrForm WITH (NOLOCK) WHERE status = 1
    UNION ALL SELECT COUNT(DISTINCT BE_Or_SE_No), 'Today''s Account Pend.', 'count14lbl', 14
      FROM TodayExpenses
      WHERE (isExpenseVerify IS NULL OR isExpenseVerify = 1) AND status = 0 AND isBilled = 0 AND isPayed = 0
    UNION ALL SELECT COUNT(*), 'Today''s Exp. Console TP', 'count15lbl', 15
      FROM consoleExpenseDetail WITH (NOLOCK) WHERE CONVERT(DATE, created, 105) = @Today
    UNION ALL SELECT COUNT(*), 'Today''s Warehouse In', 'count16lbl', 16
      FROM Warehouse WITH (NOLOCK) WHERE shiptype = 'IN' AND created >= @Today AND created < @Tomorrow
    UNION ALL SELECT COUNT(*), 'Today''s Warehouse Out', 'count17lbl', 17
      FROM Warehouse WITH (NOLOCK) WHERE shiptype = 'OUT' AND created >= @Today AND created < @Tomorrow
    UNION ALL SELECT ISNULL((SELECT count FROM PendingOutCounts WHERE recordType = 'Import'), 0),
      'Release Pending - Import', 'count18lbl', 18
    UNION ALL SELECT ISNULL((SELECT count FROM PendingOutCounts WHERE recordType = 'Export'), 0),
      'Handover Pending - Export', 'count19lbl', 19
  ) AS allCounts
  ORDER BY rowOrder
  OPTION (RECOMPILE)`;

let cached = null; // { counts, loadedAt }
let loading = null; // the running refresh, shared by all requests that wait for it

async function loadCounts() {
  const rows = await db.execute(COUNTS_SQL, 'objects');
  const counts = rows.map((row) => ({ key: row.reference, label: row.label, value: Number(row.value) || 0 }));
  cached = { counts, loadedAt: new Date() };
  return cached;
}

function refresh() {
  loading ??= loadCounts().finally(() => {
    loading = null;
  });
  return loading;
}

/** The 17 dashboard counters (today's numbers for all branches) and when they were read. */
export async function getCounts({ force = false } = {}) {
  if (!cached || force) return refresh();
  if (Date.now() - cached.loadedAt.getTime() > FRESH_MS) refresh().catch(() => {});
  return cached;
}

/** Called when the server starts so the first user does not wait. */
export function warmDashboardCache() {
  refresh()
    .catch(() => {})
    .finally(() => warmAnalytics());
}
