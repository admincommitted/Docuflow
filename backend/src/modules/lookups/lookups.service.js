import { asc, eq } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { cargoType, clients, users } from '../../db/schema/index.js';

// Short id + name lists for the dropdowns. The old app sent the whole users table (passwords included) to the
// browser for these; here only the id and the name leave the server.

export const clientOptions = () =>
  db
    .select({ id: clients.clientId, name: clients.clientName })
    .from(clients)
    .where(eq(clients.status, '1'))
    .orderBy(asc(clients.clientName));

export const userOptions = () =>
  db
    .select({ id: users.userId, name: users.userName })
    .from(users)
    .where(eq(users.status, '1'))
    .orderBy(asc(users.userName));

export const cargoTypeOptions = () =>
  db
    .select({ id: cargoType.id, name: cargoType.cargoTypeName })
    .from(cargoType)
    .where(eq(cargoType.status, true))
    .orderBy(asc(cargoType.cargoTypeName));
