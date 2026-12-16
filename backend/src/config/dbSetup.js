import fs from 'node:fs/promises';
import path from 'node:path';
import mssql from 'mssql';
import { BACKEND_ROOT, env } from './env.js';
import { pool as appPool } from './database.js';

// Runs every backend/db/sql/*.sql file in name order (001_, 002_, ...) before the API starts.
// Each script only ADDS what is missing (new df_ tables, new indexes) and is safe to run again,
// so on a database that is already set up this takes a few milliseconds.
const SQL_DIR = path.join(BACKEND_ROOT, 'db', 'sql');
const LIVE_DATABASES = ['bpm_db']; // the office live database: setup never touches it
const SETUP_TIMEOUT_MS = 15 * 60 * 1000; // a new index on a big table can take minutes
const BATCH_SEPARATOR = /^\s*GO\s*$/im;

const { host, port, instanceName, name, user, password, encrypt } = env.database;

/** Admin login for setup when set (DB_ADMIN_USER / DB_ADMIN_PASSWORD), else the app login. */
function setupLogin() {
  const adminUser = process.env.DB_ADMIN_USER;
  if (adminUser) return { user: adminUser, password: process.env.DB_ADMIN_PASSWORD, isAdmin: true };
  return { user, password, isAdmin: false };
}

async function readScripts() {
  const files = (await fs.readdir(SQL_DIR)).filter((file) => file.toLowerCase().endsWith('.sql')).sort();
  return Promise.all(
    files.map(async (file) => ({ file, text: await fs.readFile(path.join(SQL_DIR, file), 'utf8') })),
  );
}

async function runScript(pool, { file, text }) {
  const batches = text.split(BATCH_SEPARATOR).filter((batch) => batch.trim());
  for (const batch of batches) {
    const request = pool.request();
    request.on('info', (info) => console.log(`[DB setup] ${file}: ${info.message}`));
    await request.batch(batch);
  }
}

/**
 * Brings the database up to what this version of Docuflow needs. Never throws: on a problem it logs a plain
 * message and returns { ok: false }, so the API still starts.
 */
export async function runDbSetup() {
  if (!name) return { ok: false, reason: 'DB_NAME is not set' };
  if (LIVE_DATABASES.includes(name.toLowerCase())) {
    console.warn(`[DB setup] Skipped: ${name} is the live database. Setup runs only on a copy.`);
    return { ok: false, reason: 'live database' };
  }

  const login = setupLogin();
  // the app login reuses the API's own connection (opening one costs seconds); an admin login gets its own
  const pool = login.isAdmin
    ? new mssql.ConnectionPool({
        server: host,
        port: instanceName ? undefined : port,
        database: name,
        user: login.user,
        password: login.password,
        pool: { max: 1, min: 0 },
        requestTimeout: SETUP_TIMEOUT_MS,
        options: { encrypt, trustServerCertificate: true, instanceName },
      })
    : appPool;

  const started = Date.now();
  let current = '';
  try {
    const scripts = await readScripts();
    if (!pool.connected) await pool.connect();
    for (const script of scripts) {
      current = script.file;
      await runScript(pool, script);
    }
    console.log(`[DB setup] ${scripts.length} script(s) checked on ${name} in ${Date.now() - started} ms`);
    return { ok: true };
  } catch (error) {
    const noRights = /permission|denied/i.test(error.message);
    console.error(`[DB setup] ${current || 'connect'} failed: ${error.message}`);
    if (noRights && !login.isAdmin) {
      console.error('[DB setup] This login cannot create tables or indexes. Set DB_ADMIN_USER and DB_ADMIN_PASSWORD in backend/.env.');
    }
    return { ok: false, reason: error.message };
  } finally {
    if (login.isAdmin) await pool.close().catch(() => {});
  }
}
