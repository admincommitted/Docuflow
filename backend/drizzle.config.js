import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

// Only `drizzle-kit pull` is used (it writes ./drizzle/schema.ts; copy changes into src/db/schema/<area>.js by hand).
// Never run `push` or `migrate` - the tables must stay exactly as the old system has them.
export default defineConfig({
  dialect: 'mssql',
  out: './drizzle',
  schema: './src/db/schema/index.js',
  dbCredentials: {
    server: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 1433,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: { encrypt: process.env.DB_ENCRYPT === 'true', trustServerCertificate: true },
  },
});
