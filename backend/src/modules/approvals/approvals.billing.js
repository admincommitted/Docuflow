import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { ApiError, BadRequestError, ConflictError } from '../../core/http/index.js';
import { shipmentKeys } from '../customs/expense/expense.service.js';
import { oldStyleName, removeStoredFiles, saveUpload } from '../customs/operation/operation.files.js';
import { inTransaction } from './approvals.actions.js';
import { AMOUNT, BILL_FLAGS, BILL_STATE, IST_NOW_TEXT, RECEIPT_CHARGES, beKey } from './approvals.sql.js';

export const EXPORT_LIMIT = 20000;

// Billing (old Billing > Unbilled Docket, Bulk Unbilled Docket, Billed Docket): one row per job, the bill made from the
// list or the Expense Filling page (old SaveBill / BulkBillSaveApproval / SendToApprove / docketSendToBulkSection),
// written by the job's lines in one transaction. No e-mail (old SFBTD / SFBTDABK).

const execObjects = (query) => db.execute(query, 'objects');
const money = (value) => Number(value || 0);
const text = (value) => {
  if (value instanceof Date) return value.toISOString().slice(0, 16).replace('T', ' ');
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
};
const andAll = (parts) => (parts.length ? sql.join(parts, sql` AND `) : sql`1 = 1`);
const rupees = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const RECORD_TYPE_KEY = { Import: 'import', Export: 'export' };

// who the bill is made out to: the party of the paid lines, else the shipment's client (list, filter, bulk bill check)
const billToParty = (partyName, clientName) => text(partyName) || text(clientName);

// a paid expense line, the bill is made on (old getExpenseDocs: status 0, isValid 1, isPayed 1)
const LINE_PAID = sql`(ex.status = '0' AND ex.isValid = 1 AND ex.isPayed = 1 AND ex.Charges NOT IN ${RECEIPT_CHARGES})`;
// lines that block a bill: a draft, a line with the director, a line accounts have not paid
const LINE_DRAFT = sql`(ex.status = '1')`;
const LINE_DIRECTOR = sql`(ex.status = '0' AND ex.isValid = 0)`;
const LINE_UNPAID = sql`(ex.status = '0' AND ex.isValid = 1 AND (ex.isPayed = 0 OR ex.isPayed IS NULL)
  AND (ex.isBilled = 0 OR ex.isBilled IS NULL))`;

export const BILLING_STATUSES = ['unbilled', 'bulk', 'billed', 'pending', 'revised', 'approved'];
// work left for billing (the tab's number)
const TO_DO = ['unbilled', 'bulk', 'billed', 'revised'];

/**
 * Every job with a paid line that reached billing in the date range (sendToBillDt): line counts, bill state, shipment.
 * The job keys come from IX_df_ExpenseDetails_status, then each job's lines by IX_ExpenseDetails_BE_Date (a range) or
 * one hash join over all lines (no start date: ~36k jobs, where the loop took 36 s).
 */
async function readJobSummaries({ from, to }) {
  const rows = await execObjects(sql`
    WITH k AS (
      SELECT DISTINCT ex.BE_or_SE_No, ex.BE_or_SE_Date FROM ExpenseDetails ex
      WHERE ${andAll([
        LINE_PAID,
        ...(from ? [sql`ex.sendToBillDt >= ${from}`] : []),
        ...(to ? [sql`ex.sendToBillDt < DATEADD(day, 1, CAST(${to} AS date))`] : []),
      ])}
    ), j AS (
      SELECT ex.BE_or_SE_No AS beNo, ex.BE_or_SE_Date AS beDate, MAX(ex.Docket_No) AS lineDocketNo, MAX(ex.Id) AS lastId,
        MAX(CASE WHEN ${LINE_PAID} THEN ex.partyName END) AS partyName, MAX(ex.BillNo) AS billNo,
        SUM(CASE WHEN ${LINE_PAID} THEN 1 ELSE 0 END) AS paidCount,
        SUM(CASE WHEN ${LINE_PAID} THEN ${AMOUNT} ELSE 0 END) AS paidAmount,
        SUM(CASE WHEN ${LINE_DRAFT} THEN 1 ELSE 0 END) AS draftCount,
        SUM(CASE WHEN ${LINE_DIRECTOR} THEN 1 ELSE 0 END) AS directorCount,
        SUM(CASE WHEN ${LINE_UNPAID} THEN 1 ELSE 0 END) AS unpaidCount,
        CONVERT(varchar(16), MAX(CASE WHEN ${LINE_PAID} THEN ex.sendToBillDt END), 120) AS sentAt,
        ${BILL_FLAGS}
      FROM k INNER ${from ? sql`LOOP` : sql`HASH`} JOIN ExpenseDetails ex ON ex.BE_or_SE_No = k.BE_or_SE_No AND ex.BE_or_SE_Date = k.BE_or_SE_Date
      GROUP BY ex.BE_or_SE_No, ex.BE_or_SE_Date
    )
    SELECT j.*, e.Email_Configuration_Id AS shipmentId, e.Record_Type AS recordType, e.Job_Id AS jobId,
      e.ImporterExporter_Name AS importer, e.clientName AS agent, COALESCE(NULLIF(e.Docket_No, ''), j.lineDocketNo) AS docketNo,
      e.instruction, CASE WHEN e.isClose = 1 THEN 1 ELSE 0 END AS isClosed,
      CASE WHEN e.isBulkBillFilter = 1 THEN 1 ELSE 0 END AS isBulk, ${BILL_STATE} AS state
    FROM j
    OUTER APPLY (
      SELECT TOP 1 e1.Email_Configuration_Id, e1.Record_Type, e1.Job_Id, e1.ImporterExporter_Name, e1.clientName,
        e1.Docket_No, e1.isApprove, e1.instruction, e1.isClose, e1.isBulkBillFilter
      FROM Email_Configuration e1
      WHERE e1.BE_Or_SE_No = j.beNo AND e1.BE_Or_SE_Date = j.beDate
      ORDER BY e1.Email_Configuration_Id DESC
    ) e`);
  return rows
    .map((row) => {
      const docketNo = text(row.docketNo);
      const slash = docketNo ? docketNo.indexOf('/') : -1;
      return {
        key: `${row.beNo}|${row.beDate}`,
        shipmentId: row.shipmentId ?? null,
        recordType: RECORD_TYPE_KEY[row.recordType] || null,
        beNo: row.beNo,
        beDate: row.beDate,
        jobId: text(row.jobId),
        party: text(row.importer),
        agent: billToParty(row.partyName, row.agent),
        docketNo,
        branch: slash > 0 ? docketNo.slice(0, slash).trim().toUpperCase() : null,
        division: slash > 0 ? docketNo.slice(slash + 1, slash + 3).toUpperCase() : null,
        lineBillNo: text(row.billNo),
        paidCount: row.paidCount,
        paidAmount: money(row.paidAmount),
        draftCount: row.draftCount,
        directorCount: row.directorCount,
        unpaidCount: row.unpaidCount,
        sentAt: text(row.sentAt),
        lastId: row.lastId,
        isClosed: row.isClosed === 1,
        isBulk: row.isBulk === 1,
        state: row.state || null,
        // one chip per job
        chip: row.state || (row.isBulk === 1 ? 'bulk' : 'unbilled'),
        instruction: row.state === 'revised' ? text(row.instruction) : null,
      };
    })
    .sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || '') || b.lastId - a.lastId);
}

// The summary of a date range is kept in memory: 60 days is ~2.8k jobs and ~0.6 s to read, every list page, chip count
// and filter list of the tab comes from it. Fresh for 15 s, then served at once and read again in the background (up
// to 3 min); every bill written here, approved or sent back empties it. The actions check the job again themselves.
const FRESH_MS = 15 * 1000;
const STALE_MS = 3 * 60 * 1000;
const MAX_RANGES = 8;
const summaries = new Map();

export function clearBillingCache() {
  summaries.clear();
}

function jobSummaries({ from, to }, { refresh } = {}) {
  const key = `${from || ''}|${to || ''}`;
  const kept = summaries.get(key);
  const age = kept ? Date.now() - kept.at : Infinity;
  const read = () => {
    const entry = { at: Date.now(), promise: readJobSummaries({ from, to }) };
    entry.promise.catch(() => summaries.get(key) === entry && summaries.delete(key));
    summaries.delete(key);
    summaries.set(key, entry);
    if (summaries.size > MAX_RANGES) summaries.delete(summaries.keys().next().value);
    return entry.promise;
  };
  if (refresh || age >= STALE_MS) return read();
  if (age >= FRESH_MS && !kept.refreshing) {
    kept.refreshing = true;
    const fresh = readJobSummaries({ from, to });
    fresh
      .then((rows) => {
        if (summaries.get(key) === kept) summaries.set(key, { at: Date.now(), promise: Promise.resolve(rows) });
      })
      .catch(() => {
        kept.refreshing = false;
      });
  }
  return kept.promise;
}

function applyFilters(rows, { branch, division, party, search }) {
  const needle = search ? search.toLowerCase() : null;
  const fields = ['beNo', 'jobId', 'docketNo', 'party', 'agent', 'lineBillNo'];
  return rows.filter(
    (row) =>
      (!branch || row.branch === branch) &&
      (!division || row.division === division) &&
      (!party || row.agent === party) &&
      (!needle || fields.some((field) => row[field] && String(row[field]).toLowerCase().includes(needle))),
  );
}

const countChips = (rows) => {
  const counts = Object.fromEntries(BILLING_STATUSES.map((status) => [status, 0]));
  for (const row of rows) if (row.chip in counts) counts[row.chip] += 1;
  return { ...counts, all: rows.length };
};

// two parameters a job; SQL Server takes up to 2100 in one call
const RECEIPT_CHUNK = 500;

/** The newest bill receipt of each job given. */
async function receiptsOf(rows) {
  if (!rows.length) return new Map();
  if (rows.length > RECEIPT_CHUNK) {
    const parts = [];
    for (let start = 0; start < rows.length; start += RECEIPT_CHUNK) {
      parts.push(await receiptsOf(rows.slice(start, start + RECEIPT_CHUNK)));
    }
    return new Map(parts.flatMap((part) => [...part]));
  }
  const found = await execObjects(sql`
    SELECT k.beNo, k.beDate, b.* FROM (VALUES ${sql.join(
      rows.map((row) => sql`(${beKey(row.beNo)}, ${beKey(row.beDate)})`),
      sql`, `,
    )}) AS k(beNo, beDate)
    CROSS APPLY (
      SELECT TOP 1 r.BillNo, r.Narration, r.Amount, r.billPerson, r.billUploadDate, r.Charges FROM ExpenseDetails r
      WHERE r.BE_or_SE_No = k.beNo AND r.BE_or_SE_Date = k.beDate AND r.Charges IN ${RECEIPT_CHARGES}
      ORDER BY r.Id DESC
    ) b`);
  return new Map(found.map((row) => [`${row.beNo}|${row.beDate}`, row]));
}

/** One page of jobs (status: a chip or all) with the chip counts of the same filters; all: every row (Excel). */
export async function listBillingJobs(filters, { all = false } = {}) {
  const { status, page, pageSize } = filters;
  const filtered = applyFilters(await jobSummaries(filters, filters), filters);
  const shown = status === 'all' ? filtered : filtered.filter((row) => row.chip === status);
  const pageRows = all ? shown.slice(0, EXPORT_LIMIT) : shown.slice((page - 1) * pageSize, page * pageSize);
  const receipts = await receiptsOf(pageRows.filter((row) => row.state && row.state !== 'revised'));
  return {
    rows: pageRows.map(({ lastId: _lastId, lineBillNo: _lineBillNo, ...row }) => {
      const receipt = receipts.get(row.key);
      return {
        ...row,
        billNo: receipt ? text(receipt.BillNo) || text(receipt.Narration) : null,
        billAmount: receipt?.Amount != null ? money(receipt.Amount) : null,
        billKind: receipt?.Charges === 'BULK RECEIPT' ? 'bulk' : 'single',
        billedBy: receipt ? text(receipt.billPerson) : null,
        billedAt: receipt ? text(receipt.billUploadDate) : null,
      };
    }),
    total: shown.length,
    counts: countChips(filtered),
    page,
    pageSize,
  };
}

/** The number of jobs on every chip, with the same filters. */
export async function billingCounts(filters) {
  return countChips(applyFilters(await jobSummaries(filters), filters));
}

const DEFAULT_DAYS = 60;
const daysAgo = (days) => new Date(Date.now() + 330 * 60 * 1000 - days * 86400000).toISOString().slice(0, 10);
export const billingDefaultFrom = () => daysAgo(DEFAULT_DAYS);

/** Work Queue tab number: jobs billing still has to work on, of the last 60 days (the tab's default range). */
export async function billingToDoCount() {
  const counts = countChips(await jobSummaries({ from: billingDefaultFrom(), to: null }));
  return TO_DO.reduce((sum, status) => sum + counts[status], 0);
}

/** Parties (bill-to client) and branches (docket prefix) of the jobs in the date range: the filter lists. */
export async function billingOptions(filters) {
  const rows = await jobSummaries(filters);
  const parties = [...new Set(rows.map((row) => row.agent).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const branchJobs = new Map();
  for (const row of rows) if (row.branch) branchJobs.set(row.branch, (branchJobs.get(row.branch) || 0) + 1);
  // the real branch codes only (letters, 2-5); typing slips (digits, "NDL.AI") are left out
  const branches = [...branchJobs.entries()]
    .filter(([name, jobs]) => /^[A-Z]{2,5}$/.test(name) && jobs >= 3)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
  return { parties, branches };
}

// ---------- Make bill ----------

const BILL_STATE_TEXT = {
  billed: 'is already billed (not sent for approval yet)',
  pending: 'is already billed and waits for approval',
  approved: 'is already billed and approved',
};

async function jobForBill(beNo, beDate) {
  const [[state], lines] = await Promise.all([
    execObjects(sql`
      SELECT ${BILL_STATE} AS state, e.isClose, e.isBulkBillFilter, e.Docket_No, e.clientName, j.partyName
      FROM (
        SELECT ${BILL_FLAGS}, MAX(CASE WHEN ${LINE_PAID} THEN ex.partyName END) AS partyName
        FROM ExpenseDetails ex WHERE ex.BE_or_SE_No = ${beKey(beNo)} AND ex.BE_or_SE_Date = ${beKey(beDate)}) j
      OUTER APPLY (
        SELECT TOP 1 e1.isApprove, e1.instruction, e1.isClose, e1.isBulkBillFilter, e1.Docket_No, e1.clientName
        FROM Email_Configuration e1
        WHERE e1.BE_Or_SE_No = ${beKey(beNo)} AND e1.BE_Or_SE_Date = ${beKey(beDate)} ORDER BY e1.Email_Configuration_Id DESC) e`),
    execObjects(sql`
      SELECT ex.Id, ex.Charges, ex.Amount, ex.status, ex.isValid, ex.isPayed, ex.isBilled,
        CASE WHEN ${LINE_PAID} AND (ex.isBilled = 0 OR ex.isBilled IS NULL) THEN 1 ELSE 0 END AS isPaid,
        CASE WHEN ${LINE_DRAFT} THEN 'draft' WHEN ${LINE_DIRECTOR} THEN 'director' WHEN ${LINE_UNPAID} THEN 'unpaid' END
          AS blocker,
        CASE WHEN ex.status = '0' AND ex.isValid = 1 AND ex.isPayed = 1 AND (ex.isBilled = 0 OR ex.isBilled IS NULL)
          THEN 1 ELSE 0 END AS toMark
      FROM ExpenseDetails ex WHERE ex.BE_or_SE_No = ${beKey(beNo)} AND ex.BE_or_SE_Date = ${beKey(beDate)}`),
  ]);
  return {
    beNo,
    beDate,
    state: state?.state || null,
    isClosed: state?.isClose === true,
    isBulk: state?.isBulkBillFilter === true,
    lines,
    paidCount: lines.filter((line) => line.isPaid).length,
    toMark: lines.filter((line) => line.toMark).length,
    party: billToParty(state?.partyName, state?.clientName),
  };
}

const BLOCKER_TEXT = {
  draft: 'saved but not sent on',
  director: 'with the director',
  unpaid: 'not paid by accounts yet',
};

/** Why the job cannot be billed now (null = it can). sendNow also needs the expense filling closed, or closeExpense. */
function billProblem(job, { sendNow, closeExpense }) {
  if (job.state && job.state !== 'revised') return `This job ${BILL_STATE_TEXT[job.state]}.`;
  const groups = Object.keys(BLOCKER_TEXT)
    .map((kind) => {
      const lines = job.lines.filter((line) => line.blocker === kind);
      if (!lines.length) return null;
      const shown = lines
        .slice(0, 3)
        .map((line) => `${text(line.Charges)} ${rupees(line.Amount)}`)
        .join(', ');
      return `${lines.length} line(s) ${BLOCKER_TEXT[kind]} (${shown}${lines.length > 3 ? ', ...' : ''})`;
    })
    .filter(Boolean);
  if (groups.length) return `Not ready to bill: ${groups.join('; ')}.`;
  if (!job.paidCount) return 'No paid expense line on this job to bill.';
  if (sendNow && !job.isClosed && !closeExpense)
    return 'The expense filling is not closed yet, so the bill cannot be sent for approval.';
  return null;
}

const isPdf = (buffer) => buffer?.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';
// the old names: "<yyyyMMddHHmmssfff> <name>" (single) / "Bill Receipt Bulk [<stamp>] <name>", special characters "_"
const istStamp = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().replace(/\D/g, '').slice(0, 17);
const billFileName = (file, bulk) =>
  bulk
    ? `Bill Receipt Bulk [${istStamp()}] ${oldStyleName(file.originalname)}`
    : `${istStamp()} ${oldStyleName(file.originalname)}`;

function checkBillFile(file) {
  if (!file) throw new BadRequestError('Attach the bill (PDF).');
  if (!isPdf(file.buffer)) throw new BadRequestError('The bill must be a PDF file.');
}

const ddmmyyyy = (ymd) => (ymd ? ymd.split('-').reverse().join('-') : null);
const todayDmy = () => ddmmyyyy(new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10));

/**
 * One job of the bill batch: the receipt line (old SaveBill / BulkBillSaveApproval INSERT), then billPath, BillNo,
 * isBilled 1, isDispatch 0, billPerson, billUploadDate, updated on the job's paid lines not billed yet and on the new
 * receipt (old: on every line of the job, also drafts and unpaid ones). isBillFinal: 1 = sent for approval at once.
 * The update finds no line when a blocking line appeared meanwhile, so the batch rolls back.
 */
const billJobSql = (job, bulk) => sql`
  INSERT INTO ExpenseDetails (BE_or_SE_No, BE_or_SE_Date, Docket_No, partyName, filePath, billPerson, Charges, Narration,
    Amount, status, idDocUploaded, isBillFinal, isValid, isPayed, billUploadDate, updated, bulkFrom, bulkTo)
  SELECT TOP 1 ${job.beNo}, ${job.beDate}, x.Docket_No, x.partyName, @billPath, @billPerson,
    ${bulk ? 'BULK RECEIPT' : 'BILL RECEIPT'}, @billNo, @amount, '0', 1, @isBillFinal, 1, 1, @billDate, @updated,
    @bulkFrom, @bulkTo
  FROM ExpenseDetails x WHERE x.BE_or_SE_No = ${beKey(job.beNo)} AND x.BE_or_SE_Date = ${beKey(job.beDate)}
  ORDER BY CASE WHEN x.status = '0' AND x.isPayed = 1 THEN 0 ELSE 1 END, x.Id;
  SET @receiptId = SCOPE_IDENTITY();
  -- an earlier bill's receipt (sent back) is billed again but keeps its own bill no, file and biller (old SaveBill
  -- overwrote them, losing the earlier bill)
  UPDATE ex SET isBilled = 1, isDispatch = 0, updated = @updated, isBillFinal = @isBillFinal,
      billPath = CASE WHEN ex.Id <> @receiptId AND ex.Charges IN ${RECEIPT_CHARGES} THEN ex.billPath ELSE @billPath END,
      BillNo = CASE WHEN ex.Id <> @receiptId AND ex.Charges IN ${RECEIPT_CHARGES} THEN ex.BillNo ELSE @billNo END,
      billPerson = CASE WHEN ex.Id <> @receiptId AND ex.Charges IN ${RECEIPT_CHARGES} THEN ex.billPerson ELSE @billPerson END,
      billUploadDate = CASE WHEN ex.Id <> @receiptId AND ex.Charges IN ${RECEIPT_CHARGES} THEN ex.billUploadDate
        ELSE @billDate END,
      bulkFrom = @bulkFrom, bulkTo = @bulkTo
  FROM ExpenseDetails ex
  WHERE ex.BE_or_SE_No = ${beKey(job.beNo)} AND ex.BE_or_SE_Date = ${beKey(job.beDate)}
    AND (ex.Id = @receiptId OR (ex.status = '0' AND ex.isValid = 1 AND ex.isPayed = 1
      AND (ex.isBilled = 0 OR ex.isBilled IS NULL)))
    AND NOT EXISTS (
      SELECT 1 FROM ExpenseDetails ex WHERE ex.BE_or_SE_No = ${beKey(job.beNo)} AND ex.BE_or_SE_Date = ${beKey(job.beDate)}
        AND (${LINE_DRAFT} OR ${LINE_DIRECTOR} OR ${LINE_UNPAID}));
  SET @rows = @rows + @@ROWCOUNT;`;

/**
 * The expense filling close of the old CloseShipment SP (the page's "Expense close"), written here so it runs in the
 * same transaction as the bill (the SP answers with a result of its own).
 */
const closeExpenseSql = (beNo, beDate) => sql`
  UPDATE Email_Configuration SET isClose = 1 WHERE BE_Or_SE_No = ${beKey(beNo)} AND BE_Or_SE_Date = ${beKey(beDate)};
  UPDATE ExpenseDetails SET isClose = 1, closeExpenseDt = FORMAT(DATEADD(MINUTE, 330, GETUTCDATE()), 'dd-MM-yyyy')
  WHERE BE_or_SE_No = ${beKey(beNo)} AND BE_or_SE_Date = ${beKey(beDate)};`;

/** The bill batch of one or more jobs, all or nothing; true when every line changed as read. */
async function writeBills(jobs, { billNo, amount, sendNow, closeExpense, from, to }, storedPath, userName, bulk) {
  const toClose = sendNow && closeExpense ? jobs.filter((job) => !job.isClosed) : [];
  const expected = jobs.reduce((sum, job) => sum + job.toMark + 1, 0);
  const [result] = await execObjects(sql`
    SET XACT_ABORT ON;
    DECLARE @ok bit = 0, @rows int = 0, @receiptId int, @billPath varchar(max) = ${storedPath},
      @billPerson varchar(100) = ${userName}, @billNo varchar(100) = ${billNo}, @amount varchar(100) = ${amount},
      @isBillFinal bit = ${sendNow ? 1 : 0}, @billDate varchar(100) = ${todayDmy()}, @updated varchar(100) = ${IST_NOW_TEXT},
      @bulkFrom varchar(100) = ${bulk ? ddmmyyyy(from) : null}, @bulkTo varchar(100) = ${bulk ? ddmmyyyy(to) : null};
    BEGIN TRY
      BEGIN TRANSACTION;
      ${sql.join(
        jobs.map((job) => billJobSql(job, bulk)),
        sql` `,
      )}
      IF @rows = ${expected}
      BEGIN
        ${sql.join(
          toClose.map((job) => closeExpenseSql(job.beNo, job.beDate)),
          sql` `,
        )}
        COMMIT TRANSACTION;
        SET @ok = 1;
      END
      ELSE ROLLBACK TRANSACTION;
    END TRY
    BEGIN CATCH
      IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
      THROW;
    END CATCH
    SELECT @ok AS ok, @rows AS changed;`);
  return Boolean(result?.ok);
}

const CHANGED_MEANWHILE = 'The job changed meanwhile (someone else acted on it). Reload and try again.';

/** Saves the bill file, writes the bills, removes the file again when nothing was written. */
async function billWithFile(jobs, input, file, userName, bulk) {
  const saved = await saveUpload('ExpenseDocs', file, billFileName(file, bulk));
  let ok = false;
  try {
    ok = await writeBills(jobs, input, saved.storedPath, userName, bulk);
  } finally {
    if (!ok) await removeStoredFiles([saved.storedPath]).catch(() => {});
  }
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  clearBillingCache();
}

/** Make bill of one job (old Billing > Make Bill "Save For Approval" = SaveBill); sendNow also sends it for approval. */
export async function makeBill(recordTypeKey, id, input, file, userName) {
  checkBillFile(file);
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  const job = await jobForBill(beNo, beDate);
  const problem = billProblem(job, input);
  if (problem) throw new ConflictError(problem);
  await billWithFile([job], input, file, userName, false);
  return {
    billNo: input.billNo,
    amount: input.amount,
    lines: job.toMark,
    sent: input.sendNow,
    closed: Boolean(input.sendNow && input.closeExpense && !job.isClosed),
  };
}

/**
 * Bulk bill (old Bulk Unbilled Docket "Send for Approval" = BulkBillSaveApproval per job): one PDF and receipt no for
 * jobs of one party marked for bulk; the amount is copied to every job, as the old app did. All jobs or none.
 */
export async function bulkBill(items, input, file, userName) {
  checkBillFile(file);
  const unique = [...new Map(items.map((item) => [`${item.recordType}|${item.id}`, item])).values()];
  const jobs = [];
  const problems = [];
  for (const { recordType, id } of unique) {
    const { beNo, beDate } = await shipmentKeys(recordType, id);
    const job = await jobForBill(beNo, beDate);
    const problem = !job.isBulk ? 'not marked for bulk.' : billProblem(job, input);
    if (problem) problems.push(`${beNo}: ${problem}`);
    jobs.push(job);
  }
  const parties = new Set(jobs.map((job) => job.party || ''));
  if (parties.size > 1) problems.unshift('The jobs belong to more than one party; a bulk bill is for one party.');
  if (problems.length) {
    const shown = problems.slice(0, 4).join(' · ');
    throw new ConflictError(`No bill made. ${shown}${problems.length > 4 ? ` · +${problems.length - 4} more` : ''}`);
  }
  await billWithFile(jobs, input, file, userName, true);
  return { jobs: jobs.length, billNo: input.billNo, amount: input.amount, sent: input.sendNow };
}

// ---------- Send for approval ----------

/** closeFirst: an open expense filling is closed in the same transaction (else the bill cannot go) */
async function sendJob(beNo, beDate, { closeFirst = false } = {}) {
  const job = await jobForBill(beNo, beDate);
  if (job.state !== 'billed') {
    const now = {
      pending: 'already waits for approval',
      approved: 'already approved',
      revised: 'sent back: make the bill again',
    };
    throw new ConflictError(job.state ? `This bill ${now[job.state]}.` : 'This job is not billed yet.');
  }
  if (!job.isClosed && !closeFirst) throw new ConflictError('The expense filling is not closed yet.');
  const [{ lines }] = await execObjects(sql`
    SELECT COUNT(*) AS lines FROM ExpenseDetails
    WHERE BE_or_SE_No = ${beKey(beNo)} AND BE_or_SE_Date = ${beKey(beDate)} AND isBilled = 1 AND isValid = 1`);
  // old SendToApprove: isBillFinal 1 on the billed, valid lines
  const ok = await inTransaction(
    sql`UPDATE ExpenseDetails SET isBillFinal = 1, updated = ${IST_NOW_TEXT}
      WHERE BE_or_SE_No = ${beKey(beNo)} AND BE_or_SE_Date = ${beKey(beDate)} AND isBilled = 1 AND isValid = 1;`,
    lines,
    job.isClosed ? sql`` : closeExpenseSql(beNo, beDate),
  );
  if (!ok) throw new ConflictError(CHANGED_MEANWHILE);
  clearBillingCache();
  return { lines, closed: !job.isClosed };
}

export async function sendBillForApproval(recordTypeKey, id) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  return sendJob(beNo, beDate);
}

/** Expense Filling "Close expense & send": closes the job's expense filling and sends its bill, in one transaction. */
export async function closeAndSendBill(recordTypeKey, id) {
  const { beNo, beDate } = await shipmentKeys(recordTypeKey, id);
  return sendJob(beNo, beDate, { closeFirst: true });
}

/** Ticked jobs of the list, each on its own (one that cannot go does not stop the others). */
export async function sendBillsForApproval(items) {
  const sent = [];
  const failed = [];
  const unique = [...new Map(items.map((item) => [`${item.recordType}|${item.id}`, item])).values()];
  for (const { recordType, id } of unique) {
    let beNo = null;
    try {
      const keys = await shipmentKeys(recordType, id);
      beNo = keys.beNo;
      await sendJob(keys.beNo, keys.beDate);
      sent.push({ recordType, id, beNo });
    } catch (error) {
      failed.push({ recordType, id, beNo, message: error instanceof ApiError ? error.message : 'Could not be sent' });
    }
  }
  return { sent, failed };
}

// ---------- Bulk marks ----------

/**
 * Old docketSendToBulkSection (Email_Configuration.isBulkBillFilter = 1, only where it was 0, so NULL rows never
 * moved); here every shipment row of the job, NULL too, and only jobs not billed yet. marked false takes the mark off.
 */
export async function setBulkMark(items, marked) {
  const ids = [...new Set(items.map((item) => item.id))];
  const [result] = await execObjects(sql`
    UPDATE e SET isBulkBillFilter = ${marked ? 1 : 0}
    FROM Email_Configuration e
    JOIN Email_Configuration s ON s.BE_Or_SE_No = e.BE_Or_SE_No AND s.BE_Or_SE_Date = e.BE_Or_SE_Date
    WHERE s.Email_Configuration_Id IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )})
      AND NOT EXISTS (SELECT 1 FROM ExpenseDetails x
        WHERE x.BE_or_SE_No = e.BE_Or_SE_No AND x.BE_or_SE_Date = e.BE_Or_SE_Date AND x.isBilled = 1);
    SELECT COUNT(DISTINCT s.BE_Or_SE_No + '|' + s.BE_Or_SE_Date) AS jobs FROM Email_Configuration s
    WHERE s.Email_Configuration_Id IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )}) AND ISNULL(s.isBulkBillFilter, 0) = ${marked ? 1 : 0};`);
  clearBillingCache();
  return { jobs: result?.jobs ?? 0 };
}
