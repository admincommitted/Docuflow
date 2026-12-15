import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { branch, department, users } from '../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/http/index.js';
import { rolesOf } from '../auth/permissions.js';
import { execObjects, isActive, istNow, stamp, upper } from './common.js';

// User Master / Report (old /User): writes go through the old procedures. Passwords stay plain text, as the old
// login (Validate_User) compares them as they are; they and the SMTP password never leave the server.

export const DESIGNATIONS = [
  'DIRECTOR',
  'ADMIN',
  'HR',
  'IMPORT',
  'EXPORT',
  'ACCOUNT',
  'BILLING',
  'WAREHOUSE',
  'COURIER',
  'COURIER DISPATCH',
  'OPERATION',
];

const userColumns = {
  id: users.userId,
  name: users.userName,
  email: users.email,
  mobile: users.mob,
  branch: users.branch,
  department: users.department,
  designation: users.designation,
  accessRole: users.accessRole,
  reportPerson1: users.rptPerson1,
  reportPerson2: users.rptPerson2,
  hasSmtp: sql`CASE WHEN LEN(ISNULL(${users.smtpPass}, '')) > 0 THEN 1 ELSE 0 END`,
  status: users.status,
  createdBy: users.createdBy,
  created: users.createdDateTime,
  updatedBy: users.updatedBy,
  updated: users.updatedDateTime,
};

const toUser = ({ status, created, updated, hasSmtp, ...row }) => ({
  ...row,
  department: row.department?.trim() || '',
  roles: rolesOf(row),
  hasSmtp: Boolean(Number(hasSmtp)),
  active: isActive(status),
  created: stamp(created),
  updated: stamp(updated),
});

export async function listUsers() {
  const rows = await db.select(userColumns).from(users).orderBy(asc(users.userName));
  return rows.map(toUser);
}

export async function findUser(id) {
  const [row] = await db
    .select({ ...userColumns, password: users.password, smtpPass: users.smtpPass })
    .from(users)
    .where(eq(users.userId, id));
  if (!row) throw new NotFoundError('User not found');
  return row;
}

export async function listOptions() {
  const active = (column) => sql`LTRIM(RTRIM(ISNULL(${column}, ''))) = '1'`;
  const [branches, departments, people] = await Promise.all([
    db.select({ name: branch.branchName }).from(branch).where(active(branch.status)).orderBy(asc(branch.branchName)),
    db
      .select({ name: department.departmentName, branchName: department.branchName })
      .from(department)
      .where(active(department.status))
      .orderBy(asc(department.departmentName)),
    db.select({ name: users.userName }).from(users).where(active(users.status)).orderBy(asc(users.userName)),
  ]);
  return {
    branches: [...new Set(branches.map((row) => row.name))],
    departments,
    users: [...new Set(people.map((row) => row.name))],
    designations: DESIGNATIONS,
  };
}

async function assertEmailFree(email, exceptId) {
  const [twin] = await db
    .select({ id: users.userId, name: users.userName })
    .from(users)
    .where(
      and(
        sql`UPPER(LTRIM(RTRIM(${users.email}))) = ${email.toUpperCase()}`,
        exceptId ? ne(users.userId, exceptId) : undefined,
      ),
    );
  if (twin) throw new ConflictError(`E-mail ${email} is already used by ${twin.name}`);
}

const cleanRoles = (roles, designation) => {
  const picked = [...new Set((roles || []).map(upper).filter((role) => DESIGNATIONS.includes(role)))];
  return (picked.length ? picked : [designation]).join(',');
};

const fieldsOf = (input) => {
  const designation = upper(input.designation);
  return {
    name: upper(input.name),
    email: input.email.trim(),
    mobile: input.mobile,
    branch: upper(input.branch),
    department: upper(input.department) || '',
    designation,
    accessRole: cleanRoles(input.roles, designation),
    reportPerson1: upper(input.reportPerson1) || '',
    reportPerson2: upper(input.reportPerson2) || '',
  };
};

export async function createUser(input, userName) {
  if (!input.password) throw new BadRequestError('Password is required');
  const user = fieldsOf(input);
  await assertEmailFree(user.email);
  const [created] = await execObjects(sql`EXEC insert_user @user_name = ${user.name}, @password = ${input.password},
    @smtpPass = ${input.smtpPass || ''}, @mob = ${user.mobile}, @email = ${user.email}, @branch = ${user.branch},
    @department = ${user.department}, @designation = ${user.designation}, @created_by = ${userName},
    @created_Date_Time = ${istNow()}, @status = ${'1'}, @rpt_Person1 = ${user.reportPerson1},
    @rpt_Person2 = ${user.reportPerson2}, @accessRole = ${user.accessRole}`);
  return created ? Number(Object.values(created)[0]) : null;
}

/** Blank password / SMTP password keep the stored ones; the status stays (the old update made the user active). */
export async function updateUser(id, input, userName) {
  const current = await findUser(id);
  const user = fieldsOf(input);
  await assertEmailFree(user.email, id);
  await execObjects(sql`EXEC update_user @user_id = ${id}, @user_name = ${user.name},
    @password = ${input.password || current.password}, @smtpPass = ${input.smtpPass || current.smtpPass || ''},
    @mob = ${user.mobile}, @email = ${user.email}, @branch = ${user.branch}, @department = ${user.department},
    @designation = ${user.designation}, @updated_by = ${userName}, @updated_date_time = ${istNow()},
    @status = ${current.status ?? '1'}, @rpt_Person1 = ${user.reportPerson1}, @rpt_Person2 = ${user.reportPerson2},
    @accessRole = ${user.accessRole}`);
}

export async function setUserActive(id, active, currentUserId) {
  if (!active && Number(id) === Number(currentUserId)) throw new BadRequestError('You cannot disable your own login');
  await findUser(id);
  if (active) await execObjects(sql`EXEC Active_User @user_id = ${id}`);
  else await execObjects(sql`EXEC Inactive_User @user_id = ${id}`);
}
