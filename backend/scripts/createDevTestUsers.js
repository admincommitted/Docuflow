// Local development only: creates / refreshes two test users in the DEV copy (BPM_DB_DEV) so login and page
// permissions can be tried without anyone's real password. Their emails and passwords are read from backend/.env
// (DEV_ADMIN_EMAIL / DEV_ADMIN_PASSWORD, DEV_IMPORT_EMAIL / DEV_IMPORT_PASSWORD). Refuses to run on any other database.
import { eq } from 'drizzle-orm';
import { checkDatabase, closeDatabase, db } from '../src/config/database.js';
import { users } from '../src/db/schema/index.js';

const DEV_DATABASE = 'BPM_DB_DEV';

const TEST_USERS = [
  { email: process.env.DEV_ADMIN_EMAIL, password: process.env.DEV_ADMIN_PASSWORD, name: 'Docuflow Test Admin', designation: 'ADMIN' },
  { email: process.env.DEV_IMPORT_EMAIL, password: process.env.DEV_IMPORT_PASSWORD, name: 'Docuflow Test Import', designation: 'IMPORT' },
];

async function upsertTestUser({ email, password, name, designation }) {
  if (!email || !password) throw new Error('DEV_*_EMAIL / DEV_*_PASSWORD missing in backend/.env');
  const values = {
    userName: name,
    password,
    mob: '0000000000',
    email,
    branch: 'TEST',
    department: 'TEST',
    designation,
    accessRole: designation,
    status: '1',
    createdBy: 'docuflow-dev-script',
    createdDateTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
  };
  const [existing] = await db.select({ id: users.userId }).from(users).where(eq(users.email, email));
  if (existing) await db.update(users).set(values).where(eq(users.userId, existing.id));
  else await db.insert(users).values(values);
  console.log(`${existing ? 'updated' : 'created'}: ${email} (${designation})`);
}

try {
  const { databaseName } = await checkDatabase();
  if (databaseName !== DEV_DATABASE) throw new Error(`Refusing to write test users into ${databaseName}`);
  for (const testUser of TEST_USERS) await upsertTestUser(testUser);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
