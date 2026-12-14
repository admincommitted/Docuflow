import { mssqlTable, varchar, int, datetime, bit, char, primaryKey } from 'drizzle-orm/mssql-core';

export const branch = mssqlTable(
  'branch',
  {
    branchId: int('branch_id').identity({ seed: 1, increment: 1 }),
    branchName: varchar('branch_name', { length: 100 }).notNull(),
    createdBy: varchar('created_by', { length: 200 }),
    createdDateTime: datetime('created_Date_Time', { mode: 'string' }),
    updatedBy: varchar('updated_by', { length: 200 }),
    updatedDateTime: datetime('updated_date_time', { mode: 'string' }),
    status: char({ length: 1 }),
    branchCode: varchar('branch_code', { length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.branchId], name: 'PK__branch__E55E37DE97E6E1C7' })],
);

export const department = mssqlTable(
  'department',
  {
    departmentId: int('department_id').identity({ seed: 1, increment: 1 }),
    departmentName: varchar('department_name', { length: 100 }).notNull(),
    branchName: varchar('branch_name', { length: 100 }).notNull(),
    createdBy: varchar('created_by', { length: 200 }),
    createdDateTime: datetime('created_Date_Time', { mode: 'string' }),
    updatedBy: varchar('updated_by', { length: 200 }),
    updatedDateTime: datetime('updated_date_time', { mode: 'string' }),
    status: char({ length: 1 }),
    departmentCode: varchar('department_code', { length: 5 }),
  },
  (table) => [primaryKey({ columns: [table.departmentId], name: 'PK__departme__C22324227B9A590F' })],
);

export const menuHead = mssqlTable(
  'menuHead',
  {
    id: int().identity({ seed: 1, increment: 1 }),
    userId: int(),
    username: varchar({ length: 100 }),
    menuName: varchar({ length: 100 }),
    created: datetime({ mode: 'string' }),
    createdBy: varchar({ length: 100 }),
    updated: datetime({ mode: 'string' }),
    updatedBy: varchar({ length: 100 }),
    status: bit(),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__menuHead__3213E83F9ECF90A5' })],
);

export const subMenuHead = mssqlTable(
  'subMenuHead',
  {
    id: int().identity({ seed: 1, increment: 1 }),
    menuHeadId: int(),
    userId: int(),
    username: varchar({ length: 100 }),
    menuName: varchar({ length: 100 }),
    subMenuName: varchar({ length: 100 }),
    canView: bit(),
    canDelete: bit(),
    canModify: bit(),
    canAdd: bit(),
    created: datetime({ mode: 'string' }),
    createdBy: varchar({ length: 100 }),
    updated: datetime({ mode: 'string' }),
    updatedBy: varchar({ length: 100 }),
    status: bit(),
    subMenuActionName: varchar({ length: 50 }),
    subMenuControllerName: varchar({ length: 50 }),
  },
  (table) => [primaryKey({ columns: [table.id], name: 'PK__subMenuH__3213E83FEB33DF7C' })],
);

export const users = mssqlTable(
  'users',
  {
    userId: int('user_id').identity({ seed: 1, increment: 1 }),
    userName: varchar('user_name', { length: 200 }).notNull(),
    password: varchar({ length: 'max' }).notNull(),
    mob: varchar({ length: 10 }).notNull(),
    email: varchar({ length: 200 }).notNull(),
    branch: varchar({ length: 100 }).notNull(),
    department: varchar({ length: 100 }).notNull(),
    designation: varchar({ length: 100 }).notNull(),
    createdBy: varchar('created_by', { length: 200 }),
    createdDateTime: datetime('created_Date_Time', { mode: 'string' }),
    updatedBy: varchar('updated_by', { length: 200 }),
    updatedDateTime: datetime('updated_date_time', { mode: 'string' }),
    status: char({ length: 1 }),
    rptPerson1: varchar('rpt_Person1', { length: 200 }),
    rptPerson2: varchar('rpt_Person2', { length: 200 }),
    smtpPass: varchar({ length: 'max' }),
    accessRole: varchar({ length: 'max' }),
  },
  (table) => [primaryKey({ columns: [table.userId], name: 'PK__users__B9BE370F9768B8AF' })],
);
