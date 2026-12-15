import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { istNow } from '../masters/common.js';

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
 */
async function readSummary(from, to) {
  const days = daysBetween(from, to);
  // written in as text: parameters go as nvarchar and turn the varchar column compare into a slow scan (7 s, not
  // 0.8 s), and the database is below level 130 (no STRING_SPLIT). Each day is checked as YYYY-MM-DD first.
  if (!days.every((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))) throw new Error('Bad date range');
  const dayList = sql.raw(days.map((day) => `'${ymdToDmy(day)}'`).join(', '));
  const rows = await execObjects(sql`
    SELECT Record_Type AS type, GROUPING_ID(BE_Or_SE_Date, ImporterExporter_Name, Port_Code, Country_Of_Origin) AS g,
      BE_Or_SE_Date AS day, ImporterExporter_Name AS party, Port_Code AS port, Country_Of_Origin AS origin,
      COUNT(*) AS n
    FROM Email_Configuration
    WHERE BE_Or_SE_Date IN (${dayList})
      AND Record_Type IN ('Import', 'Export')
    GROUP BY GROUPING SETS ((Record_Type, BE_Or_SE_Date), (Record_Type, ImporterExporter_Name),
      (Record_Type, Port_Code), (Record_Type, Country_Of_Origin))`);

  const perDay = new Map(days.map((day) => [ymdToDmy(day), { date: day, Import: 0, Export: 0 }]));
  const groups = { party: new Map(), port: new Map(), origin: new Map() };
  const add = (map, type, name, count) => {
    const key = `${type}|${name}`;
    const item = map.get(key) || { type, name, count: 0 };
    item.count += count;
    map.set(key, item);
  };
  for (const row of rows) {
    const count = Number(row.n) || 0;
    // GROUPING_ID bits: day 8, party 4, port 2, origin 1 (a set bit = that column is not in the group)
    if (row.g === 7) {
      const day = perDay.get(clean(row.day));
      if (day) day[row.type] += count;
    } else if (row.g === 11)
      add(groups.party, row.type, clean(row.party).replace(/\s+/g, ' ') || 'Name not read', count);
    else if (row.g === 13) add(groups.port, row.type, clean(row.port) || 'Not known', count);
    else if (row.g === 14) add(groups.origin, row.type, clean(row.origin) || 'Not known', count);
  }
  const split = (map) => {
    const result = { Import: [], Export: [] };
    for (const { type, name, count } of map.values()) result[type].push({ name, count });
    result.Import.sort(byCount);
    result.Export.sort(byCount);
    return result;
  };
  return {
    from,
    to,
    perDay: [...perDay.values()],
    parties: split(groups.party),
    ports: split(groups.port),
    origins: split(groups.origin),
  };
}

export const istToday = () => istNow().slice(0, 10);

export function defaultRange() {
  const to = istToday();
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 29);
  return { from: start.toISOString().slice(0, 10), to };
}

export const getSummary = ({ from, to, force = false }) =>
  cached(`summary|${from}|${to}`, () => readSummary(from, to), force);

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
  await getYearly({ type: 'Import', via: 'Both' }).catch(() => {});
  await getPending().catch(() => {});
  await getYearly({ type: 'Export', via: 'Both' }).catch(() => {});
}
