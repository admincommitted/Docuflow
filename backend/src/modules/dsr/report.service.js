import ExcelJS from 'exceljs';
import { and, asc, count, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { clients, dsrForm, dsrReportColumns, dsrReportName } from '../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/http/index.js';
import { istNow, stamp, upper } from '../masters/common.js';
import { formatValue, historyEntries, reportColumn } from './reportColumns.js';

// DSR Report (old /DSR/DsrReportNew "DSR Report Designer"): one column layout per agent in DSR_ReportName +
// DSR_Report_Columns (same rows the old app reads), run on the server from the column whitelist.

export const OPEN_LIMIT = 2000;

const layoutColumns = {
  id: dsrReportName.dsrReportNameId,
  name: dsrReportName.dsrReportNameName,
  active: dsrReportName.isactive,
  created: dsrReportName.created,
  createdBy: dsrReportName.createdBy,
  updated: dsrReportName.updated,
  updatedBy: dsrReportName.updatedBy,
};

const toLayout = ({ created, updated, active, ...row }) => ({
  ...row,
  active: active !== false,
  created: stamp(created),
  updated: stamp(updated),
});

/** Every saved layout with its column count: active first, then by name. */
export async function listLayouts() {
  const rows = await db
    .select({ ...layoutColumns, columnCount: count(dsrReportColumns.dsrReportColumnsId) })
    .from(dsrReportName)
    .leftJoin(dsrReportColumns, eq(dsrReportColumns.dsrReportNameId, dsrReportName.dsrReportNameId))
    .groupBy(...Object.values(layoutColumns))
    .orderBy(desc(sql`ISNULL(${dsrReportName.isactive}, 1)`), asc(dsrReportName.dsrReportNameName));
  return rows.map(toLayout);
}

async function findLayout(id) {
  const [row] = await db.select(layoutColumns).from(dsrReportName).where(eq(dsrReportName.dsrReportNameId, id));
  if (!row) throw new NotFoundError('Report layout not found');
  return row;
}

/** Layout + its columns in saved (identity) order; a column no longer offered is marked available: false. */
export async function getLayout(id) {
  const layout = await findLayout(id);
  const saved = await db
    .select({ name: dsrReportColumns.columnName })
    .from(dsrReportColumns)
    .where(eq(dsrReportColumns.dsrReportNameId, id))
    .orderBy(asc(dsrReportColumns.dsrReportColumnsId));
  const columns = saved.map(({ name }) => {
    const known = reportColumn(name);
    return known
      ? { name: known.name, label: known.label, group: known.group, available: true }
      : { name, label: name, group: null, available: false };
  });
  const [client] = await matchingClients(layout.name);
  return { ...toLayout(layout), clientId: client?.id ?? null, columns };
}

const matchingClients = (name) => db.select({ id: clients.clientId }).from(clients).where(eq(clients.clientName, name));

/** Physical names -> catalogue entries, in order, without repeats. Unknown names: 400. */
function checkColumns(names) {
  const seen = new Set();
  const picked = [];
  const unknown = [];
  for (const name of names) {
    const column = reportColumn(name);
    if (!column) unknown.push(name);
    else if (!seen.has(column.name)) {
      seen.add(column.name);
      picked.push(column);
    }
  }
  if (unknown.length) throw new BadRequestError(`Not a report column: ${unknown.join(', ')}`);
  if (!picked.length) throw new BadRequestError('Pick at least one column');
  return picked;
}

async function agentName({ clientId, agentName }) {
  if (clientId) {
    const [client] = await db.select({ name: clients.clientName }).from(clients).where(eq(clients.clientId, clientId));
    if (!client?.name) throw new NotFoundError('Agent not found');
    return upper(client.name);
  }
  const name = upper(agentName);
  if (!name) throw new BadRequestError('Pick the agent');
  return name;
}

// one row per column, inserted one by one so the identity order is the column order (the old app reads it so)
async function insertColumns(tx, layoutId, columns, userName, now) {
  for (const column of columns) {
    await tx.insert(dsrReportColumns).values({
      dsrReportNameId: layoutId,
      columnName: column.name,
      created: now,
      createdBy: userName,
      updated: now,
      updatedBy: userName,
      isactive: true,
    });
  }
}

/** One layout per agent (DSR_ReportName_Name = agent name upper case); returns the new id. */
export async function createLayout(input, userName) {
  const name = await agentName(input);
  const columns = checkColumns(input.columns);
  const [twin] = await db
    .select({ id: dsrReportName.dsrReportNameId })
    .from(dsrReportName)
    .where(eq(dsrReportName.dsrReportNameName, name));
  if (twin) throw new ConflictError(`${name} already has a report layout: open it and update it`, { details: twin });
  const now = istNow();
  return db.transaction(async (tx) => {
    // Created / CreatedBy filled properly (the old SPs saved '' and a 1900 date)
    const [created] = await tx.insert(dsrReportName).output({ id: dsrReportName.dsrReportNameId }).values({
      dsrReportNameName: name,
      created: now,
      createdBy: userName,
      updated: now,
      updatedBy: userName,
      isactive: true,
    });
    await insertColumns(tx, created.id, columns, userName, now);
    return created.id;
  });
}

/** New column list (old usp_Update_DSR_Name: delete the layout's columns, insert again) and / or active flag. */
export async function updateLayout(id, input, userName) {
  await findLayout(id);
  const columns = input.columns ? checkColumns(input.columns) : null;
  const now = istNow();
  await db.transaction(async (tx) => {
    await tx
      .update(dsrReportName)
      .set({ updated: now, updatedBy: userName, ...(input.active !== undefined && { isactive: input.active }) })
      .where(eq(dsrReportName.dsrReportNameId, id));
    if (columns) {
      await tx.delete(dsrReportColumns).where(eq(dsrReportColumns.dsrReportNameId, id));
      await insertColumns(tx, id, columns, userName, now);
    }
  });
}

// ---------- Running a report ----------

function agentFilter(name, clientIds) {
  const byName = eq(dsrForm.clientName, name);
  return clientIds.length ? or(byName, inArray(dsrForm.clientId, clientIds)) : byName;
}

const rowSelection = (columns) => ({
  __id: dsrForm.id,
  __name: dsrForm.clientName,
  __clientId: dsrForm.clientId,
  ...Object.fromEntries(columns.map((column) => [column.name, column.column])),
});

const toRow = (columns) => (row) => ({
  __id: row.__id,
  ...Object.fromEntries(columns.map((column) => [column.name, formatValue(column.format, row[column.name])])),
});

function matchCounts(rows, name, clientIds) {
  const target = name.toLowerCase();
  const counts = { byName: 0, byClientId: 0, both: 0 };
  for (const row of rows) {
    const nameHit =
      String(row.__name ?? '')
        .trim()
        .toLowerCase() === target;
    const idHit = clientIds.includes(row.__clientId);
    if (nameHit && idHit) counts.both += 1;
    else if (nameHit) counts.byName += 1;
    else if (idHit) counts.byClientId += 1;
  }
  return counts;
}

/**
 * Open shipments of the agent (all, newest first, at most OPEN_LIMIT) and its last `closedLimit` closed ones.
 * Old page: clientName = report name only. Also matched here: dsrForm.clientId of the agent(s) with that exact name,
 * as most rows made from ICEGATE mails carry the client id but no clientName.
 */
export async function runReport(name, columnNames, closedLimit) {
  const columns = columnNames.map(reportColumn).filter(Boolean);
  if (!columns.length) throw new BadRequestError('This layout has no column that can be shown');
  const clientIds = (await matchingClients(name)).map((client) => client.id);
  const where = agentFilter(name, clientIds);
  const selection = rowSelection(columns);
  const started = Date.now();
  const [openRows, closedRows] = await Promise.all([
    db
      .select(selection)
      .top(OPEN_LIMIT + 1)
      .from(dsrForm)
      .where(and(sql`${dsrForm.status} = 1`, where))
      .orderBy(desc(dsrForm.id)),
    db
      .select(selection)
      .top(closedLimit)
      .from(dsrForm)
      .where(and(sql`${dsrForm.status} = 0`, where))
      .orderBy(desc(dsrForm.id)),
  ]);
  const capped = openRows.length > OPEN_LIMIT;
  let openTotal = openRows.length;
  if (capped) {
    const [{ total }] = await db
      .select({ total: count() })
      .from(dsrForm)
      .where(and(sql`${dsrForm.status} = 1`, where));
    openTotal = total;
  }
  const open = capped ? openRows.slice(0, OPEN_LIMIT) : openRows;
  return {
    name,
    columns: columns.map(({ name: column, label, format }) => ({ name: column, label, format })),
    open: { rows: open.map(toRow(columns)), total: openTotal, capped },
    closed: { rows: closedRows.map(toRow(columns)), limit: closedLimit },
    match: {
      clientName: name,
      clientIds,
      open: matchCounts(open, name, clientIds),
      closed: matchCounts(closedRows, name, clientIds),
    },
    ms: Date.now() - started,
  };
}

export async function runLayout(id, closedLimit) {
  const layout = await getLayout(id);
  const columns = layout.columns.filter((column) => column.available).map((column) => column.name);
  const report = await runReport(layout.name, columns, closedLimit);
  return { ...report, skipped: layout.columns.filter((column) => !column.available).map((column) => column.name) };
}

/** A layout not saved yet: the asked columns for one agent. */
export async function previewReport({ clientId, agentName: name, columns }, closedLimit) {
  const agent = await agentName({ clientId, agentName: name });
  return runReport(
    agent,
    checkColumns(columns).map((column) => column.name),
    closedLimit,
  );
}

// ---------- Excel (old "Both Report": 2 sheets, built in the browser there) ----------

const OPEN_FILL = 'FFD4EBF2';
const CLOSED_FILL = 'FFADE6BB';
const STRIPE_FILL = 'FFEFEFEF';
const THIN = { style: 'thin', color: { argb: 'FF9E9E9E' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

function addSheet(workbook, sheetName, title, colour, report, rows, historyWidth) {
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 2 }] });
  const headers = ['SN', ...report.columns.map((column) => column.label)];
  sheet.mergeCells(1, 1, 1, headers.length);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { size: 16, bold: true };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  titleCell.fill = fill(colour);
  sheet.getRow(1).height = 28;

  const header = sheet.getRow(2);
  header.values = headers;
  header.eachCell((cell) => {
    cell.font = { bold: true, size: 11 };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = BORDER;
    cell.fill = fill(colour);
  });

  const widths = headers.map((text) => Math.min(Math.max(text.length + 2, 6), 40));
  rows.forEach((row, index) => {
    const values = [
      index + 1,
      ...report.columns.map((column) =>
        column.format === 'history' ? historyEntries(row[column.name]).join('\n') : row[column.name],
      ),
    ];
    const line = sheet.addRow(values);
    line.eachCell({ includeEmpty: true }, (cell) => {
      cell.alignment = { vertical: 'top', wrapText: true };
      cell.border = BORDER;
      if (index % 2) cell.fill = fill(STRIPE_FILL);
    });
    values.forEach((value, column) => {
      const longest = Math.max(
        ...String(value ?? '')
          .split('\n')
          .map((part) => part.length),
      );
      widths[column] = Math.min(Math.max(widths[column], longest + 2), 45);
    });
  });
  report.columns.forEach((column, index) => {
    if (column.format === 'history') widths[index + 1] = historyWidth;
  });
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
}

/** -> { buffer, fileName } with sheets "Current Open" and "Latest Close" (the old file's layout and colours). */
export async function layoutExcel(id, closedLimit) {
  const report = await runLayout(id, closedLimit);
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();
  addSheet(
    workbook,
    'Current Open',
    `Current Open Shipment For (${report.name})`,
    OPEN_FILL,
    report,
    report.open.rows,
    80,
  );
  addSheet(
    workbook,
    'Latest Close',
    `Latest Close Shipments For (${report.name})`,
    CLOSED_FILL,
    report,
    report.closed.rows,
    50,
  );
  const safeName = report.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'DSR';
  return { buffer: Buffer.from(await workbook.xlsx.writeBuffer()), fileName: `${safeName}_DSR.xlsx` };
}
