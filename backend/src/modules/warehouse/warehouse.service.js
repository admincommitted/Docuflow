import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { shippingDocs, warehouse } from '../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/http/index.js';
import { istNow } from '../masters/common.js';
import { checkPhotos, kindOf, removePhotos, savePhotos } from './warehouse.files.js';
import vehicleList from './vehicles.json' with { type: 'json' };

// Warehouse gate register (one Warehouse row per IN, one more per OUT). Written here with drizzle in one transaction
// each; the old SPs are used only for the shipment lookup (port -> Air / Sea) and the DSR status. No mail / SMS / WhatsApp.

const execObjects = (query, runner = db) => runner.execute(query, 'objects');

const WAREHOUSE_STATUS = 'Goods / Shipment at our warehouse';
const IST_NOW = sql`DATEADD(MINUTE, 330, GETUTCDATE())`;
// warehouse photos are told from other shipment documents only by the file name, as in the old app
const IS_PHOTO = sql`(sd.Docs_Url LIKE '% IN [0-9]%' OR sd.Docs_Url LIKE '% OUT [0-9]%')`;

export const manualMarker = (id) => `MANUAL-${id}`;

export const vehicles = () =>
  vehicleList.map(({ VehicleNo, DriverName, DriverMob }) => ({
    vehicleNo: VehicleNo,
    driverName: DriverName,
    driverMob: DriverMob,
  }));

const likeText = (value) => `%${value.replace(/[[%_]/g, '[$&]')}%`;
const toOldDate = (iso) => iso.split('-').reverse().join('-');
const fromOldDate = (text) =>
  /^\d{2}-\d{2}-\d{4}$/.test(text || '') ? text.split('-').reverse().join('-') : text || null;
/** 'yyyy-MM-dd HH:mm' -> 'dd-MM-yyyy HH:mm' */
export const showDateTime = (value) =>
  value ? `${value.slice(8, 10)}-${value.slice(5, 7)}-${value.slice(0, 4)}${value.slice(10)}` : '';

function istPlusDays(days) {
  return new Date(Date.now() + 330 * 60 * 1000 + days * 86400000).toISOString().replace('T', ' ').slice(0, 19);
}

function checkNotFuture(value, label) {
  if (value > istPlusDays(1)) throw new BadRequestError(`${label} is more than a day in the future`);
  if (value < '2000-01-01') throw new BadRequestError(`${label} is too old`);
}

// a row is linked when it points at a real shipment: BE/SB entries, and manual entries after Link
const LINKED = sql`(w.email_config_id IS NOT NULL AND w.isUpdated = 1)`;

// the BE check keeps old manual rows (random ids that hit real shipments) from showing another shipment's MAWB / HAWB
const SHIPMENT_JOIN = sql`LEFT JOIN Email_Configuration ec
  ON ec.Email_Configuration_Id = w.email_config_id AND ec.BE_Or_SE_No = w.BE_Or_SE_No`;

const ROW_COLUMNS = sql`
  w.id, w.email_config_id AS shipmentId, w.BE_Or_SE_No AS beNo, ec.BE_Or_SE_Date AS beDate,
  ec.MAWB_NO AS mawbNo, LEFT(ec.HAWB_No, 200) AS hawbNo,
  w.supply_Type AS supplyType, w.supply_Mode AS supplyMode, w.consignee_shipper AS consigneeShipper,
  w.agent_Name AS agentName, CONVERT(varchar(16), w.in_DateTime, 120) AS inDateTime,
  CONVERT(varchar(16), w.out_DateTime, 120) AS outDateTime, w.mode_Transport AS modeTransport,
  w.transporter_Name AS transporterName, w.vehicle_No AS vehicleNo, w.driver_Name AS driverName,
  w.driver_Mob AS driverMob, w.nosBox, w.created_By AS createdBy, CONVERT(varchar(16), w.created, 120) AS created,
  CAST(ISNULL(w.status, 0) AS int) AS status, w.shipType,
  CAST(CASE WHEN ${LINKED} THEN 1 ELSE 0 END AS int) AS linked`;

function shapeRow({ status, linked, beDate, shipmentId, ...row }) {
  return {
    ...row,
    id: Number(row.id),
    shipmentId: shipmentId == null ? null : Number(shipmentId),
    beDate: fromOldDate(beDate),
    isInside: status === 1,
    isLinked: linked === 1,
  };
}

// ---------- Shipment lookup ----------

/** Open (inside) entry of a shipment; inside a transaction it locks the range so two stock-ins cannot both pass. */
async function openEntryOf(shipmentId, runner = db, { lock = false, exceptId = null } = {}) {
  const [row] = await execObjects(
    sql`
      SELECT TOP 1 id, CONVERT(varchar(16), in_DateTime, 120) AS inDateTime, created_By AS createdBy
      FROM Warehouse ${lock ? sql`WITH (UPDLOCK, HOLDLOCK)` : sql``}
      WHERE email_config_id = ${shipmentId} AND status = 1 AND supply_Type = 'Inward' AND isUpdated = 1
        ${exceptId ? sql`AND id <> ${exceptId}` : sql``}
      ORDER BY id DESC`,
    runner,
  );
  return row ? { ...row, id: Number(row.id) } : null;
}

const alreadyInside = (open) =>
  new ConflictError(
    `This shipment is already in the warehouse since ${showDateTime(open.inDateTime)} (entry #${open.id})`,
    { details: { openEntry: open } },
  );

async function findShipments(beNo, beDate) {
  const rows = await execObjects(sql`EXEC getShipmentDetails @BE_Or_SE_No = ${beNo},
    @BE_Or_SE_Date = ${toOldDate(beDate)}, @MAWB_NO = NULL, @HAWB_NO = NULL, @Record_Type = 'be/sb'`);
  return rows
    .filter((row) => row.ImporterExporter_Name != null)
    .map((row) => ({
      shipmentId: Number(row.Email_Configuration_Id),
      beNo: row.BE_Or_SE_No,
      beDate,
      consigneeShipper: row.ImporterExporter_Name,
      agentName: row.clientName ? row.clientName.trim() : null,
      mawbNo: row.MAWB_NO,
      hawbNo: row.HAWB_No,
      pkg: row.PKG,
      description: row.Description,
      supplyMode: row.Record_Type,
    }));
}

/** The newest date a BE / SB no was filed on (for a search by the number alone), or null. */
async function newestDateOf(beNo) {
  const [row] = await execObjects(sql`
    SELECT TOP 1 BE_Or_SE_Date AS beDate FROM Email_Configuration WITH (NOLOCK)
    WHERE BE_Or_SE_No = ${beNo} AND NULLIF(LTRIM(RTRIM(BE_Or_SE_Date)), '') IS NOT NULL
    ORDER BY Email_Configuration_Id DESC`);
  return row ? fromOldDate(row.beDate) : null;
}

/** BE/SB No + date -> the shipment (the first one, like the old page) and its open warehouse entry, if any. */
export async function shipmentOf({ beNo, beDate: askedDate }) {
  const beDate = askedDate || (await newestDateOf(beNo));
  if (!beDate) throw new NotFoundError('No shipment found for this BE / SB no');
  const matches = await findShipments(beNo, beDate);
  if (!matches.length) throw new NotFoundError(askedDate ? 'No shipment found for this BE / SB no and date' : 'No shipment found for this BE / SB no');
  const [shipment] = matches;
  return { ...shipment, matchCount: matches.length, openEntry: await openEntryOf(shipment.shipmentId) };
}

async function shipmentById(shipmentId) {
  const [row] = await execObjects(sql`
    SELECT Email_Configuration_Id AS shipmentId, BE_Or_SE_No AS beNo, BE_Or_SE_Date AS beDate, Record_Type AS recordType
    FROM Email_Configuration WHERE Email_Configuration_Id = ${shipmentId}`);
  if (!row) throw new NotFoundError('Shipment not found');
  return { ...row, shipmentId: Number(row.shipmentId) };
}

// ---------- DSR status (old DsrStatusService "warehouseIn") ----------

/** After the commit; a failure is logged, never undoes the warehouse write. Export has no warehouse step. */
async function markDsrWarehouseIn(shipmentId) {
  try {
    const { beNo, beDate, recordType } = await shipmentById(shipmentId);
    const [segment] = await execObjects(sql`
      SELECT TOP 1 statusDesc, statusStep FROM statusSegment
      WHERE statusDesc = ${WAREHOUSE_STATUS} AND recordType = ${recordType} AND status = 1`);
    if (!segment || !beNo || !beDate) return { updated: false };
    const [result] = await execObjects(sql`
      DECLARE @dsrId bigint, @rows int;
      EXEC updateStatusByBeSbNoDate @boeNo = ${beNo}, @boeFilled = ${beDate}, @Description = ${segment.statusDesc},
        @statusCounter = ${segment.statusStep}, @isToBeReleaseHandover = 0, @DsrId = @dsrId OUTPUT,
        @RowsAffected = @rows OUTPUT;
      SELECT @dsrId AS dsrId, @rows AS rowsAffected;`);
    return { updated: (result?.rowsAffected ?? 0) > 0 };
  } catch (error) {
    console.error(`[warehouse] DSR status for shipment ${shipmentId} not updated:`, error.message);
    return { updated: false, error: 'The DSR status could not be updated' };
  }
}

// ---------- Stock in ----------

const transportValues = (body) => ({
  modeTransport: body.modeTransport,
  transporterName:
    body.modeTransport === 'Own Vehicle' ? body.transporterName || 'Committed {Self}' : body.transporterName,
  vehicleNo: body.vehicleNo,
  driverName: body.driverName,
  driverMob: body.driverMob,
  nosBox: body.nosBox,
  description: body.description ?? '',
  remark: body.remark ?? '',
});

const docValues = (saved, shipmentId, beNo, now) =>
  saved.map((file) => ({
    beOrSENo: beNo,
    emailConfigurationId: shipmentId,
    docsUrl: file.storedPath,
    docsName: file.name,
    status: '1',
    created: now,
  }));

// files are written first (outside the transaction) and removed again if the transaction fails
async function withPhotos(files, kind, write) {
  checkPhotos(files);
  const saved = await savePhotos(files, kind);
  try {
    return { ...(await db.transaction((tx) => write(tx, saved))), files: saved.map((file) => file.name) };
  } catch (error) {
    await removePhotos(saved);
    throw error;
  }
}

function inwardValues(body, user, now) {
  return {
    supplyType: 'Inward',
    shipType: 'IN',
    supplyMode: body.supplyMode,
    consigneeShipper: body.consigneeShipper,
    agentName: body.agentName,
    ...transportValues(body),
    inDateTime: body.inDateTime,
    status: true,
    createdBy: user.name,
    created: now,
  };
}

export async function stockIn(body, files, user) {
  checkNotFuture(body.inDateTime, 'In date-time');
  checkPhotos(files);
  const shipment = await shipmentById(body.shipmentId);
  const open = await openEntryOf(shipment.shipmentId);
  if (open) throw alreadyInside(open);
  const now = istNow();
  const result = await withPhotos(files, 'IN', async (tx, saved) => {
    const lockedOpen = await openEntryOf(shipment.shipmentId, tx, { lock: true });
    if (lockedOpen) throw alreadyInside(lockedOpen);
    const [created] = await tx
      .insert(warehouse)
      .output({ id: warehouse.id })
      .values({
        ...inwardValues(body, user, now),
        emailConfigId: shipment.shipmentId,
        beOrSENo: shipment.beNo,
        isUpdated: true,
      });
    if (saved.length) await tx.insert(shippingDocs).values(docValues(saved, shipment.shipmentId, shipment.beNo, now));
    return { id: Number(created.id) };
  });
  const dsr = await markDsrWarehouseIn(shipment.shipmentId);
  return {
    ...result,
    shipmentId: shipment.shipmentId,
    beNo: shipment.beNo,
    dsrUpdated: dsr.updated,
    dsrError: dsr.error,
  };
}

/** No BE/SB yet: no shipment id (the old page made up random ids); the photos carry 'MANUAL-<id>' until Link. */
export async function manualStockIn(body, files, user) {
  checkNotFuture(body.inDateTime, 'In date-time');
  const now = istNow();
  return withPhotos(files, 'IN', async (tx, saved) => {
    const [created] = await tx
      .insert(warehouse)
      .output({ id: warehouse.id })
      .values({ ...inwardValues(body, user, now), emailConfigId: null, beOrSENo: null, isUpdated: false });
    const id = Number(created.id);
    if (saved.length) await tx.insert(shippingDocs).values(docValues(saved, null, manualMarker(id), now));
    return { id };
  });
}

// ---------- Items (inside now) ----------

function itemsWhere(search, from, to) {
  const parts = [sql`w.status = 1`];
  if (!search && from) parts.push(sql`w.in_DateTime >= ${from}`);
  if (!search && to) parts.push(sql`w.in_DateTime < DATEADD(DAY, 1, CAST(${to} AS date))`);
  if (search) {
    const pattern = sql`CAST(${likeText(search)} AS varchar(110))`;
    const columns = [
      sql`w.BE_Or_SE_No`,
      sql`w.consignee_shipper`,
      sql`w.agent_Name`,
      sql`w.transporter_Name`,
      sql`w.vehicle_No`,
      sql`ec.MAWB_NO`,
      sql`ec.HAWB_No`,
    ];
    const byId = /^\d{1,9}$/.test(search) ? [sql`w.email_config_id = ${Number(search)}`] : [];
    parts.push(sql`(${sql.join([...columns.map((column) => sql`${column} LIKE ${pattern}`), ...byId], sql` OR `)})`);
  }
  return sql.join(parts, sql` AND `);
}

export async function listItems({ page, pageSize, search, from, to }) {
  const where = itemsWhere(search, from, to);
  const [rows, [{ total }]] = await Promise.all([
    execObjects(sql`
      SELECT ${ROW_COLUMNS}, LEFT(w.description, 300) AS description, LEFT(w.remark, 300) AS remark,
        DATEDIFF(DAY, CAST(w.in_DateTime AS date), CAST(${IST_NOW} AS date)) AS daysIn
      FROM Warehouse w ${SHIPMENT_JOIN}
      WHERE ${where}
      ORDER BY w.id DESC
      OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`),
    execObjects(sql`SELECT COUNT(*) AS total FROM Warehouse w ${SHIPMENT_JOIN} WHERE ${where}`),
  ]);
  return { rows: rows.map(shapeRow), total, page, pageSize };
}

async function rowById(id, runner = db) {
  const [row] = await execObjects(
    sql`
      SELECT ${ROW_COLUMNS}, w.description, w.remark, w.isUpdated AS rawIsUpdated,
        CONVERT(varchar(23), w.in_DateTime, 121) AS inDateTimeExact,
        dbo.fun_GetShipViaByPortCode(ec.Port_Code) + ' ' + ec.Record_Type AS shipmentSupplyMode,
        DATEDIFF(DAY, CAST(w.in_DateTime AS date), CAST(${IST_NOW} AS date)) AS daysIn
      FROM Warehouse w ${SHIPMENT_JOIN}
      WHERE w.id = ${id}`,
    runner,
  );
  if (!row) throw new NotFoundError(`Warehouse entry #${id} not found`);
  return row;
}

export async function photosOf(id) {
  const row = shapeRow(await rowById(id));
  const conditions = [];
  if (row.shipmentId) {
    // a not-linked old manual row has a made-up id: match its made-up BE too
    const sameBe = row.isLinked ? sql`` : sql`AND sd.BE_or_SE_No = ${row.beNo}`;
    conditions.push(sql`(sd.Email_Configuration_Id = ${row.shipmentId} ${sameBe} AND ${IS_PHOTO})`);
  }
  if (row.supplyType === 'Inward' && !row.isLinked) {
    conditions.push(sql`(sd.Email_Configuration_Id IS NULL AND sd.BE_or_SE_No = ${manualMarker(row.id)})`);
  }
  if (!conditions.length) return [];
  const docs = await execObjects(sql`
    SELECT sd.docsId, sd.Docs_Name AS name, sd.Docs_Url AS path, CONVERT(varchar(16), sd.Created, 120) AS created
    FROM ShippingDocs sd
    WHERE ${sql.join(conditions, sql` OR `)}
    ORDER BY sd.docsId`);
  const seen = new Set();
  return docs
    .filter((doc) => !seen.has(doc.path) && seen.add(doc.path))
    .map((doc) => ({ ...doc, docsId: Number(doc.docsId), kind: kindOf(doc.path) }));
}

export async function itemOf(id) {
  const { rawIsUpdated, inDateTimeExact, ...row } = await rowById(id);
  return { ...shapeRow(row), photos: await photosOf(id) };
}

// ---------- Link a manual entry to its BE/SB ----------

export async function linkItem(id, { beNo, beDate, shipmentId }) {
  const row = shapeRow(await rowById(id));
  if (row.supplyType !== 'Inward' || !row.isInside) {
    throw new BadRequestError('Only an entry that is still in the warehouse can be linked');
  }
  if (row.isLinked) throw new BadRequestError(`This entry is already linked to BE / SB ${row.beNo}`);
  const matches = await findShipments(beNo, beDate);
  if (!matches.length) throw new NotFoundError('No shipment found for this BE / SB no and date');
  const shipment = shipmentId ? matches.find((match) => match.shipmentId === shipmentId) : matches[0];
  if (!shipment) throw new BadRequestError('That shipment id does not belong to this BE / SB no and date');
  const open = await openEntryOf(shipment.shipmentId, db, { exceptId: id });
  if (open) throw alreadyInside(open);

  const moved = await db.transaction(async (tx) => {
    const lockedOpen = await openEntryOf(shipment.shipmentId, tx, { lock: true, exceptId: id });
    if (lockedOpen) throw alreadyInside(lockedOpen);
    const updated = await tx
      .update(warehouse)
      .set({
        emailConfigId: shipment.shipmentId,
        beOrSENo: shipment.beNo,
        consigneeShipper: shipment.consigneeShipper || row.consigneeShipper,
        agentName: (shipment.agentName || row.agentName)?.slice(0, 100),
        isUpdated: true,
      })
      .output()
      .where(and(eq(warehouse.id, id), eq(warehouse.status, true), sql`ISNULL(${warehouse.isUpdated}, 0) = 0`));
    if (!updated.length) throw new ConflictError('This entry was changed meanwhile. Reload and try again.');
    const fromManual = and(
      sql`${shippingDocs.emailConfigurationId} IS NULL`,
      eq(shippingDocs.beOrSENo, manualMarker(id)),
    );
    // old manual rows: photos under the made-up id + BE (old updateManualWarehouse moved those)
    const fromOld = row.shipmentId
      ? sql` OR (${shippingDocs.emailConfigurationId} = ${row.shipmentId} AND ${shippingDocs.beOrSENo} = ${row.beNo})`
      : sql``;
    const docs = await tx
      .update(shippingDocs)
      .set({ emailConfigurationId: shipment.shipmentId, beOrSENo: shipment.beNo })
      .output()
      .where(sql`(${fromManual})${fromOld}`);
    return docs.length;
  });
  const dsr = await markDsrWarehouseIn(shipment.shipmentId);
  return {
    id,
    shipmentId: shipment.shipmentId,
    beNo: shipment.beNo,
    consigneeShipper: shipment.consigneeShipper || row.consigneeShipper,
    agentName: shipment.agentName || row.agentName,
    movedPhotos: moved,
    dsrUpdated: dsr.updated,
    dsrError: dsr.error,
  };
}

// ---------- Stock out ----------

export async function stockOut(id, body, files, user) {
  checkPhotos(files);
  const { inDateTimeExact, ...raw } = await rowById(id);
  const row = shapeRow(raw);
  if (row.supplyType !== 'Inward') throw new BadRequestError('Stock out is done on the inward entry');
  if (!row.isInside) {
    throw new ConflictError(`This shipment is already out of the warehouse (${showDateTime(row.outDateTime)})`);
  }
  if (!row.isLinked) {
    throw new BadRequestError('This manual entry is not linked to a BE / SB yet. Link it before the stock out.');
  }
  if (row.inDateTime && body.outDateTime.slice(0, 16) < row.inDateTime) {
    throw new BadRequestError(`Out date-time is before the in date-time (${showDateTime(row.inDateTime)})`);
  }
  checkNotFuture(body.outDateTime, 'Out date-time');
  const now = istNow();
  return withPhotos(files, 'OUT', async (tx, saved) => {
    const closed = await tx
      .update(warehouse)
      .set({ outDateTime: body.outDateTime, status: false })
      .output()
      .where(and(eq(warehouse.id, id), eq(warehouse.status, true)));
    if (!closed.length) throw new ConflictError('This shipment is already out of the warehouse');
    const [created] = await tx
      .insert(warehouse)
      .output({ id: warehouse.id })
      .values({
        emailConfigId: row.shipmentId,
        beOrSENo: row.beNo,
        supplyType: 'Outward',
        shipType: 'OUT',
        supplyMode: body.supplyMode || row.supplyMode,
        consigneeShipper: row.consigneeShipper,
        agentName: row.agentName,
        ...transportValues(body),
        inDateTime: inDateTimeExact,
        outDateTime: body.outDateTime,
        status: false,
        createdBy: user.name,
        created: now,
      });
    if (saved.length) await tx.insert(shippingDocs).values(docValues(saved, row.shipmentId, row.beNo, now));
    return { id, outId: Number(created.id) };
  });
}
