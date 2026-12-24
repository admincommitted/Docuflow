import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { NotFoundError } from '../../../core/http/index.js';
import { RECORD_TYPES } from './operation.constants.js';
import { canSeeMoney, openRecordTypes } from './operation.access.js';
import { refreshDocsIndex, uploadedDocCounts } from './operation.docsIndex.js';
import { indexedJobs } from './operation.jobIndex.js';
import { modeOfPort } from './portMode.js';
import { moneyOf, moneyTotals } from './operation.money.js';
import { toShipmentRow } from './operation.mapper.js';
import { LOCATION_APPLY, SHIPMENT_COLUMNS } from './operation.service.js';
import {
  REQUIRED_DOCS,
  docStatesOf,
  UPLOAD_DOC_TYPES,
  addDays,
  dayOf,
  daysBetween,
  delayOf,
  dmyText,
  indiaToday,
  isoDay,
  missingDocsOf,
  needsUploadedDocs,
} from './operation.insights.js';
import { airlineOf } from './operation.actions.service.js';

const execObjects = (query) => db.execute(query, 'objects');

// ---------- job tracker (drawer) ----------

// the DSR row of the job (dsrForm.boeNo + filing day), with its milestone dates
const DSR_APPLY = sql`
  OUTER APPLY (SELECT TOP 1 d.id, d.boeStatus, d.planingStatus, d.currStatus, d.updated_by, d.created_by, d.updated,
      d.created, d.dutyReqDt, d.dutyRecDt, d.assement_Date, d.OOC_dt, d.sendToOutDt, d.flyDate
    FROM dsrForm d
    WHERE d.boeNo = e.BE_Or_SE_No AND TRY_CAST(d.boeFilled AS date) = TRY_CONVERT(date, e.BE_Or_SE_Date, 105)
    ORDER BY d.id DESC) df`;

async function trackedJob(recordTypeKey, id) {
  const columns = SHIPMENT_COLUMNS.map((column) => `e.${column}`).join(', ');
  const [row] = await execObjects(sql`
    SELECT ${sql.raw(columns)}, e.Country_Of_Origin, e.Port_Of_Loading,
      df.id AS dsrFormId, df.boeStatus, df.planingStatus, df.currStatus, df.dutyReqDt, df.dutyRecDt, df.assement_Date,
      df.OOC_dt, df.sendToOutDt, df.flyDate, df.updated, df.created AS dsrCreated,
      CASE WHEN df.updated_by IS NULL OR df.updated_by = '' THEN df.created_by ELSE df.updated_by END AS updated_by,
      ultl.currentlocation
    FROM Email_Configuration e
    ${DSR_APPLY}
    ${LOCATION_APPLY}
    WHERE e.Email_Configuration_Id = ${id}
      AND e.Record_Type = CAST(${RECORD_TYPES[recordTypeKey].recordType} AS varchar(100))`);
  if (!row) throw new NotFoundError('Shipment not found');
  return row;
}

const step = (key, label, date, { done = date != null, optional = false } = {}) => ({
  key,
  label,
  date,
  done,
  optional,
});

/** The milestones of the job in order, each with its day and the days since the step before it. */
function timelineOf(recordTypeKey, raw, job) {
  const steps =
    recordTypeKey === 'import'
      ? [
          step('igm', 'IGM', dayOf(job.igmDate)),
          step('be', 'BE filed', dayOf(job.beDate)),
          step('assessment', 'Assessment', dayOf(raw.assement_Date), { optional: true }),
          step('duty', 'Duty paid', dayOf(raw.dutyRecDt), { optional: true }),
          step('gatepass', 'OOC / gatepass', dayOf(job.gatepassDate) ?? dayOf(raw.OOC_dt)),
          step('delivered', 'Handed over', dayOf(raw.sendToOutDt), { done: raw.sendToOutDt != null || job.isClosed }),
          step('closed', 'Closed', null, { done: job.isClosed }),
        ]
      : [
          step('sb', 'SB filed', dayOf(job.beDate)),
          step('leo', 'LEO', dayOf(job.leoDate)),
          step('gatepass', 'Gatepass', dayOf(job.gatepassDate)),
          step('flight', 'Flight', dayOf(raw.flyDate), { optional: true }),
          step('closed', 'Closed', null, { done: job.isClosed }),
        ];
  let previous = null;
  return steps
    .filter((item) => !item.optional || item.date != null)
    .map((item) => {
      const gapDays = item.date != null && previous != null ? daysBetween(previous, item.date) : null;
      if (item.date != null) previous = item.date;
      return { key: item.key, label: item.label, date: dmyText(item.date), done: item.done, gapDays };
    });
}

const lastStatusLine = (history) =>
  String(history || '')
    .split(',')
    .map((line) => line.trim())
    .filter(Boolean)
    .at(-1) || null;

function documentsOf(recordTypeKey, job, uploaded) {
  const byType = UPLOAD_DOC_TYPES.map((type) => ({
    key: type.key,
    label: type.label,
    count: uploaded?.[type.key] ?? 0,
  }));
  return {
    uploaded: uploaded ? [...byType, { key: 'other', label: 'Other', count: uploaded.other }] : [],
    uploadedTotal: uploaded?.total ?? 0,
    links: job.documents,
    required: (REQUIRED_DOCS[recordTypeKey] || []).map((doc) => doc.label),
    items: docStatesOf(recordTypeKey, job, uploaded),
    missing: missingDocsOf(recordTypeKey, job, uploaded),
  };
}

/** Everything the job tracker drawer shows, in one answer. Expense / bill only for canSeeMoney users. */
export async function jobSummary(user, recordTypeKey, id) {
  const withMoney = canSeeMoney(user);
  const docsReady = refreshDocsIndex(null);
  docsReady.catch(() => {});
  const [raw, money] = await Promise.all([
    trackedJob(recordTypeKey, id),
    withMoney ? moneyOf(recordTypeKey, [id]) : null,
  ]);
  const job = toShipmentRow(raw);
  let uploaded = null;
  try {
    await docsReady;
    uploaded = (await uploadedDocCounts([job])).get(job.id);
  } catch (error) {
    console.warn('[Docs index]', error.message);
  }
  return {
    job: {
      ...job,
      mode: modeOfPort(job.portCode),
      origin: raw.Country_Of_Origin?.trim() || null,
      portOfLoading: raw.Port_Of_Loading?.trim() || null,
      airline: airlineOf(job.mawbNo),
    },
    timeline: timelineOf(recordTypeKey, raw, job),
    delay: delayOf(recordTypeKey, job),
    dsr: job.dsrFormId
      ? {
          id: Number(job.dsrFormId),
          status: job.status,
          planningStatus: job.planningStatus,
          lastUpdate: lastStatusLine(raw.currStatus),
          by: job.dsrUser,
        }
      : null,
    documents: documentsOf(recordTypeKey, job, uploaded),
    money: withMoney ? (money.get(id) ?? null) : undefined,
  };
}

/** Expense / bill of the given jobs (the list's money column). The route allows only canSeeMoney users. */
export async function listMoney(recordTypeKey, ids) {
  return Object.fromEntries(await moneyOf(recordTypeKey, ids));
}

// ---------- global search ----------

const SEARCH_LIMIT = 20;
const CONTAINS_MIN = 5; // shorter terms match only from the start of a field
const SEARCH_FIELDS = [
  ['beNo', 'BE / SB no'],
  ['jobId', 'Job no'],
  ['hawbNo', 'HAWB'],
  ['mawbNo', 'MAWB'],
  ['docketNo', 'Docket no'],
  ['partyName', 'Party'],
];

function matchOf(job, needle) {
  let best = null;
  const consider = (value, label) => {
    if (!value) return;
    const score =
      value === needle
        ? 3
        : value.startsWith(needle)
          ? 2
          : needle.length >= CONTAINS_MIN && value.includes(needle)
            ? 1
            : 0;
    if (score && (!best || score > best.score)) best = { score, label };
  };
  for (const [field, label] of SEARCH_FIELDS) consider(job[field], label);
  for (const container of job.containers || []) consider(container, 'Container');
  // a party name also matches from the start of any of its words ("motorola" finds "XYZ MOTOROLA ...")
  if (!best && job.partyName && needle.length >= 3 && job.partyName.includes(` ${needle}`))
    best = { score: 1, label: 'Party' };
  return best;
}

const searchHit = (job, matched) => ({
  id: job.id,
  recordType: job.recordType,
  beNo: job.beNo,
  beDate: job.beDate,
  jobId: job.jobId,
  partyName: job.partyName,
  portCode: job.portCode,
  mode: modeOfPort(job.portCode),
  matched,
});

/** Older jobs than the kept list: BE / SB no from the start, on its index (IX_Email_Config_BE_Date). */
async function olderByBeNo(needle, recordTypes, oldestKeptId, limit) {
  const types = recordTypes.map((key) => RECORD_TYPES[key].recordType);
  const rows = await execObjects(sql`
    SELECT TOP (${limit}) e.Email_Configuration_Id AS id, e.Record_Type AS recordType, e.BE_Or_SE_No AS beNo,
      e.BE_Or_SE_Date AS beDate, e.Job_Id AS jobId, e.ImporterExporter_Name AS partyName, e.Port_Code AS portCode
    FROM Email_Configuration e
    WHERE e.BE_Or_SE_No LIKE CAST(${`${needle.replace(/[[%_]/g, '[$&]')}%`} AS varchar(100))
      AND e.Email_Configuration_Id < ${oldestKeptId}
      AND e.Record_Type IN (${sql.join(
        types.map((type) => sql`CAST(${type} AS varchar(100))`),
        sql`, `,
      )})
    ORDER BY e.Email_Configuration_Id DESC`);
  return rows.map((row) => ({
    id: row.id,
    recordType: row.recordType === 'Import' ? 'import' : 'export',
    beNo: row.beNo?.trim() || null,
    beDate: row.beDate?.trim() || null,
    jobId: row.jobId?.trim() || null,
    partyName: row.partyName?.trim().toUpperCase() || null,
    portCode: row.portCode?.trim() || null,
    mode: modeOfPort(row.portCode),
    matched: 'BE / SB no',
  }));
}

/** Top 20 jobs (Import and Export the user may open) whose BE / SB, job, HAWB, MAWB, container, docket or party matches. */
export async function searchJobs(user, q) {
  const recordTypes = openRecordTypes(user);
  const needle = q.trim().toUpperCase();
  if (!recordTypes.length || needle.length < 3) return { results: [] };
  const jobs = await indexedJobs();
  const hits = [];
  for (const job of jobs) {
    if (!recordTypes.includes(job.recordType)) continue;
    const match = matchOf(job, needle);
    if (match) hits.push({ job, match });
  }
  // best match first, then the newest (the list is newest first and the sort keeps that order)
  hits.sort((a, b) => b.match.score - a.match.score);
  const results = hits.slice(0, SEARCH_LIMIT).map(({ job, match }) => searchHit(job, match.label));
  if (results.length < SEARCH_LIMIT && /^\d{3,}$/.test(needle) && jobs.length) {
    results.push(...(await olderByBeNo(needle, recordTypes, jobs.at(-1).id, SEARCH_LIMIT - results.length)));
  }
  return { results };
}

// ---------- party summary ----------

const PARTY_DAYS = 90;
const PARTY_LAST_JOBS = 10;
const PARTY_MONEY_JOBS = 500;

/** One importer / exporter: jobs of the last 90 days (Import and Export the user may open). */
export async function partySummary(user, name) {
  const recordTypes = openRecordTypes(user);
  const party = name.trim().toUpperCase();
  const today = indiaToday();
  const since = addDays(today, -PARTY_DAYS);
  const jobs = (await indexedJobs()).filter(
    (job) => job.partyName === party && recordTypes.includes(job.recordType) && (dayOf(job.beDate) ?? 0) >= since,
  );

  let uploaded = null;
  const imports = jobs.filter((job) => job.recordType === 'import');
  if (imports.length && needsUploadedDocs('import')) {
    try {
      await refreshDocsIndex(isoDay(since));
      uploaded = await uploadedDocCounts(imports);
    } catch (error) {
      console.warn('[Docs index]', error.message);
    }
  }

  const counts = Object.fromEntries(
    recordTypes.map((key) => [key, { jobs: 0, open: 0, closed: 0, delayed: 0, docsMissing: 0 }]),
  );
  const rows = jobs.map((job) => {
    const delay = delayOf(job.recordType, job, today);
    const missingDocs = missingDocsOf(job.recordType, job, uploaded?.get(job.id) ?? null);
    const count = counts[job.recordType];
    count.jobs += 1;
    count[job.isClosed ? 'closed' : 'open'] += 1;
    if (delay) count.delayed += 1;
    if (missingDocs.length) count.docsMissing += 1;
    return { ...searchHit(job, null), isClosed: job.isClosed, delay, missingDocs };
  });

  let money;
  if (canSeeMoney(user)) {
    const recent = rows.slice(0, PARTY_MONEY_JOBS);
    const byType = await Promise.all(
      recordTypes.map(async (key) => {
        const ids = recent.filter((row) => row.recordType === key).map((row) => row.id);
        return [key, ids.length ? moneyTotals((await moneyOf(key, ids)).values()) : moneyTotals([])];
      }),
    );
    money = { ...Object.fromEntries(byType), limitedTo: rows.length > PARTY_MONEY_JOBS ? PARTY_MONEY_JOBS : null };
  }

  return {
    partyName: party,
    days: PARTY_DAYS,
    from: dmyText(since),
    counts,
    lastJobs: rows.slice(0, PARTY_LAST_JOBS),
    money,
  };
}
