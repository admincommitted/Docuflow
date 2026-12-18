import mssql from 'mssql';
import { drizzle } from 'drizzle-orm/node-mssql';
import { sql } from 'drizzle-orm';
import { env } from './env.js';

const POOL = { max: 20, min: 0, idleTimeoutMillis: 30000 };
const REQUEST_TIMEOUT_MS = 120000;
// a failed statement inside a transaction rolls the whole transaction back; a read waiting on a lock gives up after 30 s
const SESSION_SETTINGS_SQL = 'SET XACT_ABORT ON; SET LOCK_TIMEOUT 30000;';

const { host, port, instanceName, name, user, password, encrypt } = env.database;

export const pool = new mssql.ConnectionPool({
  server: host,
  port: instanceName ? undefined : port,
  database: name,
  user,
  password,
  pool: POOL,
  requestTimeout: REQUEST_TIMEOUT_MS,
  options: { encrypt, trustServerCertificate: true, instanceName },
});

pool.on('error', (error) => console.error('[DB] pool error:', error.message));

/**
 * Drizzle on the shared pool. Tables come from src/db/schema/ (one file per area); raw SQL and stored procedures through
 * db.execute(sql`EXEC proc @id = ${id}`, 'objects'), which gives the rows as plain objects.
 */
export const db = drizzle({ client: pool });

export const databaseLabel = () => `${host}${instanceName ? `\\${instanceName}` : ''} / ${name}`;

let connecting = null; // one connect at a time, shared by every request that finds the pool closed

/**
 * Opens the pool when it is not open: at start SQL Server may still be starting (PC just switched on), or the link
 * dropped later (SQL Server restarted, laptop slept). Every API request calls this, so the next click reconnects.
 */
export function ensureDatabase() {
  if (pool.connected) return Promise.resolve();
  connecting ??= pool
    .connect()
    .then(() => undefined)
    .finally(() => {
      connecting = null;
    });
  return connecting;
}

/** Opens the pool and runs one small query; throws when the database cannot be reached. */
export async function checkDatabase() {
  if (!user || !password || !name) {
    throw new Error('DB_NAME, DB_USER and DB_PASSWORD must be set in backend/.env');
  }
  await ensureDatabase();
  await pool.request().batch(SESSION_SETTINGS_SQL);
  const [row] = await db.execute(sql`SELECT DB_NAME() AS databaseName, @@VERSION AS serverVersion`, 'objects');
  return row;
}

export async function closeDatabase() {
  if (pool.connected) await pool.close();
}
