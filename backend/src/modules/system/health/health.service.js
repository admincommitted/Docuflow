import { checkDatabase, databaseLabel } from '../../../config/database.js';

export async function getHealth() {
  try {
    const { databaseName } = await checkDatabase();
    return { api: 'ok', database: { connected: true, name: databaseName, server: databaseLabel() } };
  } catch (error) {
    return { api: 'ok', database: { connected: false, server: databaseLabel(), error: error.message } };
  }
}
