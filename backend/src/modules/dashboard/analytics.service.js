import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { istNow } from '../masters/common.js';
import { RECEIPT_CHARGES } from '../approvals/approvals.sql.js';

// Dashboard > Analytics (old Reports: Charts, Yearly Volume, Client Volume). Read only.
// Email_Configuration keeps BE/SB dates as 'dd-mm-yyyy' text (~600k rows), so every figure here is a full scan
// (~1 s on the dev PC). The answers are the same for every user, so they are kept in memory: fresh for FRESH_MS,
// then served at once and read again in the background (as the dashboard counters).
const FRESH_MS = 5 * 60 * 1000;
const KEEP_MS = 60 * 60 * 1000;
const MAX_ENTRIES = 60;

const cache = new Map(); // key -> { value, at }
const loading = new Map(); // key -> running promise

function load(key, read) {
  if (!loading.has(key)) {
    const promise = read()
      .then((value) => {
        cache.set(key, { value, at: Date.now() });
        if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
        return value;
      })
      .finally(() => loading.delete(key));
    loading.set(key, promise);
  }
  return loading.get(key);
}

async function cached(key, read, force) {
  const kept = cache.get(key);
  const age = kept ? Date.now() - kept.at : Infinity;
  if (force || age > KEEP_MS) return { ...(await load(key, read)), loadedAt: new Date(cache.get(key).at) };
  if (age > FRESH_MS) load(key, read).catch(() => {});
  return { ...kept.value, loadedAt: new Date(kept.at) };
}

const execObjects = (query) => db.execute(query, 'objects');
const ymdToDmy = (ymd) => `${ymd.slice(8, 10)}-${ymd.slice(5, 7)}-${ymd.slice(0, 4)}`;

function daysBetween(from, to) {
  const days = [];
  for (
    let day = new Date(`${from}T00:00:00Z`);
    day <= new Date(`${to}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    days.push(day.toISOString().slice(0, 10));
  }
  return days;
}

const clean = (value) => String(value ?? '').trim();
const byCount = (a, b) => b.count - a.count || a.name.localeCompare(b.name);

/**
 * Shipments in a BE/SB date range, both Import and Export, from one scan:
 * per day, per party (the client volume list; its top 25 is the old "Top 25 parties"), per port and per origin.
 * client / party / port (optional) keep only that agent's, that importer's or that port's shipments: then the party list
 * is "importers of this agent" or "clients at this port" and the port list is "ports this client used".
 * Also the money of those jobs (bills, expenses, margin) and the same figures a year before, to compare.
 */
// every day of the range, as the column keeps it: written in as text: parameters go as nvarchar and turn the varchar
// column compare into a slow scan (7 s, not 0.8 s), and the database is below level 130 (no STRING_SPLIT). Each day
// is checked as YYYY-MM-DD first.
function dayListOf(from, to) {
  const days = daysBetween(from, to);
  if (!days.every((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))) throw new Error('Bad date range');
  return { days, dayList: sql.raw(days.map((day) => `'${ymdToDmy(day)}'`).join(', ')) };
}

// the old app leaves 'Select Name' in clientName when no client was picked
const NO_CLIENT = new Set(['', 'SELECT NAME']);

async function readSummary(from, to, client = '', party = '', port = '') {
  const { days, dayList } = dayListOf(from, to);
  // the same days a year before, to compare: read in the same pass (the table has no date index, so every read is a
  // whole-table scan; one scan for both years instead of three)
  const before = yearBefore(from, to);
  const { dayList: beforeList } = dayListOf(before.from, before.to);
  const rows = await execObjects(sql`
    SELECT now, type, GROUPING(day) AS gd, GROUPING(party) AS gp, GROUPING(port) AS go, GROUPING(origin) AS gc,
      GROUPING(client) AS gk, GROUPING(no) AS gn, day, party, port, origin, client, no, COUNT(*) AS n
    FROM (
      SELECT CASE WHEN BE_Or_SE_Date IN (${dayList}) THEN 1 ELSE 0 END AS now, Record_Type AS type,
        BE_Or_SE_Date AS day, ImporterExporter_Name AS party, Port_Code AS port, Country_Of_Origin AS origin,
        clientName AS client, BE_Or_SE_No AS no
      FROM Email_Configuration
      WHERE (BE_Or_SE_Date IN (${dayList}) OR BE_Or_SE_Date IN (${beforeList}))
        AND Record_Type IN ('Import', 'Export')
        ${clientFilter(client)}
        ${partyFilter(party)}
        ${portFilter(port)}
    ) jobs
    GROUP BY GROUPING SETS ((now, type, day), (now, type, party), (now, type, port), (now, type, origin),
      (now, type, client), (now, type, no, day))`);

  const perDay = new Map(days.map((day) => [ymdToDmy(day), { date: day, Import: 0, Export: 0 }]));
  const groups = { party: new Map(), port: new Map(), origin: new Map(), client: new Map() };
  const shipmentsBefore = { Import: 0, Export: 0 };
  const jobs = { now: new Map(), before: new Map() }; // "BE no|date" -> type
  const add = (map, type, name, count) => {
    const key = `${type}|${name}`;
    const item = map.get(key) || { type, name, count: 0 };
    item.count += count;
    map.set(key, item);
  };
  for (const row of rows) {
    const count = Number(row.n) || 0;
    const now = row.now === 1;
    if (!row.gn) {
      // one job (a BE / SB no + date); a number in both types (rare) is counted once
      const id = `${clean(row.no)}|${clean(row.day)}`;
      const kept = now ? jobs.now : jobs.before;
      if (!kept.has(id)) kept.set(id, row.type);
    } else if (!row.gd) {
      if (!now) shipmentsBefore[row.type] += count;
      else {
        const day = perDay.get(clean(row.day));
        if (day) day[row.type] += count;
      }
    } else if (!now) continue; // last year: only the jobs and the shipment count above
    else if (!row.gp) add(groups.party, row.type, clean(row.party).replace(/\s+/g, ' ') || 'Name not read', count);
    else if (!row.go) add(groups.port, row.type, clean(row.port) || 'Not known', count);
    else if (!row.gc) add(groups.origin, row.type, clean(row.origin) || 'Not known', count);
    else if (!row.gk) {
      const name = clean(row.client).replace(/\s+/g, ' ');
      if (!NO_CLIENT.has(name.toUpperCase())) add(groups.client, row.type, name, count);
    }
  }
  const split = (map) => {
    const result = { Import: [], Export: [] };
    for (const { type, name, count } of map.values()) result[type].push({ name, count });
    result.Import.sort(byCount);
    result.Export.sort(byCount);
    return result;
  };
  const [money, lastYear] = await Promise.all([
    readMoney(jobs.now, from, to),
    readMoney(jobs.before, before.from, before.to),
  ]);
  return {
    from,
    to,
    client: client || null,
    party: party || null,
    port: port || null,
    perDay: [...perDay.values()],
    clients: split(groups.client),
    parties: split(groups.party),
    ports: split(groups.port),
    origins: split(groups.origin),
    money,
    lastYear: { ...before, ...lastYear, shipments: shipmentsBefore },
  };
}

/** the same calendar days one year earlier (29 Feb becomes 28 Feb) */
function yearBefore(from, to) {
  const back = (ymd) => {
    const [year, month, day] = ymd.split('-').map(Number);
    const last = new Date(Date.UTC(year - 1, month, 0)).getUTCDate();
    return `${year - 1}-${String(month).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
  };
  return { from: back(from), to: back(to) };
}

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

/**
 * Money of the jobs (a BE / SB no + date -> type) of a range, per type:
 * - jobs: how many jobs; billedJobs: how many have a bill
 * - billed: the newest bill receipt of each job (a revised bill keeps its old receipt line, so only the newest counts)
 * - expenses: every live expense line (status 0, not a receipt) of the jobs, paid or not yet
 * - billedExpenses: the expenses of the billed jobs only, so margin = billed - billedExpenses compares like with like
 * The expense lines of the range's days are read and matched here: one SQL join with the jobs took minutes.
 */
async function readMoney(jobs, from, to) {
  const empty = () => ({ jobs: 0, billedJobs: 0, billed: 0, expenses: 0, billedExpenses: 0, margin: 0 });
  const result = { Import: empty(), Export: empty() };
  if (!jobs.size) return result;
  const { dayList } = dayListOf(from, to);
  // ExpenseDetails keeps the same dd-mm-yyyy text
  const [lineRows, receiptRows] = await Promise.all([
    execObjects(sql`
      SELECT BE_or_SE_No AS no, BE_or_SE_Date AS d, SUM(ISNULL(TRY_CAST(Amount AS decimal(18, 2)), 0)) AS amount
      FROM ExpenseDetails
      WHERE BE_or_SE_Date IN (${dayList}) AND status = '0' AND Charges NOT IN ${RECEIPT_CHARGES}
      GROUP BY BE_or_SE_No, BE_or_SE_Date`),
    execObjects(sql`
      SELECT BE_or_SE_No AS no, BE_or_SE_Date AS d, Id AS id, ISNULL(TRY_CAST(Amount AS decimal(18, 2)), 0) AS amount
      FROM ExpenseDetails
      WHERE BE_or_SE_Date IN (${dayList}) AND status = '0' AND Charges IN ${RECEIPT_CHARGES}`),
  ]);
  const key = (row) => `${clean(row.no)}|${clean(row.d)}`;
  const expenses = new Map(lineRows.map((row) => [key(row), Number(row.amount) || 0]));
  const bills = new Map(); // newest receipt of each job
  for (const row of receiptRows) {
    const kept = bills.get(key(row));
    if (!kept || row.id > kept.id) bills.set(key(row), { id: row.id, amount: Number(row.amount) || 0 });
  }
  for (const [id, type] of jobs) {
    const item = result[type];
    if (!item) continue;
    const spent = expenses.get(id) ?? 0;
    const bill = bills.get(id);
    item.jobs += 1;
    item.expenses += spent;
    if (bill) {
      item.billedJobs += 1;
      item.billed += bill.amount;
      item.billedExpenses += spent;
    }
  }
  for (const item of Object.values(result)) {
    item.billed = money(item.billed);
    item.expenses = money(item.expenses);
    item.billedExpenses = money(item.billedExpenses);
    item.margin = money(item.billed - item.billedExpenses);
  }
  return result;
}

// the party name as the lists show it (spaces made single); CAST keeps the compare on varchar (see the note above)
const partyFilter = (party) =>
  party
    ? sql`AND LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(ImporterExporter_Name, CHAR(9), ' '), '  ', ' '), '  ', ' '))) = CAST(${party} AS varchar(500))`
    : sql``
// the agent as the old app saved it on the job (clientName, spaces made single as the lists show it)
const clientFilter = (client) =>
  client
    ? sql`AND LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(clientName, CHAR(9), ' '), '  ', ' '), '  ', ' '))) = CAST(${client} AS varchar(500))`
    : sql``
const portFilter = (port) => (port ? sql`AND LTRIM(RTRIM(Port_Code)) = CAST(${port} AS varchar(50))` : sql``)

export const istToday = () => istNow().slice(0, 10);

/** 1 Jan of the year to today (this year) or to 31 Dec (a past year) */
export function yearToDate(year) {
  const today = istToday();
  return { from: `${year}-01-01`, to: String(year) === today.slice(0, 4) ? today : `${year}-12-31` };
}

export function defaultRange() {
  const to = istToday();
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 29);
  return { from: start.toISOString().slice(0, 10), to };
}

export const getSummary = ({ from, to, client = '', party = '', port = '', force = false }) =>
  cached(`summary|${from}|${to}|${client}|${party}|${port}`, () => readSummary(from, to, client, party, port), force);

// the old Yearly Volume page: SP YearlyVolumeReport (per year and month: count, packages, weight, values)
async function readYearly(type, via) {
  const rows = await execObjects(sql`EXEC YearlyVolumeReport @shipType = ${type}, @shipVia = ${via}`);
  return {
    type,
    via,
    rows: rows.map((row) => ({
      year: Number(row.Year),
      month: Number(row.Month_Num),
      count: Number(row.Qty) || 0,
      packages: Number(row.PKG) || 0,
      weight: Number(row.WT) || 0,
      assessableValue: Number(row.Assess_Val) || 0,
      duty: Number(row.Total_Duty) || 0,
      fobValue: Number(row.FOB_Val) || 0,
    })),
  };
}

export const getYearly = ({ type, via, force = false }) =>
  cached(`yearly|${type}|${via}`, () => readYearly(type, via), force);

// the old Pending IGM / Pending Release charts, as counts by age. Release: the old SP as it is. IGM: the old SP
// (get_IGM_Pending_Graph_With_Dtls) takes ~9 s for its detail joins, so its filter is read here without them.
const AGE_BUCKETS = [
  { label: '0-2 days', max: 2 },
  { label: '3-7 days', max: 7 },
  { label: '8-15 days', max: 15 },
  { label: '16-30 days', max: 30 },
  { label: 'Over 30 days', max: Infinity },
];

const toBuckets = (ages) => {
  const buckets = AGE_BUCKETS.map(({ label }) => ({ label, count: 0 }));
  for (const age of ages) {
    const index = AGE_BUCKETS.findIndex((bucket) => age <= bucket.max);
    buckets[index < 0 ? buckets.length - 1 : index].count += 1;
  }
  return buckets;
};

async function readPending() {
  const [igmRows, releaseRows] = await Promise.all([
    execObjects(sql`
      SELECT DATEDIFF(DAY, TRY_CONVERT(date, BE_Or_SE_Date, 105), GETDATE()) AS age, COUNT(*) AS n
      FROM Email_Configuration
      WHERE Record_Type = 'Import' AND (IGM_No IS NULL OR IGM_No IN ('', '0')) AND (IGM_Date IS NULL OR IGM_Date = '')
        AND TRY_CONVERT(date, BE_Or_SE_Date, 105) >= '2025-10-01'
      GROUP BY DATEDIFF(DAY, TRY_CONVERT(date, BE_Or_SE_Date, 105), GETDATE())`),
    execObjects(sql`EXEC get_Release_Pending_Graph_With_Dtls`),
  ]);
  const igmAges = igmRows.flatMap((row) => Array(Number(row.n) || 0).fill(Number(row.age) || 0));
  // the SP lists a shipment once per status row; count each BE once
  const release = new Map(
    releaseRows.map((row) => [`${row.BE_Or_SE_No}|${row.BE_Or_SE_Date}`, Number(row.count) || 0]),
  );
  return {
    igm: { total: igmAges.length, buckets: toBuckets(igmAges) },
    release: { total: release.size, buckets: toBuckets([...release.values()]) },
  };
}

export const getPending = ({ force = false } = {}) => cached('pending', readPending, force);

/** Called at start (after the dashboard counters) so the first look at Analytics does not wait. */
export async function warmAnalytics() {
  await getSummary(defaultRange()).catch(() => {});
  // this year so far: the year picker's first choice (a full year takes ~10 s to read)
  await getSummary(yearToDate(Number(istToday().slice(0, 4)))).catch(() => {});
  await getYearly({ type: 'Import', via: 'Both' }).catch(() => {});
  await getPending().catch(() => {});
  await getYearly({ type: 'Export', via: 'Both' }).catch(() => {});
}
