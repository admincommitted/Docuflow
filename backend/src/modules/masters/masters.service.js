import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { cargoType, charges, statusSegment } from '../../db/schema/index.js';
import { ConflictError, NotFoundError } from '../../core/http/index.js';
import { stamp } from './common.js';

// Masters behind the Expense Filling and Daily Status screens (old ChargesMaster, CargoType, StatusSegmentMaster).
// The old app wrote these tables with Entity Framework (no stored procedures), so plain drizzle queries here.

const istNow = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

// ---------- Charges ----------
const chargeColumns = {
  id: charges.chargeId,
  name: charges.chargeName,
  subName: charges.subChargeName,
  subHead: charges.subChargeNameHead,
  approveByDirector: charges.approveByDirector,
  directToBill: charges.willDirectSndFrmExpToBill,
  active: charges.status,
  createdBy: charges.createdBy,
  created: charges.createdDateTime,
  updatedBy: charges.updatedBy,
  updated: charges.updatedDateTime,
};

// datetime columns as 'yyyy-mm-dd hh:mm', as the other masters send them
const withStamps = (rows) => rows.map((row) => ({ ...row, created: stamp(row.created), updated: stamp(row.updated) }));

export const listCharges = async () =>
  withStamps(await db.select(chargeColumns).from(charges).orderBy(asc(charges.chargeName)));

async function assertChargeUnique({ name, subName, subHead }, exceptId) {
  const [twin] = await db
    .select({ id: charges.chargeId })
    .from(charges)
    .where(
      and(
        eq(charges.chargeName, name),
        sql`ISNULL(${charges.subChargeName}, '') = ${subName ?? ''}`,
        sql`ISNULL(${charges.subChargeNameHead}, '') = ${subHead ?? ''}`,
        exceptId ? ne(charges.chargeId, exceptId) : undefined,
      ),
    );
  if (twin) throw new ConflictError('This charge (name / sub name / head) already exists');
}

const chargeValues = (input) => ({
  chargeName: input.name,
  subChargeName: input.subName ?? '',
  subChargeNameHead: input.subHead ?? '',
  approveByDirector: input.approveByDirector,
  willDirectSndFrmExpToBill: input.directToBill,
  status: input.active,
});

export async function createCharge(input, userName) {
  await assertChargeUnique(input);
  await db
    .insert(charges)
    .values({ ...chargeValues(input), createdBy: userName, createdDateTime: istNow(), willReviewByDirector: false });
}

export async function updateCharge(id, input, userName) {
  await assertChargeUnique(input, id);
  const result = await db
    .update(charges)
    .set({ ...chargeValues(input), updatedBy: userName, updatedDateTime: istNow() })
    .output({ inserted: { id: charges.chargeId } })
    .where(eq(charges.chargeId, id));
  if (!result.length) throw new NotFoundError('Charge not found');
}

// ---------- Cargo types ----------
const cargoColumns = {
  id: cargoType.id,
  name: cargoType.cargoTypeName,
  active: cargoType.status,
  createdBy: cargoType.createdBy,
  created: cargoType.created,
  updatedBy: cargoType.updatedBy,
  updated: cargoType.updated,
};

export const listCargoTypes = async () =>
  withStamps(await db.select(cargoColumns).from(cargoType).orderBy(asc(cargoType.cargoTypeName)));

async function assertCargoUnique(name, exceptId) {
  const [twin] = await db
    .select({ id: cargoType.id })
    .from(cargoType)
    .where(and(eq(cargoType.cargoTypeName, name), exceptId ? ne(cargoType.id, exceptId) : undefined));
  if (twin) throw new ConflictError('This cargo type already exists');
}

export async function createCargoType({ name, active }, userName) {
  await assertCargoUnique(name);
  await db.insert(cargoType).values({ cargoTypeName: name, status: active, createdBy: userName, created: istNow() });
}

export async function updateCargoType(id, { name, active }, userName) {
  await assertCargoUnique(name, id);
  const result = await db
    .update(cargoType)
    .set({ cargoTypeName: name, status: active, updatedBy: userName, updated: istNow() })
    .output({ inserted: { id: cargoType.id } })
    .where(eq(cargoType.id, id));
  if (!result.length) throw new NotFoundError('Cargo type not found');
}

// ---------- Status steps (DSR daily status list) ----------
const stepColumns = {
  id: statusSegment.id,
  recordType: statusSegment.recordType,
  step: statusSegment.statusStep,
  description: statusSegment.statusDesc,
  sectionStep: statusSegment.statusSectionStep,
  section: statusSegment.statusSectionDesc,
  active: statusSegment.status,
  createdBy: statusSegment.createdBy,
  created: statusSegment.created,
  updatedBy: statusSegment.updatedBy,
  updated: statusSegment.updated,
};

export const listStatusSteps = async (recordType) =>
  withStamps(
    await db
      .select(stepColumns)
      .from(statusSegment)
      .where(eq(statusSegment.recordType, recordType))
      .orderBy(asc(statusSegment.statusStep)),
  );

const stepValues = (input) => ({
  recordType: input.recordType,
  statusStep: input.step,
  statusDesc: input.description,
  statusSectionStep: input.sectionStep,
  statusSectionDesc: input.section,
  status: input.active,
});

async function assertStepUnique({ recordType, step, description }, exceptId) {
  const [sameText] = await db
    .select({ id: statusSegment.id })
    .from(statusSegment)
    .where(
      and(
        eq(statusSegment.recordType, recordType),
        sql`UPPER(LTRIM(RTRIM(${statusSegment.statusDesc}))) = ${description.trim().toUpperCase()}`,
        exceptId ? ne(statusSegment.id, exceptId) : undefined,
      ),
    );
  if (sameText) throw new ConflictError('This status already exists.');
  const [twin] = await db
    .select({ id: statusSegment.id })
    .from(statusSegment)
    .where(
      and(
        eq(statusSegment.recordType, recordType),
        eq(statusSegment.statusStep, step),
        exceptId ? ne(statusSegment.id, exceptId) : undefined,
      ),
    );
  if (twin) throw new ConflictError(`Step ${step} already exists for ${recordType}`);
}

export async function createStatusStep(input, userName) {
  await assertStepUnique(input);
  await db.insert(statusSegment).values({ ...stepValues(input), createdBy: userName, created: istNow() });
}

export async function updateStatusStep(id, input, userName) {
  await assertStepUnique(input, id);
  const result = await db
    .update(statusSegment)
    .set({ ...stepValues(input), updatedBy: userName, updated: istNow() })
    .output({ inserted: { id: statusSegment.id } })
    .where(eq(statusSegment.id, id));
  if (!result.length) throw new NotFoundError('Status step not found');
}
