import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/mssql-core';
import { db } from '../../config/database.js';
import {
  cargoType,
  charges,
  clients,
  quotationMaster,
  quotationMasterCharge,
  quotationMasterChargeSlab,
} from '../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/http/index.js';
import { EXPIRING_DAYS } from './quotation.validation.js';
import { execObjects, istNow, stamp } from './common.js';
import { cardRowsFor, estimateCard } from './quotation.calc.js';
import { BLOCK_RULES, fromChargeRow, OPEN_SLAB_TO, ruleText, toChargeColumns } from './quotation.rules.js';

// Quotation = the rate card agreed with one client (old Quotation Master + Quotation View, one page now).
// Written to the same three tables in the old formats, so the old billing procedures read new cards unchanged.
// New here: edit, copy, audit columns, cargoTypeName, status saved as active, and no two active cards may overlap.

const subClients = alias(clients, 'subClients');

const AUDIT_NAME_MAX = 50;
const auditName = (name) => String(name || '').slice(0, AUDIT_NAME_MAX);

const ymd = (value) => (value ? String(value).slice(0, 10) : null);
const dmy = (value) => (value ? ymd(value).split('-').reverse().join('-') : '');
const portsOf = (text) =>
  String(text || '')
    .split(',')
    .map((port) => port.trim())
    .filter(Boolean);

const headerColumns = {
  id: quotationMaster.id,
  clientId: quotationMaster.clientId,
  clientName: clients.clientName,
  subClientId: quotationMaster.subClientId,
  subClientName: subClients.clientName,
  type: quotationMaster.shipmentType,
  mode: quotationMaster.shipmentMode,
  cargoTypeId: quotationMaster.cargoTypeId,
  // the old app never filled cargoTypeName: read the name from the cargo type itself
  cargoTypeName: sql`COALESCE(${cargoType.cargoTypeName}, ${quotationMaster.cargoTypeName})`,
  containerType: quotationMaster.containerType,
  containerSize: quotationMaster.containerSize,
  shipmentPort: quotationMaster.shipmentPort,
  validFrom: quotationMaster.quotCreated,
  validTo: quotationMaster.quotValidUpto,
  status: quotationMaster.status,
  createdBy: quotationMaster.createdBy,
  created: quotationMaster.created,
  updatedBy: quotationMaster.updatedBy,
  updated: quotationMaster.updated,
};

const headerQuery = (columns = headerColumns) =>
  db
    .select(columns)
    .from(quotationMaster)
    .leftJoin(clients, eq(clients.clientId, quotationMaster.clientId))
    .leftJoin(subClients, eq(subClients.clientId, quotationMaster.subClientId))
    .leftJoin(cargoType, eq(cargoType.id, quotationMaster.cargoTypeId));

const toHeader = ({ shipmentPort, validFrom, validTo, status, created, updated, ...row }) => ({
  ...row,
  ports: portsOf(shipmentPort),
  validFrom: ymd(validFrom),
  validTo: ymd(validTo),
  active: status === true,
  created: stamp(created),
  updated: stamp(updated),
});

/** List with the filter card's filters (the table is small: the page pages it itself). */
export async function listQuotations({ clientId, type, mode, status, validOn, expiry, search }) {
  const needle = search ? `%${search}%` : null;
  const today = istNow().slice(0, 10);
  const rows = await headerQuery({
    ...headerColumns,
    lineCount:
      sql`(SELECT COUNT(*) FROM quotationMasterCharge c WHERE c.quotationMasterId = [quotationMaster].[id])`.mapWith(
        Number,
      ),
  })
    .where(
      and(
        clientId ? eq(quotationMaster.clientId, clientId) : undefined,
        type ? eq(quotationMaster.shipmentType, type) : undefined,
        mode ? eq(quotationMaster.shipmentMode, mode) : undefined,
        status === 'active' || expiry === 'expiring' ? eq(quotationMaster.status, true) : undefined,
        expiry === 'expired' ? sql`${quotationMaster.quotValidUpto} < CAST(${today} AS date)` : undefined,
        expiry === 'expiring'
          ? sql`${quotationMaster.quotValidUpto} >= CAST(${today} AS date) AND ${quotationMaster.quotValidUpto} < DATEADD(day, ${EXPIRING_DAYS + 1}, CAST(${today} AS date))`
          : undefined,
        status === 'inactive' ? or(eq(quotationMaster.status, false), isNull(quotationMaster.status)) : undefined,
        validOn
          ? sql`${quotationMaster.quotCreated} <= CAST(${validOn} AS date) AND ${quotationMaster.quotValidUpto} >= CAST(${validOn} AS date)`
          : undefined,
        needle
          ? or(
              sql`${clients.clientName} LIKE ${needle}`,
              sql`${subClients.clientName} LIKE ${needle}`,
              sql`${quotationMaster.shipmentPort} LIKE ${needle}`,
              sql`${cargoType.cargoTypeName} LIKE ${needle}`,
              sql`CAST(${quotationMaster.id} AS varchar(12)) = ${search}`,
            )
          : undefined,
      ),
    )
    .orderBy(asc(clients.clientName), desc(quotationMaster.quotCreated), desc(quotationMaster.id));
  return rows.map(toHeader);
}

async function findHeader(id) {
  const [row] = await headerQuery().where(eq(quotationMaster.id, id));
  if (!row) throw new NotFoundError('Quotation not found');
  return toHeader(row);
}

// The client block of the printed card, read with the header: the client's first active address (contact, phone,
// e-mail, GSTIN of that address), falling back to the client's own GSTIN / mobile / e-mail.
const clientBlockColumns = {
  clientGstNo: clients.gstNo,
  clientMobile: clients.clientMob,
  clientEmail: clients.clientEmail,
  clientLegalName: clients.legalNameOfBussiness,
  clientAddress: sql`(SELECT TOP 1 a.contact_person AS contactPerson, a.address_line_1 AS line1, a.address_line_2 AS line2,
      a.city, a.state, a.pincode, a.country, a.mob1 AS mobile, a.email1 AS email, a.addGST AS gstNo
    FROM clients_address a WHERE a.client_id = [quotationMaster].[clientId] AND ISNULL(a.status, '1') = '1'
    ORDER BY a.id FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)`,
};

const clean = (value) => {
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed || null;
};

function toClientBlock({ clientGstNo, clientMobile, clientEmail, clientLegalName, clientAddress }) {
  let address = {};
  try {
    address = clientAddress ? JSON.parse(clientAddress) : {};
  } catch {
    address = {};
  }
  const place = [address.city, address.state].map(clean).filter(Boolean).join(', ');
  return {
    legalName: clean(clientLegalName),
    address: [address.line1, address.line2, [place, clean(address.pincode)].filter(Boolean).join(' - ')]
      .map(clean)
      .filter(Boolean),
    gstNo: clean(address.gstNo) || clean(clientGstNo),
    contactPerson: clean(address.contactPerson),
    phone: clean(address.mobile) || clean(clientMobile),
    email: clean(address.email) || clean(clientEmail),
  };
}

/** Header + every line in the new form's shape, with its rule in words. */
export async function quotationDetails(id) {
  const [[headerRow], lineRows, slabRows, chargeRows] = await Promise.all([
    headerQuery({ ...headerColumns, ...clientBlockColumns }).where(eq(quotationMaster.id, id)),
    db
      .select()
      .from(quotationMasterCharge)
      .where(eq(quotationMasterCharge.quotationMasterId, id))
      .orderBy(asc(quotationMasterCharge.id)),
    db
      .select()
      .from(quotationMasterChargeSlab)
      .where(eq(quotationMasterChargeSlab.quotationMasterId, id))
      .orderBy(asc(quotationMasterChargeSlab.unitFrom), asc(quotationMasterChargeSlab.id)),
    db
      .select({ id: charges.chargeId, subHead: charges.subChargeNameHead })
      .from(charges)
      .where(
        inArray(
          charges.chargeId,
          db
            .select({ id: quotationMasterCharge.chargeId })
            .from(quotationMasterCharge)
            .where(eq(quotationMasterCharge.quotationMasterId, id)),
        ),
      ),
  ]);
  if (!headerRow) throw new NotFoundError('Quotation not found');
  const { clientGstNo, clientMobile, clientEmail, clientLegalName, clientAddress, ...headerOnly } = headerRow;
  const header = toHeader(headerOnly);
  const client = toClientBlock({ clientGstNo, clientMobile, clientEmail, clientLegalName, clientAddress });
  const subHeadOf = new Map(chargeRows.map((row) => [row.id, clean(row.subHead)?.replace(/\s+/g, ' ')]));
  const lines = lineRows.map((row) => {
    const line = fromChargeRow(
      row,
      slabRows.filter((slab) => slab.quotationMasterChargeId === row.id),
    );
    return { ...line, rule: ruleText(line), subHead: subHeadOf.get(row.chargeId) ?? null };
  });
  return { ...header, client, lines };
}

// ---------- Options for the form ----------
const PORTS_FRESH_MS = 10 * 60 * 1000;
let portsCache = { at: 0, ports: [] };
let portsLoading = null;

// reading every shipment for its port takes ~35 s on the big table, so it is done once at start-up and then again
// in the background: the form always gets the kept list at once (only the very first call ever waits)
function readPortCodes() {
  portsLoading ??= execObjects(sql`SELECT DISTINCT LTRIM(RTRIM(Port_Code)) AS code FROM Email_Configuration
    WHERE Port_Code LIKE 'IN%' AND LEN(LTRIM(RTRIM(Port_Code))) BETWEEN 5 AND 10`)
    .then((rows) => {
      portsCache = { at: Date.now(), ports: rows.map((row) => row.code.toUpperCase()).sort() };
      return portsCache.ports;
    })
    .finally(() => {
      portsLoading = null;
    });
  return portsLoading;
}

/** Port codes seen on shipments (no port table exists; the old screen had 18 fixed codes). */
async function portCodes() {
  if (!portsCache.at) return readPortCodes();
  if (Date.now() - portsCache.at >= PORTS_FRESH_MS) readPortCodes().catch(() => {});
  return portsCache.ports;
}

/** Start-up: read the port codes before anyone opens the quotation form. */
export const warmQuotationPorts = () =>
  readPortCodes().catch((error) => console.warn(`[Quotation] Port codes not read: ${error.message}`));

export async function quotationOptions() {
  const [clientRows, cargoRows, chargeRows, ports] = await Promise.all([
    db
      .select({ id: clients.clientId, name: clients.clientName, active: clients.status })
      .from(clients)
      .orderBy(asc(clients.clientName)),
    db
      .select({ id: cargoType.id, name: cargoType.cargoTypeName, active: cargoType.status })
      .from(cargoType)
      .orderBy(asc(cargoType.cargoTypeName)),
    db
      .select({
        id: charges.chargeId,
        name: charges.chargeName,
        subName: charges.subChargeName,
        subHead: charges.subChargeNameHead,
        active: charges.status,
      })
      .from(charges)
      .orderBy(asc(charges.chargeName)),
    portCodes(),
  ]);
  return {
    clients: clientRows.map((row) => ({ id: row.id, name: row.name, active: String(row.active).trim() === '1' })),
    cargoTypes: cargoRows.map((row) => ({ ...row, active: row.active === true })),
    charges: chargeRows.map(({ subName, subHead, ...row }) => ({
      ...row,
      active: row.active === true,
      hint: [subName, subHead].filter((part) => part && part.trim()).join(' / '),
    })),
    ports,
  };
}

// ---------- Checks ----------
const lineLabel = (index, name) => `Line ${index + 1}${name ? ` (${name})` : ''}`;

function checkLimits(line, fail) {
  if (line.min != null && line.max != null && line.min > line.max) fail('the minimum is above the maximum.');
}

function checkSlab(line, fail) {
  const slab = line.slab;
  if (!slab) return fail('add the slab rows.');
  if (!slab.on) fail('pick what the slab depends on.');
  if (!slab.rule) fail('pick how the slab is worked out.');
  if (BLOCK_RULES.includes(slab.rule) && !(slab.blockSize >= 1)) fail('give the block size (1 or more).');
  if (!slab.rows.length) fail('add at least one slab row.');
  slab.rows.forEach((row, index) => {
    const name = `slab ${index + 1}`;
    const last = index === slab.rows.length - 1;
    if (row.to == null && !last) fail(`${name}: only the last slab can be open ("and above").`);
    if (row.to != null && row.to < row.from) fail(`${name}: "to" is below "from".`);
    const before = slab.rows[index - 1];
    // the old procedures count whole units: the next slab starts one above the last one's end (1-150, 151-300)
    if (before && before.to != null && row.from !== before.to + 1) {
      fail(`${name} must start at ${before.to + 1} (the slab before ends at ${before.to}).`);
    }
  });
}

function checkLine(line, index, chargeById, seen) {
  const charge = chargeById.get(line.chargeId);
  const fail = (message) => {
    throw new BadRequestError(`${lineLabel(index, charge?.name)}: ${message}`);
  };
  if (!charge) fail('pick a charge from the list.');
  if (seen.has(line.chargeId)) fail('this charge is already on another line.');
  seen.add(line.chargeId);
  switch (line.basis) {
    case 'flat':
      if (line.amount == null) fail('give the amount.');
      break;
    case 'perUnit':
      if (!line.unit) fail('pick the unit the rate is for.');
      if (!line.amount) fail('give the rate per unit.');
      checkLimits(line, fail);
      break;
    case 'percent':
      if (!line.percentOf) fail('pick what the % is of.');
      if (!line.percent) fail('give the %.');
      if (line.percent > 100) fail('the % cannot be above 100.');
      checkLimits(line, fail);
      break;
    case 'slab':
      checkSlab(line, fail);
      break;
    default:
      break;
  }
}

/** Keeps only the fields of the line's basis; an empty narration becomes the rule in words. */
function cleanLine(line) {
  const keep = {
    flat: { amount: line.amount },
    perUnit: { amount: line.amount, unit: line.unit, min: line.min, max: line.max },
    percent: { percent: line.percent, percentOf: line.percentOf, min: line.min, max: line.max },
    actual: { amount: line.amount },
    slab: {
      slab: line.slab && {
        ...line.slab,
        blockSize: BLOCK_RULES.includes(line.slab.rule) ? line.slab.blockSize : null,
      },
    },
  }[line.basis];
  const clean = {
    chargeId: line.chargeId,
    basis: line.basis,
    amount: null,
    unit: null,
    percent: null,
    percentOf: null,
    min: null,
    max: null,
    slab: null,
    mandatory: line.mandatory,
    gst: line.gst,
    ...keep,
  };
  return { ...clean, narration: (line.narration || ruleText(clean)).slice(0, 500) };
}

async function checkInput(input) {
  if (input.validFrom > input.validTo) throw new BadRequestError('"Valid from" must be on or before "Valid to".');
  const [client] = await db.select({ id: clients.clientId }).from(clients).where(eq(clients.clientId, input.clientId));
  if (!client) throw new BadRequestError('Pick the client from the list.');
  if (input.subClientId) {
    const [sub] = await db
      .select({ id: clients.clientId })
      .from(clients)
      .where(eq(clients.clientId, input.subClientId));
    if (!sub) throw new BadRequestError('Pick the sub-agent from the list.');
  }
  const [cargo] = await db
    .select({ name: cargoType.cargoTypeName })
    .from(cargoType)
    .where(eq(cargoType.id, input.cargoTypeId));
  if (!cargo) throw new BadRequestError('Pick the cargo type from the list.');

  const chargeIds = [...new Set(input.lines.map((line) => line.chargeId))];
  const chargeRows = await db
    .select({ id: charges.chargeId, name: charges.chargeName })
    .from(charges)
    .where(inArray(charges.chargeId, chargeIds));
  const chargeById = new Map(chargeRows.map((row) => [row.id, row]));
  const seen = new Set();
  input.lines.forEach((line, index) => checkLine(line, index, chargeById, seen));
  return { cargoTypeName: cargo.name, chargeById, lines: input.lines.map(cleanLine) };
}

const sameText = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
const compatible = (a, b) => a == null || b == null || sameText(a, b);
const portsMeet = (a, b) => !a.length || !b.length || a.some((port) => b.includes(port));

/**
 * The billing procedure takes every active card that matches a shipment, so two matching active cards would bill a
 * charge twice. Matching = same client, sub-agent, type, mode, cargo type, container (blank = any), a shared port
 * (none = any port) and dates that meet.
 */
async function assertNoOverlap(card, exceptId, executor = db) {
  const rows = await executor
    .select({
      id: quotationMaster.id,
      subClientId: quotationMaster.subClientId,
      type: quotationMaster.shipmentType,
      mode: quotationMaster.shipmentMode,
      cargoTypeId: quotationMaster.cargoTypeId,
      containerType: quotationMaster.containerType,
      containerSize: quotationMaster.containerSize,
      shipmentPort: quotationMaster.shipmentPort,
      validFrom: quotationMaster.quotCreated,
      validTo: quotationMaster.quotValidUpto,
    })
    .from(quotationMaster)
    .where(and(eq(quotationMaster.clientId, card.clientId), eq(quotationMaster.status, true)))
    .orderBy(asc(quotationMaster.id));
  const twin = rows.find(
    (row) =>
      row.id !== exceptId &&
      (row.subClientId ?? null) === (card.subClientId ?? null) &&
      sameText(row.type, card.type) &&
      sameText(row.mode, card.mode) &&
      row.cargoTypeId === card.cargoTypeId &&
      compatible(row.containerType, card.containerType) &&
      compatible(row.containerSize, card.containerSize) &&
      portsMeet(portsOf(row.shipmentPort), card.ports) &&
      ymd(row.validFrom) <= card.validTo &&
      card.validFrom <= ymd(row.validTo),
  );
  if (twin) {
    throw new ConflictError(
      `Overlaps quotation #${twin.id} (${dmy(twin.validFrom)} to ${dmy(twin.validTo)}). Deactivate it or change the dates.`,
    );
  }
}

// ---------- Save ----------
const headerValues = (input, cargoTypeName) => ({
  clientId: input.clientId,
  subClientId: input.subClientId ?? null,
  shipmentType: input.type,
  shipmentMode: input.mode,
  cargoTypeId: input.cargoTypeId,
  cargoTypeName,
  containerType: input.containerType ?? null,
  containerSize: input.containerSize ?? null,
  // comma-joined without spaces: the procedures split it on ',' and compare each code as it is
  shipmentPort: input.ports.length ? [...new Set(input.ports)].join(',') : null,
  quotCreated: `${input.validFrom}T00:00:00`,
  quotValidUpto: `${input.validTo}T00:00:00`,
});

async function insertLines(tx, quotationId, lines, chargeById, userName, now) {
  for (const line of lines) {
    const [saved] = await tx
      .insert(quotationMasterCharge)
      .output({ id: quotationMasterCharge.id })
      .values({
        ...toChargeColumns(line, chargeById.get(line.chargeId).name),
        quotationMasterId: quotationId,
        status: true,
        created: now,
        createdBy: userName,
      });
    if (line.basis === 'slab') {
      await tx.insert(quotationMasterChargeSlab).values(
        line.slab.rows.map((row) => ({
          quotationMasterId: quotationId,
          quotationMasterChargeId: saved.id,
          unitFrom: row.from,
          unitTo: row.to ?? OPEN_SLAB_TO,
          amount: row.amount,
        })),
      );
    }
  }
}

/** New card (also "Copy as new"): saved active, so it is checked against the other active cards first. */
export async function createQuotation(input, userName) {
  const { cargoTypeName, chargeById, lines } = await checkInput(input);
  await assertNoOverlap(input);
  const now = istNow();
  const by = auditName(userName);
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(quotationMaster)
      .output({ id: quotationMaster.id })
      .values({ ...headerValues(input, cargoTypeName), status: true, created: now, createdBy: by });
    await insertLines(tx, created.id, lines, chargeById, by, now);
    return created.id;
  });
}

/** Edit in place: the header is updated and its lines / slabs replaced (no other table points at line ids). */
export async function updateQuotation(id, input, userName) {
  const current = await findHeader(id);
  const { cargoTypeName, chargeById, lines } = await checkInput(input);
  if (current.active) await assertNoOverlap(input, id);
  const now = istNow();
  const by = auditName(userName);
  await db.transaction(async (tx) => {
    await tx
      .update(quotationMaster)
      .set({ ...headerValues(input, cargoTypeName), updated: now, updatedBy: by })
      .where(eq(quotationMaster.id, id));
    await tx.delete(quotationMasterChargeSlab).where(eq(quotationMasterChargeSlab.quotationMasterId, id));
    await tx.delete(quotationMasterCharge).where(eq(quotationMasterCharge.quotationMasterId, id));
    await insertLines(tx, id, lines, chargeById, by, now);
  });
}

/** On / off. Not the old updateQuotationStatusById: its "switch the others off" never matched (NULL container). */
export async function setQuotationActive(id, active, userName) {
  const current = await findHeader(id);
  if (active && !current.active) await assertNoOverlap(current, id);
  await db
    .update(quotationMaster)
    .set({ status: active, updated: istNow(), updatedBy: auditName(userName) })
    .where(eq(quotationMaster.id, id));
}

/**
 * Renew: a copy of the card (header, every charge line and slab exactly as stored) with new dates, in one
 * transaction. disableOld switches the old card off first, inside the same transaction, so the new one does not
 * overlap it. Returns the new id.
 */
export async function renewQuotation(id, { validFrom, validTo, disableOld }, userName) {
  if (validFrom > validTo) throw new BadRequestError('"Valid from" must be on or before "Valid to".');
  const [old] = await db.select().from(quotationMaster).where(eq(quotationMaster.id, id));
  if (!old) throw new NotFoundError('Quotation not found');
  const [lineRows, slabRows] = await Promise.all([
    db
      .select()
      .from(quotationMasterCharge)
      .where(eq(quotationMasterCharge.quotationMasterId, id))
      .orderBy(asc(quotationMasterCharge.id)),
    db
      .select()
      .from(quotationMasterChargeSlab)
      .where(eq(quotationMasterChargeSlab.quotationMasterId, id))
      .orderBy(asc(quotationMasterChargeSlab.id)),
  ]);
  if (!lineRows.length) throw new BadRequestError('This quotation has no charge line to copy.');
  const now = istNow();
  const by = auditName(userName);
  const card = {
    clientId: old.clientId,
    subClientId: old.subClientId,
    type: old.shipmentType,
    mode: old.shipmentMode,
    cargoTypeId: old.cargoTypeId,
    containerType: old.containerType,
    containerSize: old.containerSize,
    ports: portsOf(old.shipmentPort),
    validFrom,
    validTo,
  };
  return db.transaction(async (tx) => {
    if (disableOld && old.status) {
      await tx
        .update(quotationMaster)
        .set({ status: false, updated: now, updatedBy: by })
        .where(eq(quotationMaster.id, id));
    }
    // read inside the transaction: the old card switched off above no longer counts
    await assertNoOverlap(card, undefined, tx);
    const { id: _oldId, created: _c, createdBy: _cb, updated: _u, updatedBy: _ub, ...header } = old;
    const [created] = await tx
      .insert(quotationMaster)
      .output({ id: quotationMaster.id })
      .values({
        ...header,
        quotCreated: `${validFrom}T00:00:00`,
        quotValidUpto: `${validTo}T00:00:00`,
        status: true,
        created: now,
        createdBy: by,
      });
    for (const { id: lineId, created: _lc, createdBy: _lcb, updated: _lu, updatedBy: _lub, ...line } of lineRows) {
      const [saved] = await tx
        .insert(quotationMasterCharge)
        .output({ id: quotationMasterCharge.id })
        .values({ ...line, quotationMasterId: created.id, created: now, createdBy: by });
      const slabs = slabRows.filter((slab) => slab.quotationMasterChargeId === lineId);
      if (slabs.length) {
        await tx.insert(quotationMasterChargeSlab).values(
          slabs.map(({ id: _slabId, ...slab }) => ({
            ...slab,
            quotationMasterId: created.id,
            quotationMasterChargeId: saved.id,
          })),
        );
      }
    }
    return created.id;
  });
}

/** Estimate of one card for typed-in values (Quotation popup), priced as billing prices a job. */
export async function estimateQuotation(id, body) {
  const [[header], rows] = await Promise.all([
    db.select({ id: quotationMaster.id }).from(quotationMaster).where(eq(quotationMaster.id, id)),
    cardRowsFor(id),
  ]);
  if (!header) throw new NotFoundError('Quotation not found');
  return estimateCard(rows, body);
}

/** The estimate with the card (header + client block) for its printed page. */
export async function estimateForPrint(id, body) {
  const [card, rows] = await Promise.all([quotationDetails(id), cardRowsFor(id)]);
  return { card, estimate: estimateCard(rows, body), values: body.values };
}
