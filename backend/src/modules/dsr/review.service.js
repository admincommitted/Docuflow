import ExcelJS from 'exceljs';
import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { BadRequestError, NotFoundError } from '../../core/http/index.js';
import { isFullAccess } from '../auth/permissions.js';

// Review (open DSRs) and Close DSR (closed DSRs). The old SPs (openDSRReportStatus 9 s, closeDSRReportStatus 7 s) copied
// every row into a temp table; here one paged query + one COUNT with the same WHERE, only the shown columns.
// No e-mail / WhatsApp on a status update (the old API mailed the client).

const execObjects = (query) => db.execute(query, 'objects');

export const EXPORT_LIMIT = 20000;
const IST_NOW = sql`DATEADD(MINUTE, 330, GETUTCDATE())`;
const IST_STAMP = sql`FORMAT(DATEADD(MINUTE, 330, GETUTCDATE()), 'dd-MM-yyyy hh:mm tt')`;

const SEARCH_COLUMNS = {
  job: sql`df.Job_Id`,
  besb: sql`df.boeNo`,
  master: sql`df.MAWB_NO`,
  house: sql`df.HAWB_No`,
  docket: sql`df.trackingId`,
  importer: sql`df.ImporterExporter_Name`,
  agent: sql`df.clientName`,
};

const likeText = (value) => `%${value.replace(/[[%_]/g, '[$&]')}%`;

// old Operation Status: planingStatus NULL / 'Pending' = can be planned, 'Planing' = planned by fieldUserId, 'Out' =
// done (set by the final status step). Only DSRs of the last 6 months could be planned or returned.
const PLANNED = sql`df.planingStatus = 'Planing'`;
const NOT_PLANNED = sql`(df.planingStatus IS NULL OR df.planingStatus = 'Pending')`;
const IN_PLAN_WINDOW = sql`(TRY_CAST(df.boeFilled AS date) >= DATEADD(MONTH, -6, CAST(${IST_NOW} AS date))
  OR df.created >= DATEADD(MONTH, -6, CAST(${IST_NOW} AS date)))`;

const PLANNED_FILTERS = {
  mine: (userId) => sql`${PLANNED} AND df.fieldUserId = ${userId}`,
  others: (userId) => sql`${PLANNED} AND (df.fieldUserId IS NULL OR df.fieldUserId <> ${userId})`,
  none: () => NOT_PLANNED,
};

function whereOf(open, filters, userId) {
  const parts = [open ? sql`df.status = 1` : sql`df.status = 0`];
  const { search, searchIn, createdBy, recordType, clientId, statusStep, from, to, priority, planned } = filters;
  if (search) {
    // a varchar pattern: an nvarchar parameter makes SQL Server convert every row (5x slower on 485k rows)
    const pattern = sql`CAST(${likeText(search)} AS varchar(220))`;
    const columns = searchIn === 'all' ? Object.values(SEARCH_COLUMNS) : [SEARCH_COLUMNS[searchIn]];
    parts.push(
      sql`(${sql.join(
        columns.map((column) => sql`${column} LIKE ${pattern}`),
        sql` OR `,
      )})`,
    );
  }
  // like the old Review: a user's DSRs are the ones they created or last edited
  if (createdBy) {
    const name = sql`CAST(${createdBy} AS varchar(100))`;
    parts.push(sql`(df.created_by = ${name} OR df.updated_by = ${name})`);
  }
  if (recordType) parts.push(sql`df.recordType = CAST(${recordType} AS varchar(10))`);
  if (clientId) parts.push(sql`df.clientId = ${clientId}`);
  if (statusStep != null) parts.push(sql`df.statusCounter = ${statusStep}`);
  if (priority) parts.push(sql`df.isPriorityPlan = 1`);
  if (PLANNED_FILTERS[planned]) parts.push(PLANNED_FILTERS[planned](userId));
  // open: the day the DSR was made; closed: the last change (closing sets it), else the day it was made
  const dateColumn = open ? sql`df.created` : sql`COALESCE(df.updated, df.created)`;
  if (from) parts.push(sql`${dateColumn} >= ${from}`);
  if (to) parts.push(sql`${dateColumn} < DATEADD(DAY, 1, CAST(${to} AS date))`);
  return sql.join(parts, sql` AND `);
}

// releaseDt is free text: yyyy-mm-dd (new) or dd-mm-yyyy (old rows); a blank converts to 1900-01-01, so drop years before 2000
const RELEASE_DATE = sql`(SELECT d FROM (SELECT COALESCE(TRY_CONVERT(date, NULLIF(LTRIM(RTRIM(df.releaseDt)), ''), 23), TRY_CONVERT(date, NULLIF(LTRIM(RTRIM(df.releaseDt)), ''), 105)) AS d) r WHERE d >= '2000-01-01')`;

const ROW_COLUMNS = sql`
  df.id, df.Job_Id AS jobId, df.recordType, df.clientId,
  COALESCE(NULLIF(LTRIM(df.clientName), ''), c.client_name) AS clientName,
  df.ImporterExporter_Name AS importer, df.trackingId, df.MAWB_NO AS mawb, LEFT(df.HAWB_No, 200) AS hawb,
  df.boeNo, df.boeFilled AS boeDate, df.boeStatus, df.statusCounter AS statusStep,
  df.docRecDt, df.checklistSendDate, df.approveDate, df.releaseDt,
  DATEDIFF(DAY, df.created, COALESCE(${RELEASE_DATE}, CASE WHEN df.status = 0 THEN CAST(df.updated AS date) END, CAST(${IST_NOW} AS date))) AS totalDays,
  CONVERT(varchar(16), df.created, 120) AS created, df.created_by AS createdBy,
  CONVERT(varchar(16), df.updated, 120) AS updated, df.updated_by AS updatedBy,
  CAST(ISNULL(df.isPriorityPlan, 0) AS bit) AS isPriority, RIGHT(df.currStatus, 400) AS historyTail,
  CASE WHEN ${PLANNED} THEN df.fieldUserId END AS plannedById,
  CASE WHEN ${PLANNED} THEN COALESCE(pu.user_name, 'User ' + CAST(df.fieldUserId AS varchar(12))) END AS plannedBy,
  CAST(CASE WHEN df.status = 1 AND ${IN_PLAN_WINDOW} THEN 1 ELSE 0 END AS bit) AS inPlanWindow`;

const ROW_FROM = sql`dsrForm df LEFT JOIN clients c ON c.client_id = df.clientId
  LEFT JOIN users pu ON pu.user_id = df.fieldUserId`;

const STAMP_AT_END = /(\d{2}-\d{2}-\d{4} \d{1,2}:\d{2} ?[AP]M)$/i;
const UPDATED_BY = /\(Up\. By ([^)]*)\)\s*$/i;

/** "Text (Up. By X) 12-12-2026 11:51 AM" -> { text, by, at } */
function parseEntry(entry) {
  const at = entry.match(STAMP_AT_END)?.[1] || '';
  const rest = at ? entry.slice(0, -at.length).trim() : entry;
  const by = rest.match(UPDATED_BY)?.[1] || '';
  return { text: by ? rest.replace(UPDATED_BY, '').trim() : rest, by, at };
}

const historyEntries = (history) =>
  String(history || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

function shapeRow({ historyTail, ...row }) {
  const entries = historyEntries(historyTail);
  return {
    ...row,
    id: Number(row.id),
    isPriority: Boolean(row.isPriority),
    inPlanWindow: Boolean(row.inPlanWindow),
    lastUpdate: entries.length ? parseEntry(entries[entries.length - 1]) : null,
  };
}

// a text search cannot use an index (LIKE '%x%'), so it is counted only up to this many ("1000+")
const SEARCH_COUNT_LIMIT = 1000;

export async function listDsr(open, filters, userId) {
  const { page, pageSize } = filters;
  const where = whereOf(open, filters, userId);
  const countSql = filters.search
    ? sql`SELECT COUNT(*) AS total FROM (SELECT TOP (${sql.raw(String(SEARCH_COUNT_LIMIT + 1))}) 1 AS hit
        FROM dsrForm df WHERE ${where}) found`
    : sql`SELECT COUNT(*) AS total FROM dsrForm df WHERE ${where}`;
  const [rows, [{ total }]] = await Promise.all([
    execObjects(sql`
      SELECT ${ROW_COLUMNS}
      FROM ${ROW_FROM}
      WHERE ${where}
      ORDER BY df.id DESC
      OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`),
    execObjects(countSql),
  ]);
  const totalCapped = Boolean(filters.search) && total > SEARCH_COUNT_LIMIT;
  return { rows: rows.map(shapeRow), total, totalCapped, page, pageSize };
}

const EXCEL_COLUMNS = {
  open: [
    ['Job Id', 'jobId', 12],
    ['Party', 'clientName', 30],
    ['Importer / exporter', 'importer', 30],
    ['BE / SB No', 'boeNo', 12],
    ['BE / SB date', 'boeDate', 12],
    ['Step', 'statusStep', 6],
    ['Current status', 'boeStatus', 40],
    ['Last update', (row) => row.lastUpdate?.text, 40],
    ['Last update by', (row) => row.lastUpdate?.by, 18],
    ['Last update on', (row) => row.lastUpdate?.at, 20],
    ['Total days', 'totalDays', 10],
    ['Priority', (row) => (row.isPriority ? 'Yes' : ''), 8],
    ['Planned by', 'plannedBy', 18],
    ['Docket', 'trackingId', 14],
    ['MAWB', 'mawb', 16],
    ['HAWB', 'hawb', 16],
    ['Docs received', 'docRecDt', 12],
    ['Checklist sent', 'checklistSendDate', 12],
    ['Approval', 'approveDate', 12],
    ['Release', 'releaseDt', 12],
    ['Record type', 'recordType', 10],
    ['Created by', 'createdBy', 18],
    ['Created on', 'created', 17],
    ['Updated by', 'updatedBy', 18],
    ['Updated on', 'updated', 17],
  ],
  closed: [
    ['Job Id', 'jobId', 12],
    ['Party', 'clientName', 30],
    ['Importer / exporter', 'importer', 30],
    ['BE / SB No', 'boeNo', 12],
    ['BE / SB date', 'boeDate', 12],
    ['Final status', 'boeStatus', 40],
    ['Release', 'releaseDt', 12],
    ['Total days', 'totalDays', 10],
    ['Closed / updated by', (row) => row.updatedBy || row.createdBy, 18],
    ['Closed / updated on', (row) => row.updated || row.created, 17],
    ['Docket', 'trackingId', 14],
    ['MAWB', 'mawb', 16],
    ['HAWB', 'hawb', 16],
    ['Record type', 'recordType', 10],
  ],
};

/** Every row the filters find (up to EXPORT_LIMIT), as an .xlsx buffer. */
export async function exportDsr(open, filters, userId) {
  const rows = await execObjects(sql`
    SELECT TOP (${EXPORT_LIMIT + 1}) ${ROW_COLUMNS}
    FROM ${ROW_FROM}
    WHERE ${whereOf(open, filters, userId)}
    ORDER BY df.id DESC`);
  const capped = rows.length > EXPORT_LIMIT;
  const shown = rows.slice(0, EXPORT_LIMIT).map(shapeRow);
  const columns = EXCEL_COLUMNS[open ? 'open' : 'closed'];

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(open ? 'Open DSR' : 'Closed DSR');
  sheet.columns = columns.map(([header, , width]) => ({ header, width }));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (const row of shown) {
    sheet.addRow(columns.map(([, value]) => (typeof value === 'function' ? value(row) : row[value]) ?? ''));
  }
  if (capped) {
    sheet.addRow([]);
    sheet.addRow([
      `Only the first ${EXPORT_LIMIT.toLocaleString('en-IN')} rows are in this file. Narrow the filters.`,
    ]).font = { bold: true, color: { argb: 'FFC00000' } };
  }
  return { buffer: await workbook.xlsx.writeBuffer(), count: shown.length, capped };
}

const DURATION_START = ['document filled in custom', 'documents received'];
const DURATION_END = {
  Import: 'goods / shipment are handed over to transporter in intact condition',
  Export: 'leo issue by custom authority',
};

const stampToDate = (at) => {
  const match = /^(\d{2})-(\d{2})-(\d{4}) (\d{1,2}):(\d{2}) ?([AP]M)$/i.exec(at || '');
  if (!match) return null;
  const [, day, month, year, hour, minute, half] = match;
  const hours = (Number(hour) % 12) + (half.toUpperCase() === 'PM' ? 12 : 0);
  return Date.UTC(Number(year), Number(month) - 1, Number(day), hours, Number(minute));
};

/** The old modal's red line: documents in -> handed over (Import) / LEO (Export). Unreadable dates are skipped. */
function durationOf(entries, recordType) {
  const endText = DURATION_END[recordType] || DURATION_END.Import;
  const start = entries.find((entry) => DURATION_START.some((text) => entry.text.toLowerCase().includes(text)));
  const end = entries.find((entry) => entry.text.toLowerCase().includes(endText));
  const from = stampToDate(start?.at);
  const to = stampToDate(end?.at);
  if (from == null || to == null || to < from) return null;
  const minutes = Math.round((to - from) / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return {
    text: `Handover / release duration: ${days} days ${hours} hours ${minutes % 60} minutes`,
    from: start.at,
    to: end.at,
  };
}

async function dsrRow(id) {
  const [row] = await execObjects(sql`
    SELECT df.id, df.Job_Id AS jobId, df.boeNo, df.boeFilled AS boeDate, df.ImporterExporter_Name AS importer,
      df.recordType, df.statusCounter AS statusStep, CAST(ISNULL(df.isPriorityPlan, 0) AS bit) AS isPriority,
      df.currStatus AS history, df.boeStatus, df.releaseDt, CAST(df.status AS int) AS status
    FROM dsrForm df WHERE df.id = ${id}`);
  if (!row) throw new NotFoundError('DSR not found');
  return row;
}

export async function historyOf(id) {
  const row = await dsrRow(id);
  const entries = historyEntries(row.history).map(parseEntry);
  const duration = durationOf(entries, row.recordType);
  return {
    ...row,
    id: Number(row.id),
    isPriority: Boolean(row.isPriority),
    isOpen: row.status === 1,
    entries,
    durationText: duration?.text || null,
    duration,
  };
}

const noCommas = (value) => String(value || '').replace(/,/g, ';');

export async function updateStatus(id, { statusStep: pickedStep, otherStatus, text, isPriority, allowBack }, userName) {
  const row = await dsrRow(id);
  if (row.status !== 1) throw new BadRequestError('This DSR is closed. Reopen it before updating the status.');
  const current = row.statusStep ?? 0;
  // "Other": a status written by hand keeps the DSR on its step
  const statusStep = otherStatus ? current : pickedStep;
  if (!otherStatus) {
    const [step] = await execObjects(sql`
      SELECT TOP 1 statusStep FROM statusSegment
      WHERE statusStep = ${statusStep} AND (${row.recordType} IS NULL OR recordType = ${row.recordType})`);
    if (!step) throw new BadRequestError(`Status step ${statusStep} does not exist for ${row.recordType || 'this DSR'}`);
    if (statusStep < current && !allowBack) {
      throw new BadRequestError(`The DSR is at step ${current}. Tick "allow going back" to set an earlier step.`);
    }
  }
  // the history is one comma separated text, so a comma would split the line
  const said = otherStatus ? `${noCommas(otherStatus).trim()}: ${noCommas(text).trim()}` : noCommas(text).trim();
  const description = `${said} (Up. By ${noCommas(userName)})`;
  const [result] = await execObjects(sql`
    BEGIN TRY
      DECLARE @rows INT;
      EXEC UpdateDSRStatus @id = ${id}, @Description = ${description}, @statusCounter = ${statusStep},
        @isPriorityPlan = ${isPriority}, @RowsAffected = @rows OUTPUT;
      UPDATE dsrForm SET updated = ${IST_NOW}, updated_by = ${userName} WHERE id = ${id};
      SELECT @rows AS rowsAffected;
    END TRY
    BEGIN CATCH
      THROW;
    END CATCH`);
  return { rowsAffected: result?.rowsAffected ?? 0 };
}

const appendHistory = (line) => sql`
  currStatus = CASE WHEN NULLIF(LTRIM(RTRIM(ISNULL(currStatus, ''))), '') IS NULL THEN ${line} + ' ' + ${IST_STAMP}
    ELSE currStatus + ', ' + ${line} + ' ' + ${IST_STAMP} END`;

/** Old Final Close (dsrForm_Close_By_Id: status = 0 only) + a history line and updated / updated_by as the trail. */
export async function closeDsr(id, { force }, userName) {
  const row = await dsrRow(id);
  if (row.status !== 1) throw new BadRequestError('This DSR is already closed');
  if (!row.releaseDt?.trim() && !force) {
    return { closed: false, warning: 'The release date is empty. Close this DSR anyway?' };
  }
  await execObjects(sql`
    BEGIN TRY
      BEGIN TRANSACTION;
      EXEC dsrForm_Close_By_Id @id = ${id};
      UPDATE dsrForm SET ${appendHistory(`DSR closed (Up. By ${noCommas(userName)})`)},
        updated = ${IST_NOW}, updated_by = ${userName}
      WHERE id = ${id};
      COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
      IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
      THROW;
    END CATCH`);
  return { closed: true };
}

/** New: the old app could not reopen a closed DSR. */
export async function reopenDsr(id, userName) {
  const row = await dsrRow(id);
  if (row.status === 1) throw new BadRequestError('This DSR is already open');
  await execObjects(sql`
    UPDATE dsrForm SET status = 1, ${appendHistory(`DSR reopened (Up. By ${noCommas(userName)})`)},
      updated = ${IST_NOW}, updated_by = ${userName}
    WHERE id = ${id}`);
  return { reopened: true };
}

const idList = (ids) =>
  sql.join(
    ids.map((value) => sql`${value}`),
    sql`, `,
  );

/**
 * Old setOperationStatusDsrToPlaning / returnOperationStatusDsrFromPlaning (one UPDATE per id, in one transaction), as
 * one UPDATE with the guards in its WHERE: when any ticked row may not change, nothing changes.
 */
async function changePlanning(ids, setColumns, guard, refusal) {
  const [result] = await execObjects(sql`
    BEGIN TRY
      BEGIN TRANSACTION;
      UPDATE df SET ${setColumns}
      FROM dsrForm df
      WHERE df.id IN (${idList(ids)}) AND df.status = 1 AND ${IN_PLAN_WINDOW} AND ${guard};
      DECLARE @changed INT = @@ROWCOUNT;
      IF @changed <> ${ids.length} ROLLBACK TRANSACTION; ELSE COMMIT TRANSACTION;
      SELECT @changed AS changed;
    END TRY
    BEGIN CATCH
      IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
      THROW;
    END CATCH`);
  if (result?.changed !== ids.length) {
    const blocked = ids.length - (result?.changed ?? 0);
    throw new BadRequestError(`${refusal} (${blocked} of ${ids.length} ticked rows). Nothing was changed.`);
  }
  return { count: ids.length };
}

/** The ticked rows go to the user's planning basket (old "Submit for planning"). */
export function planDsr(ids, user) {
  return changePlanning(
    ids,
    sql`fieldUserId = ${user.id}, sendToPlaningDt = ${IST_NOW}, planingStatus = 'Planing'`,
    NOT_PLANNED,
    'Only open DSRs of the last 6 months that are not planned yet can be planned',
  );
}

/** Old "Return": back to 'Pending' (fieldUserId stays, as before). Only your own rows, unless ADMIN / DIRECTOR. */
export function returnDsr(ids, user) {
  const anyone = isFullAccess({ designation: '', accessRole: (user.roles || []).join(',') });
  return changePlanning(
    ids,
    sql`planingStatus = 'Pending', sendToPendingPlanDt = ${IST_NOW}`,
    anyone ? PLANNED : sql`${PLANNED} AND df.fieldUserId = ${user.id}`,
    anyone
      ? 'Only planned open DSRs of the last 6 months can be returned'
      : 'Only DSRs you planned (open, last 6 months) can be returned',
  );
}
