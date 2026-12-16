import { sql } from 'drizzle-orm';
import { db } from '../../../config/database.js';

/**
 * The newest INDEX_SIZE jobs (Import + Export, ~1 year), a few short columns each, kept in memory for the global search
 * and the party summary. Of the searched columns only BE / SB no has an index (IX_Email_Config_BE_Date); Job no, MAWB,
 * HAWB, container, docket and party are a 608k-row scan (~4 s) and no index may be added. The list is read once at
 * start (~1.7 s, in the background), new jobs (higher id, a seek) at most every NEW_ROWS_MS, and all of it again every
 * REBUILD_MS (edits of older rows) or after this app changed a job (markJobIndexStale).
 */

const INDEX_SIZE = 75000;
const NEW_ROWS_MS = 15 * 1000;
const REBUILD_MS = 10 * 60 * 1000;
const RECORD_TYPE_KEY = { Import: 'import', Export: 'export' };
const execObjects = (query) => db.execute(query, 'objects');

let jobs = []; // newest first
let maxId = 0;
let builtAt = 0;
let newRowsAt = 0;
let stale = false;
let building = null;
let refreshing = null;
let portModes = new Map();

const upper = (value) => {
  const text = value == null ? '' : String(value).trim();
  return text ? text.toUpperCase() : null;
};

const JOB_COLUMNS = sql`e.Email_Configuration_Id AS id, e.Record_Type AS recordType, e.BE_Or_SE_No AS beNo,
  e.BE_Or_SE_Date AS beDate, e.Job_Id AS jobId, e.MAWB_NO AS mawbNo, e.HAWB_No AS hawbNo, e.Docket_No AS docketNo,
  e.ImporterExporter_Name AS partyName, e.Port_Code AS portCode, e.containerNo, CAST(e.isClose AS int) AS isClose,
  e.eGatepass_Date AS gatepassDate, e.Leo_date AS leoDate, CAST(e.isDocketUploaded AS int) AS hasDocket,
  CASE WHEN NULLIF(e.emailFirstCopy_Pdf, '') IS NULL THEN 0 ELSE 1 END AS hasFirstCopy,
  CASE WHEN NULLIF(e.Email_Configuration_Pdf_Url, '') IS NULL THEN 0 ELSE 1 END AS hasFinalCopy,
  CASE WHEN NULLIF(e.gatepass_url, '') IS NULL THEN 0 ELSE 1 END AS hasGatepassCopy,
  CASE WHEN NULLIF(e.customCopyPath, '') IS NULL THEN 0 ELSE 1 END AS hasCustomCopy`;

function toJob(row) {
  const documents = [
    row.hasCustomCopy && 'custom-copy',
    row.hasFirstCopy && 'first-copy',
    row.hasFinalCopy && 'final-copy',
    row.hasGatepassCopy && 'gatepass',
  ].filter(Boolean);
  return {
    id: row.id,
    recordType: RECORD_TYPE_KEY[row.recordType] || null,
    beNo: upper(row.beNo),
    beDate: upper(row.beDate),
    jobId: upper(row.jobId),
    mawbNo: upper(row.mawbNo),
    hawbNo: upper(row.hawbNo),
    docketNo: upper(row.docketNo),
    partyName: upper(row.partyName),
    portCode: upper(row.portCode),
    containers: upper(row.containerNo)
      ?.split(/[,;\s]+/)
      .filter(Boolean),
    isClosed: row.isClose === 1,
    gatepassDate: upper(row.gatepassDate),
    leoDate: upper(row.leoDate),
    hasDocket: row.hasDocket === 1,
    documents,
  };
}

async function loadPortModes() {
  const rows = await execObjects(sql`
    SELECT 'Air' AS mode, Port_Code AS portCode FROM fun_GetPortCodes(CAST('Air' AS varchar(10)))
    UNION ALL SELECT 'Sea', Port_Code FROM fun_GetPortCodes(CAST('Sea' AS varchar(10)))`);
  portModes = new Map(rows.map((row) => [upper(row.portCode), row.mode]));
}

/** 'Air' | 'Sea' | null by the port code (the old fun_GetPortCodes lists) */
export const modeOfPort = (portCode) => portModes.get(upper(portCode)) ?? null;

function build() {
  building ??= (async () => {
    try {
      const [rows] = await Promise.all([
        execObjects(sql`SELECT TOP (${INDEX_SIZE}) ${JOB_COLUMNS} FROM Email_Configuration e
          ORDER BY e.Email_Configuration_Id DESC`),
        portModes.size ? null : loadPortModes(),
      ]);
      jobs = rows.map(toJob).filter((job) => job.recordType);
      maxId = jobs[0]?.id ?? 0;
      builtAt = newRowsAt = Date.now();
      stale = false;
    } finally {
      building = null;
    }
  })();
  return building;
}

async function addNewRows() {
  refreshing ??= (async () => {
    try {
      const rows = await execObjects(sql`SELECT ${JOB_COLUMNS} FROM Email_Configuration e
        WHERE e.Email_Configuration_Id > ${maxId} ORDER BY e.Email_Configuration_Id DESC`);
      const added = rows.map(toJob).filter((job) => job.recordType);
      if (added.length) {
        jobs = [...added, ...jobs].slice(0, INDEX_SIZE);
        maxId = jobs[0].id;
      }
      newRowsAt = Date.now();
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Warm at start, in the background. */
export function warmJobIndex() {
  return build().catch((error) => console.warn('[Job index] not loaded:', error.message));
}

/** A job was changed / added / deleted here: read the list again on the next search (in the background). */
export function markJobIndexStale() {
  stale = true;
}

/** The kept jobs, fresh enough: the first call waits for the list; later calls never wait for a full rebuild. */
export async function indexedJobs() {
  if (!builtAt) await build();
  else if (stale || Date.now() - builtAt > REBUILD_MS) build().catch(() => {});
  if (Date.now() - newRowsAt > NEW_ROWS_MS) await addNewRows();
  return jobs;
}
