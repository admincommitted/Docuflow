import http from 'node:http';
import { env } from './config/env.js';
import { checkDatabase, closeDatabase, databaseLabel } from './config/database.js';
import { runDbSetup } from './config/dbSetup.js';
import { createApp } from './app.js';
import { warmDashboardCache } from './modules/dashboard/dashboard.service.js';
import { startMailImport, stopMailImport } from './modules/customs/mailImport/mailWatcher.js';
import { warmDocsIndex } from './modules/customs/operation/operation.docsIndex.js';
import { warmJobIndex } from './modules/customs/operation/operation.jobIndex.js';
import { warmQuotationPorts } from './modules/masters/quotation.service.js';

const WARM_DELAY_MS = 3000;
const RETRY_MS = 15000; // SQL Server can start later than PM2 when the PC switches on
let setupDone = false;

process.on('unhandledRejection', (reason) => console.error('[Global] Unhandled Rejection:', reason));

// the API starts even when the database is not reachable yet (e.g. before the copy is made); /api/health shows why
async function connectDatabase() {
  try {
    const { databaseName } = await checkDatabase();
    console.log(`MS SQL connected: ${databaseLabel()} (${databaseName})`);
    // the setup could not run while the database was down: run it now
    if (!setupDone) setupDone = (await runDbSetup()).ok;
    warmDashboardCache();
    // the in-memory lists behind the job search, party summary and missing-documents badge, after the dashboard
    setTimeout(() => warmJobIndex().finally(() => warmDocsIndex()).finally(() => warmQuotationPorts()), WARM_DELAY_MS);
    startMailImport();
  } catch (error) {
    console.warn(`[DB] Not connected (${databaseLabel()}): ${error.message}. Trying again in ${RETRY_MS / 1000} s.`);
    setTimeout(connectDatabase, RETRY_MS);
  }
}

async function startServer() {
  // first bring the database up to date (new df_ tables, indexes), then open the API
  setupDone = (await runDbSetup()).ok;

  const server = http.createServer(createApp());
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE')
      console.error(`Port ${env.port} is already in use. Close the other app or change PORT in .env.`);
    else console.error('[Server]', error.message);
    process.exit(1);
  });
  server.listen(env.port, () => console.log(`Docuflow API running on http://localhost:${env.port}`));
  await connectDatabase();

  const shutdown = async () => {
    server.close();
    await stopMailImport();
    await closeDatabase();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer();
