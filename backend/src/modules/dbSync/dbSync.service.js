import mssql from 'mssql';
import { env } from '../../config/env.js';
import { appSetting, setSettingStatus } from '../appSettings/appSettings.service.js';
import { syncDatabases } from './dbSync.engine.js';

// Every hour (Settings > Old software data): the old software's database -> this app's database, one way.
// Login of the old database: OLD_DB_* in backend/.env (a read-only login is enough). This side needs a login that may
// ALTER the tables: DB_ADMIN_USER when set, else DB_USER.

const FIRST_RUN_DELAY_MS = 60 * 1000; // after the start: the API's own warm-up first
const REQUEST_TIMEOUT_MS = 10 * 60 * 1000;
const KEEP_DAYS = 30;
const SQL_2016 = 13;
const NIGHT = { from: 21, to: 6 }; // India time: the full check of the day
const FULL_EVERY_HOURS = { night: 20, atMost: 48 };

let timer = null;
let running = null;
let started = false;

const oldDatabase = () => ({
  host: process.env.OLD_DB_HOST,
  port: Number(process.env.OLD_DB_PORT) || 1433,
  instanceName: process.env.OLD_DB_INSTANCE_NAME || undefined,
  name: process.env.OLD_DB_NAME,
  user: process.env.OLD_DB_USER,
  password: process.env.OLD_DB_PASSWORD,
  encrypt: process.env.OLD_DB_ENCRYPT === 'true',
});

const thisDatabase = () => ({
  ...env.database,
  ...(process.env.DB_ADMIN_USER ? { user: process.env.DB_ADMIN_USER, password: process.env.DB_ADMIN_PASSWORD } : {}),
});

async function open(config, max, readOnly) {
  const pool = new mssql.ConnectionPool({
    server: config.host,
    port: config.instanceName ? undefined : config.port,
    database: config.name,
    user: config.user,
    password: config.password,
    pool: { max, min: 0 },
    requestTimeout: REQUEST_TIMEOUT_MS,
    options: {
      encrypt: config.encrypt,
      trustServerCertificate: true,
      instanceName: config.instanceName,
      readOnlyIntent: readOnly,
    },
  });
  pool.on('error', (error) => console.error('[DB sync] connection:', error.message));
  await pool.connect();
  return pool;
}

const FACTS_SQL = `SELECT CONCAT(@@SERVERNAME, '/', DB_NAME(), '/', CONVERT(VARCHAR(30), d.create_date, 126)) AS label,
    CAST(LEFT(CAST(SERVERPROPERTY('ProductVersion') AS VARCHAR(40)),
      CHARINDEX('.', CAST(SERVERPROPERTY('ProductVersion') AS VARCHAR(40))) - 1) AS INT) AS version,
    CASE WHEN OBJECT_ID('dbo.df_db_sync_run') IS NULL THEN 0 ELSE 1 END AS isNewApp,
    (SELECT COUNT(*) FROM sys.tables WHERE name LIKE 'df[_]%') AS newAppTables,
    HAS_PERMS_BY_NAME('dbo.Email_Configuration', 'OBJECT', 'ALTER') AS mayAlter
  FROM sys.databases d WHERE d.database_id = DB_ID()`;

/** Stops before anything is written when the two databases are the same, swapped, or not ready. */
export function problemOf(old, mine) {
  if (old.label === mine.label) return 'The old and the new database are the same one: nothing to copy.';
  if (old.newAppTables) return 'OLD_DB_* points to a database of the new app (it has df_ tables). Check backend/.env.';
  if (!mine.isNewApp) return 'The new database is not set up yet: run npm run db:install in backend.';
  if (mine.version < SQL_2016) return 'The new database needs SQL Server 2016 or later for this copy.';
  if (!mine.mayAlter)
    return 'This login may not change the tables. Put a SQL admin in backend/.env as DB_ADMIN_USER / DB_ADMIN_PASSWORD.';
  return null;
}

const indiaHour = () => new Date(Date.now() + 330 * 60 * 1000).getUTCHours();

async function isFullTurn(target) {
  const { recordset } = await target.request().query(`
    SELECT DATEDIFF(HOUR, MAX(started_at), SYSUTCDATETIME()) AS hours FROM dbo.df_db_sync_run WHERE full_check = 1 AND ok = 1`);
  const hours = recordset[0].hours;
  const night = indiaHour() >= NIGHT.from || indiaHour() < NIGHT.to;
  return hours === null || hours >= FULL_EVERY_HOURS.atMost || (night && hours >= FULL_EVERY_HOURS.night);
}

const countsText = (result) => `${result.added} added, ${result.changed} changed, ${result.removed} removed`;
const showStatus = (text) => setSettingStatus('dbSync', text);
const timeText = () =>
  new Date().toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

async function runOnce() {
  const old = oldDatabase();
  if (!old.host || !old.name || !old.user || !old.password) throw new Error('OLD_DB_* is not set in backend/.env.');
  let source;
  let target;
  let lock;
  const startedAt = Date.now();
  try {
    source = await open(old, 1, true);
    target = await open(thisDatabase(), 2, false);
    const facts = async (pool) => (await pool.request().query(FACTS_SQL)).recordset[0];
    const [theirs, ours] = await Promise.all([facts(source), facts(target)]);
    const problem = problemOf(theirs, ours);
    if (problem) throw new Error(problem);
    source.isOldServer = theirs.version < SQL_2016;

    // one copy at a time, also when two servers use this database
    lock = new mssql.Transaction(target);
    await lock.begin();
    const { recordset: got } = await lock.request().query(`DECLARE @r INT;
      EXEC @r = sp_getapplock @Resource = 'df_db_sync', @LockMode = 'Exclusive', @LockTimeout = 0; SELECT @r AS r;`);
    if (got[0].r < 0) throw new Error('Another server is copying into this database now.');

    const full = await isFullTurn(target);
    const { recordset } = await target.request().input('full', mssql.Bit, full).query(`
      INSERT INTO dbo.df_db_sync_run (started_at, full_check) OUTPUT INSERTED.id VALUES (SYSUTCDATETIME(), @full)`);
    const runId = Number(recordset[0].id);
    console.log(`[DB sync] run ${runId} started${full ? ' (full check)' : ''}`);

    let result = { added: 0, changed: 0, removed: 0, notes: [] };
    let failure = null;
    try {
      result = await syncDatabases({ source, target, full, runId, stopped: () => !started });
    } catch (error) {
      failure = error;
    }
    const message = [failure?.message, ...result.notes].filter(Boolean).join(' | ').slice(0, 2000);
    await target
      .request()
      .input('ok', mssql.Bit, !message)
      .input('message', mssql.NVarChar(2000), message || null)
      .query(`UPDATE dbo.df_db_sync_run SET finished_at = SYSUTCDATETIME(), ok = @ok, message = @message,
          rows_added = ${result.added}, rows_changed = ${result.changed}, rows_removed = ${result.removed} WHERE id = ${runId};
        DELETE FROM dbo.df_db_sync_replaced WHERE created_at < DATEADD(DAY, -${KEEP_DAYS}, SYSUTCDATETIME());`);
    if (failure) throw failure;
    console.log(`[DB sync] run ${runId}: ${countsText(result)} in ${Math.round((Date.now() - startedAt) / 1000)} s`);
    showStatus(
      `Last copy ${timeText()}: ${countsText(result)}${result.notes.length ? `. ${result.notes.length} problem(s), see the server log` : ''}`,
    );
  } finally {
    await lock?.rollback().catch(() => {});
    await Promise.all([source?.close(), target?.close()]).catch(() => {});
  }
}

/** One run now; a second call while it runs waits for the same one. */
export function syncNow() {
  running ??= runOnce()
    .catch((error) => {
      console.error(`[DB sync] ${error.message}`);
      showStatus(`Last try ${timeText()} did not work. See the server log.`);
    })
    .finally(() => {
      running = null;
    });
  return running;
}

function plan(delay) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const begun = Date.now();
    await syncNow();
    // from start to start, so a run of 3 minutes does not move the hour
    if (started) plan(Math.max(FIRST_RUN_DELAY_MS, appSetting('dbSyncMinutes') * 60 * 1000 - (Date.now() - begun)));
  }, delay);
}

/** Called at server start and when an admin switches it on. */
export function startDbSync() {
  if (!appSetting('dbSync')) return;
  started = true;
  plan(FIRST_RUN_DELAY_MS);
  console.log(`[DB sync] on: every ${appSetting('dbSyncMinutes')} minutes from the old database`);
}

/** A run in progress ends after the block it is copying. */
export async function stopDbSync() {
  started = false;
  clearTimeout(timer);
  await running;
}
