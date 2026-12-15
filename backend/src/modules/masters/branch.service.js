import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { branch, department, users } from '../../db/schema/index.js';
import { ConflictError, NotFoundError } from '../../core/http/index.js';
import { execObjects, isActive, istNow, stamp, upper } from './common.js';

// Branch Master / Report (old /Branch): writes go through the old procedures, so the old app sees the same rows.

const toBranch = (row) => ({
  id: row.id,
  name: row.name,
  code: row.code,
  active: isActive(row.status),
  createdBy: row.createdBy,
  created: stamp(row.created),
  updatedBy: row.updatedBy,
  updated: stamp(row.updated),
});

export async function listBranches() {
  const rows = await db
    .select({
      id: branch.branchId,
      name: branch.branchName,
      code: branch.branchCode,
      status: branch.status,
      createdBy: branch.createdBy,
      created: branch.createdDateTime,
      updatedBy: branch.updatedBy,
      updated: branch.updatedDateTime,
    })
    .from(branch)
    .orderBy(asc(branch.branchName));
  return rows.map(toBranch);
}

async function findBranch(id) {
  const [row] = await db
    .select({ name: branch.branchName, status: branch.status })
    .from(branch)
    .where(eq(branch.branchId, id));
  if (!row) throw new NotFoundError('Branch not found');
  return row;
}

async function assertUnique(name, exceptId) {
  const [twin] = await db
    .select({ id: branch.branchId })
    .from(branch)
    .where(and(eq(branch.branchName, name), exceptId ? ne(branch.branchId, exceptId) : undefined));
  if (twin) throw new ConflictError(`Branch ${name} already exists`);
}

export async function createBranch(input, userName) {
  const name = upper(input.name);
  await assertUnique(name);
  await execObjects(sql`EXEC insert_branch @branch_name = ${name}, @branch_code = ${upper(input.code) ?? ''},
    @created_by = ${userName}, @created_date_time = ${istNow()}, @status = ${'1'}`);
}

/**
 * Departments and users keep the branch NAME (not its id), so a rename is carried over to them too.
 * The status stays as it is (the old update made every edited branch active again).
 */
export async function updateBranch(id, input, userName) {
  const current = await findBranch(id);
  const name = upper(input.name);
  await assertUnique(name, id);
  await execObjects(sql`EXEC update_branch @branch_id = ${id}, @branch_name = ${name},
    @branch_code = ${upper(input.code) ?? ''}, @updated_by = ${userName}, @updated_date_time = ${istNow()},
    @status = ${current.status ?? '1'}`);
  if (current.name !== name) {
    await db.update(department).set({ branchName: name }).where(eq(department.branchName, current.name));
    await db.update(users).set({ branch: name }).where(eq(users.branch, current.name));
  }
}

export async function setBranchActive(id, active) {
  await findBranch(id);
  if (active) await execObjects(sql`EXEC Active_branch @branch_id = ${id}`);
  else await execObjects(sql`EXEC inactive_branch @branch_id = ${id}`);
}
