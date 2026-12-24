// Delay alerts and required documents of an Import / Export job, worked out from the job's own columns (no extra
// query): BE / SB date, gatepass date (eGatepass_Date), LEO date (Leo_date), isClose, the document links of the row and
// the uploaded supporting documents (ShippingDocs, classified by file name in operation.docsIndex.js).

const DAY_MS = 24 * 60 * 60 * 1000;
const DMY = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/;
const YMD = /^(\d{4})-(\d{2})-(\d{2})/;

/** A day (UTC ms) from 'dd-mm-yyyy', 'dd/mm/yyyy' (IGM), 'yyyy-mm-dd' or a Date; null when it is not a date. */
export function dayOf(value) {
  if (value == null || value === '') return null;
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isNaN(time) ? null : Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  }
  const text = String(value).trim();
  const dmy = DMY.exec(text);
  const ymd = dmy ? null : YMD.exec(text);
  const [day, month, year] = dmy ? [dmy[1], dmy[2], dmy[3]] : ymd ? [ymd[3], ymd[2], ymd[1]] : [];
  if (!year) return null;
  const time = Date.UTC(Number(year), Number(month) - 1, Number(day));
  return Number.isNaN(time) || Number(month) > 12 ? null : time;
}

/** Today in India, as a UTC day */
export function indiaToday() {
  const now = new Date(Date.now() + 330 * 60 * 1000);
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export const daysBetween = (from, to) => Math.round((to - from) / DAY_MS);
export const dmyText = (day) =>
  day == null ? null : new Date(day).toISOString().slice(0, 10).split('-').reverse().join('-');
export const isoDay = (day) => new Date(day).toISOString().slice(0, 10);
export const addDays = (day, days) => day + days * DAY_MS;

const isHandedOver = (job) => job.planningStatus === 'Out' || job.dsrClosed === true;

/**
 * When a job counts as delayed. `since` is the job field the wait is counted from; a job matches the first rule whose
 * wait has gone on for more than `afterDays`. Import: gatepass comes on average 3.6 days after the BE (Sep-Dec 2026),
 * an Import job is closed (isClose) after delivery. Export: LEO and gatepass come the next day on average; isClose is
 * never set on Export jobs, so there is no "not closed" rule for them. IGM -> BE is not a rule: a job row only exists
 * once its BE is filed.
 */
export const DELAY_RULES = Object.freeze({
  import: [
    {
      code: 'gatepass',
      afterDays: 4,
      since: 'beDate',
      text: (days, since) => `Waiting for gatepass for ${days} days (BE filed ${since})`,
      waiting: (job) => !job.isClosed && !isHandedOver(job) && dayOf(job.gatepassDate) == null,
    },
    {
      code: 'handover',
      afterDays: 7,
      since: 'gatepassDate',
      text: (days, since) => `Gatepass on ${since}, not handed over for ${days} days`,
      // undefined: the caller did not read the DSR, so it is not known
      waiting: (job) =>
        !job.isClosed && job.planningStatus !== undefined && !isHandedOver(job) && dayOf(job.gatepassDate) != null,
    },
    {
      code: 'close',
      afterDays: 7,
      since: 'gatepassDate',
      text: (days, since) => `Gatepass on ${since}, expense filling not closed for ${days} days`,
      waiting: (job) => !job.isClosed && dayOf(job.gatepassDate) != null,
    },
  ],
  export: [
    {
      code: 'leo',
      afterDays: 2,
      since: 'beDate',
      text: (days, since) => `Waiting for LEO for ${days} days (SB filed ${since})`,
      waiting: (job) => dayOf(job.leoDate) == null && dayOf(job.gatepassDate) == null,
    },
    {
      code: 'gatepass',
      afterDays: 3,
      since: 'leoDate',
      text: (days, since) => `LEO on ${since}, waiting for gatepass for ${days} days`,
      waiting: (job) => dayOf(job.leoDate) != null && dayOf(job.gatepassDate) == null,
    },
  ],
});

/** { code, days, text } of the first delay rule the job breaks, or null. job: { beDate, gatepassDate, leoDate, isClosed } */
export function delayOf(recordTypeKey, job, today = indiaToday()) {
  for (const rule of DELAY_RULES[recordTypeKey] || []) {
    if (!rule.waiting(job)) continue;
    const since = dayOf(job[rule.since]);
    if (since == null) continue;
    const days = daysBetween(since, today);
    if (days > rule.afterDays) return { code: rule.code, days, text: rule.text(days, dmyText(since)) };
  }
  return null;
}

/** Supporting-document types, told apart by the uploaded file's name (the old upload had no type field). */
export const UPLOAD_DOC_TYPES = Object.freeze([
  { key: 'docket', label: 'Docket', test: (name) => name === 'docket file' },
  { key: 'invoice', label: 'Invoice', test: (name) => /inv/.test(name) },
  { key: 'packing', label: 'Packing list', test: (name) => /pack|(^|[^a-z])p ?l([^a-z]|$)/.test(name) },
  {
    key: 'awb',
    label: 'AWB / BL',
    test: (name) => /awb|lading|hbl|mbl|(^|[^a-z])b ?[_/-]? ?l([^a-z]|$)/.test(name),
  },
]);

/** bit mask of the UPLOAD_DOC_TYPES a file name matches (0 = other) */
export function docTypeBits(fileName) {
  const name = String(fileName || '')
    .toLowerCase()
    .trim();
  return UPLOAD_DOC_TYPES.reduce((bits, type, index) => (type.test(name) ? bits | (1 << index) : bits), 0);
}

/**
 * The documents a job must have. "First copy" = the customs (ICEGATE) first copy of the BE / SB (emailFirstCopy_Pdf);
 * the company's own checklist, made before it, is not kept on the server (the old app reads it for the DSR and deletes
 * it), so it is not listed.
 * The documents a job must have. `row`: one of the job's own links (first copy, final BOE / SB, gatepass) or its docket
 * flag; `upload`: a supporting document of that type. `when`: only from that stage on. Packing list is not required:
 * on Sep-Dec 2026 Import jobs it is a separate file on only 28% (usually inside the invoice PDF). Export jobs carry no
 * supporting documents in this system (0 of 1,657 in 10 days of Nov 2026), so only their own links are required.
 */
export const REQUIRED_DOCS = Object.freeze({
  import: [
    { key: 'first-copy', label: 'First copy', from: 'row' },
    { key: 'final-copy', label: 'Final BOE', from: 'row' },
    {
      key: 'gatepass',
      label: 'Gatepass copy',
      from: 'row',
      when: (job) => dayOf(job.gatepassDate) != null,
      later: 'Needed once the gatepass is out',
    },
    { key: 'docket', label: 'Docket', from: 'row' },
    { key: 'invoice', label: 'Invoice', from: 'upload' },
    { key: 'awb', label: 'AWB / BL', from: 'upload' },
  ],
  export: [
    { key: 'first-copy', label: 'First copy', from: 'row' },
    { key: 'final-copy', label: 'Final SB', from: 'row' },
    {
      key: 'gatepass',
      label: 'Gatepass copy',
      from: 'row',
      when: (job) => dayOf(job.gatepassDate) != null,
      later: 'Needed once the gatepass is out',
    },
  ],
});

export const needsUploadedDocs = (recordTypeKey) =>
  (REQUIRED_DOCS[recordTypeKey] || []).some((doc) => doc.from === 'upload');

/**
 * Labels of the required documents a job lacks. job: { documents: ['first-copy', ...], hasDocket, gatepassDate };
 * uploaded: { invoice: n, awb: n, ... } (counts by UPLOAD_DOC_TYPES key) or null when not known.
 */
/**
 * Each listed document with its state: 'have', 'missing', or 'later' (not needed yet, e.g. the gatepass copy before the
 * gatepass is out: it must not show as present). uploaded as in missingDocsOf; null = not known (shown as 'have').
 */
export function docStatesOf(recordTypeKey, job, uploaded) {
  const missing = new Set(missingDocsOf(recordTypeKey, job, uploaded));
  return (REQUIRED_DOCS[recordTypeKey] || []).map((doc) => ({
    key: doc.key,
    label: doc.label,
    state: doc.when && !doc.when(job) ? 'later' : missing.has(doc.label) ? 'missing' : 'have',
    hint: doc.when && !doc.when(job) ? doc.later || 'Not needed yet' : null,
  }));
}

export function missingDocsOf(recordTypeKey, job, uploaded) {
  return (REQUIRED_DOCS[recordTypeKey] || [])
    .filter((doc) => !doc.when || doc.when(job))
    .filter((doc) => {
      if (doc.key === 'docket') return !job.hasDocket;
      if (doc.from === 'row') return !job.documents?.includes(doc.key);
      return uploaded ? !uploaded[doc.key] : false;
    })
    .map((doc) => doc.label);
}
