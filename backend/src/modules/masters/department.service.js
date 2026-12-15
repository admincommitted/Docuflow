import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { branch, department } from '../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/http/index.js';
import { execObjects, isActive, istNow, stamp, upper } from './common.js';

// Department Master / Report (old /Department): a department belongs to a branch by the branch NAME.

export async function listDepartments() {
  const rows = await db
    .select({
      id: department.departmentId,
      name: department.departmentName,
      branchName: department.branchName,
      status: department.status,
      createdBy: department.createdBy,
      created: department.createdDateTime,
      updatedBy: department.updatedBy,
      updated: department.updatedDateTime,
    })
    .from(department)
    .orderBy(asc(department.branchName), asc(department.departmentName));
  return rows.map(({ status, created, updated, ...row }) => ({
    ...row,
    active: isActive(status),
    created: stamp(created),
    updated: stamp(updated),
  }));
}

async function findDepartment(id) {
  const [row] = await db.select({ status: department.status }).from(department).where(eq(department.departmentId, id));
  if (!row) throw new NotFoundError('Department not found');
  return row;
}

async function checkInput({ name, branchName }, exceptId) {
  const [known] = await db.select({ id: branch.branchId }).from(branch).where(eq(branch.branchName, branchName));
  if (!known) throw new BadRequestError('Pick a branch from the list');
  const [twin] = await db
    .select({ id: department.departmentId })
    .from(department)
    .where(
      and(
        eq(department.departmentName, name),
        eq(department.branchName, branchName),
        exceptId ? ne(department.departmentId, exceptId) : undefined,
      ),
    );
  if (twin) throw new ConflictError(`${name} already exists in ${branchName}`);
}

export async function createDepartment(input, userName) {
  const values = { name: upper(input.name), branchName: upper(input.branchName) };
  await checkInput(values);
  await execObjects(sql`EXEC insert_department @department_name = ${values.name}, @branch_name = ${values.branchName},
    @created_by = ${userName}, @created_date_time = ${istNow()}, @status = ${'1'}`);
}

export async function updateDepartment(id, input, userName) {
  const current = await findDepartment(id);
  const values = { name: upper(input.name), branchName: upper(input.branchName) };
  await checkInput(values, id);
  await execObjects(sql`EXEC update_department @department_id = ${id}, @department_name = ${values.name},
    @branch_name = ${values.branchName}, @updated_by = ${userName}, @updated_date_time = ${istNow()},
    @status = ${current.status ?? '1'}`);
}

export async function setDepartmentActive(id, active) {
  await findDepartment(id);
  if (active) await execObjects(sql`EXEC Active_department @department_id = ${id}`);
  else await execObjects(sql`EXEC inactive_department @department_id = ${id}`);
}
