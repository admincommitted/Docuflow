import fs from 'node:fs';
import { randomInt } from 'node:crypto';
import ExcelJS from 'exceljs';
import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import { BE_DATE, likeText } from '../../approvals/approvals.sql.js';
import { consoleFacts, consoleOf } from '../expense/expense.console.js';
import { physicalPathOf, saveUpload } from '../operation/operation.files.js';

// Console (break bulk) register: old consoleShipment/consoleBEOForm, currentConsoleShipment, closedConsoleShipment and
// consoleBreakBulkReport, as the Console tab of Import Operation. Text dates 'dd-mm-yyyy' (India time) as the old app.

const execObjects = (query) => db.execute(query, 'objects');
const CONSOLE_TODAY_TEXT = sql`CONVERT(varchar(10), DATEADD(MINUTE, 330, GETUTCDATE()), 105)`;
const EXPORT_LIMIT = 20000;
const NUMBER_TRIES = 25;

// new console documents: no Email_Configuration id (the old pages put the console id there, which is also a job id)
export const consoleDocsMarker = (id) => `CONSOLE-${id}`;

const toOldDate = (isoDate) => (isoDate ? isoDate.split('-').reverse().join('-') : null);
const istToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);

function listWhere({ status, from, to, search }) {
  const parts = [sql`c.isActive = 1`, status === 'released' ? sql`c.isClose = 1` : sql`ISNULL(c.isClose, 0) = 0`];
  if (from) parts.push(sql`${BE_DATE(sql`c.shipmentDate`)} >= ${from}`);
  if (to) parts.push(sql`${BE_DATE(sql`c.shipmentDate`)} <= ${to}`);
  if (search) {
    const pattern = likeText(search);
    const columns = ['shipmentNo', 'docketNo', 'clientName', 'subClientName', 'MAWB_No', 'HAWB_No'];
    parts.push(
      sql`(${sql.join(
        columns.map((column) => sql`c.${sql.raw(column)} LIKE ${pattern}`),
        sql` OR `,
      )})`,
    );
  }
  return sql.join(parts, sql` AND `);
}

// its lines (same no + date): how many and their total
const LINES_APPLY = sql`
  OUTER APPLY (
    SELECT COUNT(*) AS lineCount, SUM(TRY_CONVERT(decimal(18, 2), ce.amount)) AS lineTotal,
      SUM(CASE WHEN ce.status = 1 THEN 1 ELSE 0 END) AS savedCount
    FROM consoleExpenseDetail ce
    WHERE ce.shipmentNo = c.shipmentNo AND ce.shipmentDate = c.shipmentDate
  ) l`;

const toRow = (row) => ({
  ...consoleFacts(row),
  lineCount: row.lineCount ?? 0,
  savedCount: row.savedCount ?? 0,
  total: row.lineTotal == null ? 0 : Number(row.lineTotal),
  hasExpense: Boolean(row.lineCount) || row.isExpenseFilled === true,
});

// old console documents: ShippingDocs.Email_Configuration_Id = console id AND BE_or_SE_No = its shipment no. ShippingDocs
// has only its primary key: the database reads the rows of these ids (one cheap IN list) and the pairs are matched here,
// as SQL compares text (case and trailing spaces ignored).
const sameNo = (stored, beNo) =>
  stored != null && beNo != null && stored.replace(/ +$/, '').toUpperCase() === beNo.replace(/ +$/, '').toUpperCase();

const docsOfSql = (rows) => {
  const ids = rows.map((row) => sql`${row.id}`);
  const markers = rows.map((row) => sql`CAST(${consoleDocsMarker(row.id)} AS varchar(100))`);
  return sql`
    sd.Email_Configuration_Id IN (${sql.join(ids, sql`, `)})
    OR (sd.Email_Configuration_Id IS NULL AND sd.BE_or_SE_No IN (${sql.join(markers, sql`, `)}))`;
};

/** Whether a ShippingDocs row (shipmentId, beNo) is a document of this console. */
const isDocOf = (row, doc) =>
  doc.shipmentId == null
    ? sameNo(doc.beNo, consoleDocsMarker(row.id))
    : Number(doc.shipmentId) === row.id && sameNo(doc.beNo, row.beNo);

async function docCounts(rows) {
  if (!rows.length) return new Map();
  const counts = await execObjects(sql`
    SELECT sd.Email_Configuration_Id AS shipmentId, sd.BE_or_SE_No AS beNo, COUNT(*) AS n
    FROM ShippingDocs sd WHERE ${docsOfSql(rows)}
    GROUP BY sd.Email_Configuration_Id, sd.BE_or_SE_No`);
  const byConsole = new Map();
  for (const row of rows) {
    byConsole.set(
      row.id,
      counts.filter((count) => isDocOf(row, count)).reduce((sum, count) => sum + count.n, 0),
    );
  }
  return byConsole;
}

export async function listConsoles(query) {
  const where = listWhere(query);
  const { page, pageSize } = query;
  const [rows, [{ total }]] = await Promise.all([
    execObjects(sql`
      SELECT c.*, l.lineCount, l.lineTotal, l.savedCount FROM consoleShipment c ${LINES_APPLY}
      WHERE ${where}
      ORDER BY c.id DESC
      OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`),
    execObjects(sql`SELECT COUNT(*) AS total FROM consoleShipment c WHERE ${where}`),
  ]);
  const shaped = rows.map(toRow);
  const docs = await docCounts(shaped);
  return { rows: shaped.map((row) => ({ ...row, docCount: docs.get(row.id) || 0 })), total, page, pageSize };
}

export async function consoleById(id) {
  const [row] = await execObjects(sql`
    SELECT c.*, l.lineCount, l.lineTotal, l.savedCount FROM consoleShipment c ${LINES_APPLY} WHERE c.id = ${id}`);
  if (!row) throw new NotFoundError('Console not found.');
  return toRow(row);
}

async function partyName(clientId) {
  const [client] = await execObjects(
    sql`SELECT client_name AS clientName FROM clients WHERE client_id = ${clientId} AND status = '1'`,
  );
  const name = client?.clientName?.trim();
  if (!name || /^select /i.test(name)) throw new BadRequestError('Pick the party');
  return name.slice(0, 200);
}

/** MAWB (+ HAWB) that is also a BE job or another console: a warning only, the old page never checked. */
export async function duplicateWarnings(body, exceptId = null) {
  const mawb = sql`CAST(${body.mawbNo} AS varchar(100))`;
  const hawb = body.hawbNo ? sql`AND e.HAWB_No = CAST(${body.hawbNo} AS varchar(100))` : sql``;
  const consoleHawb = body.hawbNo ? sql`AND c.HAWB_No = CAST(${body.hawbNo} AS varchar(200))` : sql``;
  const [jobs, consoles] = await Promise.all([
    execObjects(sql`
      SELECT TOP 3 e.BE_Or_SE_No AS beNo, e.BE_Or_SE_Date AS beDate FROM Email_Configuration e
      WHERE e.Record_Type = 'Import' AND e.MAWB_NO = ${mawb} ${hawb} ORDER BY e.Email_Configuration_Id DESC`),
    execObjects(sql`
      SELECT TOP 3 c.shipmentNo, c.shipmentDate FROM consoleShipment c
      WHERE c.MAWB_No = CAST(${body.mawbNo} AS varchar(200)) ${consoleHawb}
        AND c.isActive = 1 ${exceptId ? sql`AND c.id <> ${exceptId}` : sql``}
      ORDER BY c.id DESC`),
  ]);
  const what = body.hawbNo ? `MAWB ${body.mawbNo} / HAWB ${body.hawbNo}` : `MAWB ${body.mawbNo}`;
  return [
    ...jobs.map((job) => `${what} is also BE ${job.beNo} (${job.beDate}).`),
    ...consoles.map((other) => `${what} is also console ${other.shipmentNo} (${other.shipmentDate}).`),
  ];
}

const columnValues = (body, clientName) => ({
  docketNo: body.docketNo,
  clientName,
  subClientName: body.subClientName,
  origin: body.origin,
  destination: body.destination,
  MAWB_No: body.mawbNo,
  HAWB_No: body.hawbNo,
  quantity_HAWB: body.quantityHawb,
  flight_No: body.flightNo,
  flight_Date: toOldDate(body.flightDate),
  IGM_No: body.igmNo,
  IGM_Date: toOldDate(body.igmDate),
  charableWT: body.chargableWT,
  containerType: body.containerType,
  containerSize: body.containerSize,
  nosOfContainer: body.nosOfContainer,
  containerNo: body.containerNo,
});

/**
 * The shipment no is made here (old page: a random 7 digits the user could change): 7 digits, never one a console
 * or a BE / SB already has.
 */
export async function createConsole(body, userName) {
  const shipmentDate = body.shipmentDate || istToday();
  if (shipmentDate > istToday()) throw new BadRequestError('Shipment date cannot be in the future');
  const values = columnValues(body, await partyName(body.clientId));
  const warnings = await duplicateWarnings(body);
  const names = Object.keys(values).map((name) => sql.raw(name));
  for (let attempt = 0; attempt < NUMBER_TRIES; attempt += 1) {
    const shipmentNo = String(randomInt(1000000, 10000000));
    const number = sql`CAST(${shipmentNo} AS varchar(100))`;
    const [created] = await execObjects(sql`
      INSERT INTO consoleShipment (shipmentNo, shipmentDate, record_type, createdBy, created, isActive,
        ${sql.join(names, sql`, `)})
      OUTPUT INSERTED.id
      SELECT ${number}, ${toOldDate(shipmentDate)}, 'Import', ${userName}, ${CONSOLE_TODAY_TEXT}, 1,
        ${sql.join(
          Object.values(values).map((value) => sql`${value}`),
          sql`, `,
        )}
      WHERE NOT EXISTS (SELECT 1 FROM consoleShipment WITH (UPDLOCK, HOLDLOCK) WHERE shipmentNo = ${number})
        AND NOT EXISTS (SELECT 1 FROM Email_Configuration WHERE BE_Or_SE_No = ${number})`);
    if (created) return { console: await consoleById(Number(created.id)), warnings };
  }
  throw new ConflictError('A new shipment no could not be made. Please try again.');
}

/** Shipment no and date stay: the lines are joined on them. */
export async function updateConsole(id, body, userName) {
  const current = await consoleOf(id);
  if (current.isClose === true) throw new ConflictError('This console is released. Open it again to change it.');
  const values = columnValues(body, await partyName(body.clientId));
  const warnings = await duplicateWarnings(body, id);
  const assignments = Object.entries(values).map(([name, value]) => sql`${sql.raw(name)} = ${value}`);
  await execObjects(sql`
    UPDATE consoleShipment SET ${sql.join(assignments, sql`, `)}, updatedBy = ${userName}, updated = ${CONSOLE_TODAY_TEXT}
    WHERE id = ${id}`);
  return { console: await consoleById(id), warnings };
}

// ---------- documents ----------

async function docsOf(id) {
  const row = consoleFacts(await consoleOf(id));
  const docs = await execObjects(sql`
    SELECT sd.docsId, sd.Docs_Name AS name, sd.Docs_Url AS path, CONVERT(varchar(16), sd.Created, 120) AS created,
      CASE WHEN sd.Email_Configuration_Id IS NULL THEN 0 ELSE 1 END AS isOld,
      sd.Email_Configuration_Id AS shipmentId, sd.BE_or_SE_No AS beNo
    FROM ShippingDocs sd WHERE ${docsOfSql([row])}
    ORDER BY sd.docsId`);
  return docs.filter((doc) => isDocOf(row, doc));
}

export async function listDocs(id) {
  const docs = await docsOf(id);
  return docs.map((doc) => ({
    docsId: Number(doc.docsId),
    name: doc.name,
    created: doc.created,
    isOld: doc.isOld === 1,
    exists: Boolean(physicalPathOf(doc.path) && fs.existsSync(physicalPathOf(doc.path))),
  }));
}

export async function uploadDocs(id, files, userName) {
  if (!files?.length) throw new BadRequestError('Choose at least one file');
  const row = await consoleOf(id);
  const saved = [];
  for (const file of files) {
    const { name, storedPath } = await saveUpload('ShippingDocs', file);
    await execObjects(sql`
      INSERT INTO ShippingDocs (BE_or_SE_No, Email_Configuration_Id, BE_or_SE_Date, Docs_Name, Docs_Url, Status,
        Created, Created_By)
      VALUES (${consoleDocsMarker(id)}, NULL, ${row.shipmentDate}, ${name}, ${storedPath}, '1',
        DATEADD(MINUTE, 330, GETUTCDATE()), ${userName})`);
    saved.push(name);
  }
  return { saved };
}

export async function docsZipOf(id) {
  const docs = await docsOf(id);
  const files = [...new Set(docs.map((doc) => physicalPathOf(doc.path)))].filter(
    (fullPath) => fullPath && fs.existsSync(fullPath),
  );
  if (!files.length) throw new NotFoundError('File not found.');
  const row = await consoleOf(id);
  return { files, zipName: `console_${String(row.shipmentNo || id).replace(/[^\w-]/g, '_')}_documents.zip` };
}

// ---------- report (old consoleBreakBulkReport, by shipment date: no console line was ever billed) ----------

const REPORT_COLUMNS = [
  ['Shipment No', 'beNo', 12],
  ['Shipment Date', 'beDate', 12],
  ['Status', (row) => (row.isClosed ? 'Released' : 'Open'), 10],
  ['Docket No', 'docketNo', 14],
  ['Party', 'partyName', 32],
  ['Sub Party', 'subPartyName', 20],
  ['Origin', 'origin', 12],
  ['Destination', 'destination', 12],
  ['Type', 'consoleType', 8],
  ['MAWB No', 'mawbNo', 16],
  ['Qty HAWB', 'quantityHawb', 9],
  ['HAWB No', 'hawbNo', 16],
  ['Flight No', 'flightNo', 10],
  ['Flight Date', 'flightDate', 12],
  ['IGM No', 'igmNo', 10],
  ['IGM Date', 'igmDate', 12],
  ['Chargeable WT', 'chargableWT', 12],
  ['Container Type', 'containerType', 12],
  ['Container Size', 'containerSize', 12],
  ['No Of Container', 'nosOfContainer', 12],
  ['Container No', 'containerNo', 20],
  ['Created By', 'createdBy', 16],
  ['Created', 'created', 12],
  ['Lines', 'lineCount', 7],
  ['Charges', 'charges', 60],
  ['Total Amount', 'total', 14],
];

export async function exportReport(filters) {
  const rows = await execObjects(sql`
    SELECT TOP (${EXPORT_LIMIT + 1}) c.*, l.lineCount, l.lineTotal, l.savedCount,
      STUFF((SELECT ' || ' + ISNULL(ce.charges, '') + ': ' + ISNULL(ce.amount, '')
        FROM consoleExpenseDetail ce
        WHERE ce.shipmentNo = c.shipmentNo AND ce.shipmentDate = c.shipmentDate
        ORDER BY ce.id FOR XML PATH(''), TYPE).value('.', 'varchar(max)'), 1, 4, '') AS chargeList
    FROM consoleShipment c ${LINES_APPLY}
    WHERE ${listWhere(filters)}
    ORDER BY c.id DESC`);
  const capped = rows.length > EXPORT_LIMIT;
  const shown = rows.slice(0, EXPORT_LIMIT).map((row) => ({ ...toRow(row), charges: row.chargeList || '' }));

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Console Report');
  sheet.columns = REPORT_COLUMNS.map(([header, , width]) => ({ header, width }));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (const row of shown) {
    sheet.addRow(REPORT_COLUMNS.map(([, value]) => (typeof value === 'function' ? value(row) : row[value]) ?? ''));
  }
  const totalColumn = REPORT_COLUMNS.findIndex(([, value]) => value === 'total') + 1;
  sheet.getColumn(totalColumn).numFmt = '#,##0.00';
  const sum = sheet.addRow([]);
  sum.getCell(1).value = `${shown.length} console(s)`;
  sum.getCell(totalColumn).value = shown.reduce((all, row) => all + row.total, 0);
  sum.font = { bold: true };
  if (capped) {
    sheet.addRow([
      `Only the first ${EXPORT_LIMIT.toLocaleString('en-IN')} consoles are in this file. Narrow the filters.`,
    ]).font = { bold: true, color: { argb: 'FFC00000' } };
  }
  return { buffer: await workbook.xlsx.writeBuffer(), count: shown.length };
}
