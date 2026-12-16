import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { UPLOAD_DOC_TYPES, addDays, dayOf, docTypeBits, indiaToday, isoDay } from './operation.insights.js';

/**
 * The uploaded supporting documents (ShippingDocs) of each job, by type, kept in memory. ShippingDocs has no index on
 * Email_Configuration_Id (only its clustered docsId) and no index may be added, so "which jobs lack an invoice" cannot
 * be asked per list: a scan is ~0.4 s and joined into the list SQL it took 0.9-7 s. docsId grows with time, so the
 * documents since a day are one clustered range: the index holds every document uploaded since `coveredDay`
 * (WARM_DAYS at start), and each read first fetches the documents added since the last one (docsId > lastDocId, a
 * seek returning a handful of rows). A job's documents are uploaded after its BE / SB is filed, so a job filed on day
 * D is complete in the index when D - MARGIN_DAYS >= coveredDay; older jobs (a search) are read once by their ids.
 */

const WARM_DAYS = 190; // Release Pending lists 6 months
const MARGIN_DAYS = 3;
const MAX_BY_ID = 300; // more uncovered jobs than this: widen the covered range instead
const execObjects = (query) => db.execute(query, 'objects');

const docsByJob = new Map(); // job id -> Map(docsId -> { be, bits })
const oldJobsLoaded = new Set(); // jobs outside the covered range whose documents were read by id
let coveredDay = null; // every document created on / after this day is in the index
let coveredFromId = null; // ... which is every docsId > coveredFromId
let lastDocId = 0;
let queue = Promise.resolve();

// one load at a time: the ranges must not be read twice or out of order
const serial = (task) => {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
};

function addDocs(rows) {
  for (const row of rows) {
    const jobId = row.jobId;
    if (jobId == null) continue;
    let docs = docsByJob.get(jobId);
    if (!docs) docsByJob.set(jobId, (docs = new Map()));
    docs.set(Number(row.docsId), { be: String(row.beNo ?? '').trim(), bits: docTypeBits(row.name) });
    if (Number(row.docsId) > lastDocId) lastDocId = Number(row.docsId);
  }
}

const DOC_COLUMNS = sql`sd.docsId, sd.Email_Configuration_Id AS jobId, sd.BE_or_SE_No AS beNo, LEFT(sd.Docs_Name, 150) AS name`;

/** the last docsId created before the day (0 when none): read backwards from the newest row, so a recent day is quick */
async function lastDocIdBefore(day) {
  const [row] = await execObjects(sql`
    SELECT TOP 1 docsId FROM ShippingDocs WHERE Created < CAST(${isoDay(day)} AS date) ORDER BY docsId DESC`);
  return Number(row?.docsId ?? 0);
}

async function loadRange(afterId, upToId) {
  addDocs(
    await execObjects(sql`SELECT ${DOC_COLUMNS} FROM ShippingDocs sd
      WHERE sd.docsId > ${afterId}${upToId == null ? sql`` : sql` AND sd.docsId <= ${upToId}`}`),
  );
}

/** Makes every document created on / after `day` known (a wider range is read once), then reads the new ones. */
function cover(day) {
  return serial(async () => {
    if (coveredDay == null || day < coveredDay) {
      const fromId = await lastDocIdBefore(day);
      if (coveredFromId == null) {
        await loadRange(fromId);
      } else if (fromId < coveredFromId) {
        await loadRange(fromId, coveredFromId);
        await loadRange(lastDocId);
      }
      coveredFromId = coveredFromId == null ? fromId : Math.min(fromId, coveredFromId);
      coveredDay = day;
    } else {
      await loadRange(lastDocId);
    }
  });
}

/** Called at start (in the background): the documents of the last WARM_DAYS days. */
export function warmDocsIndex() {
  return cover(addDays(indiaToday(), -WARM_DAYS)).catch((error) =>
    console.warn('[Docs index] not loaded:', error.message),
  );
}

/** Before a list: the new documents, and the range from `fromIso` (a list's first BE / SB day) when it is older. */
export function refreshDocsIndex(fromIso) {
  const from = fromIso ? dayOf(fromIso) : null;
  return cover(from == null ? (coveredDay ?? addDays(indiaToday(), -WARM_DAYS)) : addDays(from, -MARGIN_DAYS));
}

const isCovered = (job) => {
  const filed = dayOf(job.beDate);
  return coveredDay != null && filed != null && addDays(filed, -MARGIN_DAYS) >= coveredDay;
};

/** jobs outside the covered range: their documents up to coveredFromId by id (one scan), or widen the range */
async function loadOldJobs(jobs) {
  const todo = jobs.filter((job) => !isCovered(job) && !oldJobsLoaded.has(job.id));
  if (!todo.length) return;
  if (todo.length > MAX_BY_ID) {
    const first = Math.min(...todo.map((job) => dayOf(job.beDate) ?? Infinity));
    if (Number.isFinite(first)) await cover(addDays(first, -MARGIN_DAYS));
    if (todo.every(isCovered)) return;
  }
  await serial(async () => {
    const ids = todo.filter((job) => !oldJobsLoaded.has(job.id)).map((job) => Number(job.id));
    if (!ids.length) return;
    addDocs(
      await execObjects(sql`SELECT ${DOC_COLUMNS} FROM ShippingDocs sd
        WHERE sd.Email_Configuration_Id IN (${sql.raw(ids.join(', '))})
          ${coveredFromId == null ? sql`` : sql`AND sd.docsId <= ${coveredFromId}`}`),
    );
    ids.forEach((id) => oldJobsLoaded.add(id));
  });
}

const emptyCounts = () =>
  Object.fromEntries([...UPLOAD_DOC_TYPES.map((type) => [type.key, 0]), ['other', 0], ['total', 0]]);

/**
 * Supporting documents of each job by type: Map(id -> { invoice, packing, awb, docket, other, total }).
 * jobs: [{ id, beNo, beDate }]. As the "Docs" zip, a document saved under the same id by the old console pages (its
 * BE / SB no is another one) does not count for the job.
 */
export async function uploadedDocCounts(jobs) {
  await loadOldJobs(jobs);
  const result = new Map();
  for (const job of jobs) {
    const counts = emptyCounts();
    const beNo = String(job.beNo ?? '').trim();
    for (const doc of docsByJob.get(Number(job.id))?.values() ?? []) {
      if (doc.be && beNo && doc.be !== beNo) continue;
      counts.total += 1;
      if (!doc.bits) counts.other += 1;
      UPLOAD_DOC_TYPES.forEach((type, index) => {
        if (doc.bits & (1 << index)) counts[type.key] += 1;
      });
    }
    result.set(job.id, counts);
  }
  return result;
}

/** The last docsId created before (BE / SB day - margin): the bulk zip reads only documents after it. */
export async function firstDocIdFor(beDates) {
  const days = beDates.map(dayOf).filter((day) => day != null);
  if (!days.length || days.length < beDates.length) return 0;
  const day = addDays(Math.min(...days), -MARGIN_DAYS);
  if (coveredDay != null && day >= coveredDay) return coveredFromId;
  return lastDocIdBefore(day);
}
