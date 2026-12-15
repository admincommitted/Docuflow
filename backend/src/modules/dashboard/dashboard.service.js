import { sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { warmAnalytics } from './analytics.service.js';

// countDashboard runs ~20 counts over the big tables (~1 s). The numbers are the same for every user, so one copy is
// kept in memory: a request gets it at once, and when it is older than FRESH_MS it is refreshed in the background.
const FRESH_MS = 60 * 1000;

let cached = null; // { counts, loadedAt }
let loading = null; // the running refresh, shared by all requests that wait for it

async function loadCounts() {
  const rows = await db.execute(sql`EXEC countDashboard`, 'objects');
  const counts = rows.map((row) => ({ key: row.reference, label: row.label, value: Number(row.value) || 0 }));
  cached = { counts, loadedAt: new Date() };
  return cached;
}

function refresh() {
  loading ??= loadCounts().finally(() => {
    loading = null;
  });
  return loading;
}

/** The 19 counters of the old dashboard (countDashboard: today's numbers for all branches) and when they were read. */
export async function getCounts({ force = false } = {}) {
  if (!cached || force) return refresh();
  if (Date.now() - cached.loadedAt.getTime() > FRESH_MS) refresh().catch(() => {});
  return cached;
}

/** Called when the server starts so the first user does not wait. */
export function warmDashboardCache() {
  refresh()
    .catch(() => {})
    .finally(() => warmAnalytics());
}
