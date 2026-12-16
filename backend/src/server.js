import http from 'node:http';
import { env } from './config/env.js';
import { checkDatabase, closeDatabase, databaseLabel } from './config/database.js';
import { runDbSetup } from './config/dbSetup.js';
import { createApp } from './app.js';
import { warmDashboardCache } from './modules/dashboard/dashboard.service.js';

process.on('unhandledRejection', (reason) => console.error('[Global] Unhandled Rejection:', reason));

// the API starts even when the database is not reachable yet (e.g. before the copy is made); /api/health shows why
async function connectDatabase() {
  try {
    const { databaseName } = await checkDatabase();
    console.log(`MS SQL connected: ${databaseLabel()} (${databaseName})`);
    warmDashboardCache();
  } catch (error) {
    console.warn(`[DB] Not connected (${databaseLabel()}): ${error.message}`);
  }
}

async function startServer() {
  // first bring the database up to date (new df_ tables, indexes), then open the API
  await runDbSetup();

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
    await closeDatabase();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer();
