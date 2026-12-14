import { checkDatabase, closeDatabase, databaseLabel } from '../src/config/database.js';

try {
  const { databaseName, serverVersion } = await checkDatabase();
  console.log(`Connected to ${databaseLabel()}`);
  console.log(`Database: ${databaseName}`);
  console.log(`Server:   ${String(serverVersion).split('\n')[0]}`);
} catch (error) {
  console.error(`Could not connect to ${databaseLabel()}: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
