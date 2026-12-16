// npm run db:setup - runs backend/db/sql/*.sql on the database in backend/.env (never on the live BPM_DB).
// The API runs the same setup by itself every time it starts.
import { closeDatabase } from '../src/config/database.js';
import { runDbSetup } from '../src/config/dbSetup.js';

const { ok } = await runDbSetup();
await closeDatabase();
process.exitCode = ok ? 0 : 1;
