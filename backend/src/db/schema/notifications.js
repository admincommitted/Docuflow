// E-mail notification masters.
import { mssqlTable, varchar, int, bit, primaryKey } from 'drizzle-orm/mssql-core';

export const emailNotificationMaster = mssqlTable(
  'emailNotificationMaster',
  {
    id: int().identity({ seed: 1, increment: 1 }),
    clientId: int(),
    clientName: varchar({ length: 250 }),
    emailNotificationTypeId: int(),
    emailNotificationTypeName: varchar({ length: 250 }),
    sendTo: varchar({ length: 250 }),
    sendCC: varchar({ length: 'max' }),
    recordType: varchar({ length: 10 }),
    status: bit(),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__emailNot__3213E83F52D50AFD' })],
);

export const emailNotificationType = mssqlTable(
  'emailNotificationType',
  {
    id: int().identity({ seed: 1, increment: 1 }),
    name: varchar({ length: 250 }),
    recordType: varchar({ length: 10 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__emailNot__3213E83FBA96645F' })],
);
