import mssql from 'mssql';
import { ZipArchive } from 'archiver';
import { sql } from 'drizzle-orm';
import { db, pool } from '../../../config/database.js';
import { BadRequestError, NotFoundError } from '../../../core/http/index.js';
import { likeText } from '../../approvals/approvals.sql.js';
import { consoleManifestWorkbook, prepareManifest, readSheetRows, reportWorkbook } from './manifest.excel.js';
import { billLines, cleanMawb, houseManifestHtml } from './manifest.print.js';

// Manifest (UPS express import console): old Manifest Index / Report and ManifestAmendment Master / House as one page.
// Table ManifestArchiveDB (one row per house, key MawbNo + HawbNo); the old procedures read one MAWB.

const execObjects = (query) => db.execute(query, 'objects');
const ON_HOLD = sql`(m.isHouseAmend = 1 OR m.isMasterAmend = 1)`;
const IS_TP = sql`(UPPER(LTRIM(RTRIM(m.Type))) = 'TP' AND m.isHouseAmend = 0 AND m.isMasterAmend = 0)`;
const REPORT_LIMIT = 50000;

// ---- list -----------------------------------------------------------------------------------------------------

function searchMatch(search) {
  if (!search) return null;
  const pattern = likeText(search);
  const columns = ['MawbNo', 'HawbNo', 'TrackingNo', 'ConsigneeName', 'ShipperName', 'FlightNo', 'Dest'];
  const parts = columns.map((column) => sql`m.${sql.raw(column)} LIKE ${pattern}`);
  const digits = cleanMawb(search);
  // a MAWB typed without the dash and space (40688164613)
  if (digits.length >= 4) {
    parts.push(sql`REPLACE(REPLACE(m.MawbNo, '-', ''), ' ', '') LIKE ${likeText(digits)}`);
  }
  return sql`(${sql.join(parts, sql` OR `)})`;
}

// one row per MAWB (the old report grouped by upload time too, so a re-upload showed the MAWB twice)
function groupedSql({ from, to, search, view }) {
  const having = [];
  if (from) having.push(sql`CAST(MAX(m.ArchiveTime) AS date) >= ${from}`);
  if (to) having.push(sql`CAST(MAX(m.ArchiveTime) AS date) <= ${to}`);
  const match = searchMatch(search);
  if (match) having.push(sql`SUM(CASE WHEN ${match} THEN 1 ELSE 0 END) > 0`);
  if (view === 'tp') having.push(sql`SUM(CASE WHEN ${IS_TP} THEN 1 ELSE 0 END) > 0`);
  if (view === 'hold') having.push(sql`SUM(CASE WHEN ${ON_HOLD} THEN 1 ELSE 0 END) > 0`);
  return sql`
    SELECT m.MawbNo AS mawbNo,
      MAX(m.ArchiveTime) AS archiveTime,
      MIN(m.FlightNo) AS flightNo,
      MIN(m.FlightDate) AS flightDate,
      MIN(m.Dest) AS dest, MAX(m.Dest) AS lastDest,
      MIN(m.Origin) AS origin, COUNT(DISTINCT m.Origin) AS origins,
      COUNT(*) AS houses,
      SUM(CASE WHEN ${ON_HOLD} THEN 1 ELSE 0 END) AS onHold,
      SUM(CASE WHEN ${IS_TP} THEN 1 ELSE 0 END) AS tpHouses,
      SUM(ISNULL(m.Pkgs, 0)) AS pkgs,
      SUM(ISNULL(m.ActWt, 0)) AS actWt,
      SUM(ISNULL(m.ChrgWt, 0)) AS chrgWt,
      MAX(CAST(m.isMasterAmend AS int)) AS masterHold,
      MAX(m.CreatedBy) AS uploadedBy
    FROM ManifestArchiveDB m
    WHERE m.MawbNo IS NOT NULL
    GROUP BY m.MawbNo
    ${having.length ? sql`HAVING ${sql.join(having, sql` AND `)}` : sql``}`;
}

const stamp = (value) => {
  if (!value) return null;
  const text = value instanceof Date ? value.toISOString() : String(value);
  return text.replace('T', ' ').slice(0, 16);
};

const toListRow = (row) => ({
  mawbNo: row.mawbNo,
  uploadedAt: stamp(row.archiveTime),
  uploadedBy: row.uploadedBy,
  flightNo: row.flightNo || '',
  flightDate: row.flightDate || '',
  dest: row.dest === row.lastDest ? row.dest : `${row.dest}, ${row.lastDest}`,
  origin: row.origins > 1 ? `${row.origin} +${row.origins - 1}` : row.origin,
  houses: row.houses,
  onHold: row.onHold,
  tpHouses: row.tpHouses,
  pkgs: row.pkgs,
  actWt: Number(row.actWt),
  chrgWt: Number(row.chrgWt),
  masterHold: row.masterHold === 1,
});

export async function listManifests(query) {
  const { page, pageSize } = query;
  const rows = await execObjects(sql`
    SELECT g.*, COUNT(*) OVER () AS total FROM (${groupedSql(query)}) g
    ORDER BY g.archiveTime DESC, g.mawbNo
    OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`);
  if (!rows.length && page > 1) {
    const [count] = await execObjects(sql`SELECT COUNT(*) AS total FROM (${groupedSql(query)}) g`);
    return { rows: [], total: count.total, page, pageSize };
  }
  return { rows: rows.map(toListRow), total: rows[0]?.total ?? 0, page, pageSize };
}

// ---- one MAWB (the old procedures) ----------------------------------------------------------------------------

const camel = (row) =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key[0].toLowerCase() + key.slice(1), value]));

async function runMawbProcedure(name, mawbNo) {
  if (!pool.connected) await pool.connect();
  const result = await pool.request().input('mawbNo', mssql.NVarChar(100), mawbNo).execute(name);
  const [summaries = [], details = []] = result.recordsets;
  if (!summaries.length) throw new NotFoundError('MAWB not found.');
  const houses = details.map((row) => {
    const house = camel(row);
    // the old procedures name it Id / HawbNo; keep the drizzle names used everywhere else
    return { ...house, id: Number(house.id), isMasterAmend: Boolean(house.isMasterAmend) };
  });
  return { summary: camel(summaries[0]), summaries: summaries.map(camel), houses };
}

/** Summary + every house of a MAWB (old getManifestByMawbNo: the Edit popup, re-download, bill). */
export const manifestOf = (mawbNo) => runMawbProcedure('getManifestByMawbNo', mawbNo);

/** Summary + the houses still planned (Status = 0, old getManifestWithActiveHouseByMawbNo: TP letter and MAWB). */
export const activeManifestOf = (mawbNo) => runMawbProcedure('getManifestWithActiveHouseByMawbNo', mawbNo);

const houseView = (house) => ({
  id: house.id,
  hawbNo: house.hawbNo,
  trackingNo: house.trackingNo,
  dest: house.dest,
  origin: house.origin,
  type: house.type,
  billing: house.billing,
  pkgs: house.pkgs,
  actWt: house.actWt == null ? null : Number(house.actWt),
  chrgWt: house.chrgWt == null ? null : Number(house.chrgWt),
  contents: house.contents,
  consigneeName: house.consigneeName,
  shipperName: house.shipperName,
  value: house.value == null ? null : Number(house.value),
  currency: house.currency,
  isHouseAmend: Boolean(house.isHouseAmend),
  isMasterAmend: house.isMasterAmend,
});

export async function housesOf(mawbNo) {
  const { summary, houses } = await manifestOf(mawbNo);
  return {
    mawbNo: summary.mawbNo,
    flightNo: houses[0]?.flightNo ?? '',
    flightDate: summary.flightDate,
    uploadedAt: stamp(summary.archiveTime),
    uploadedBy: houses[0]?.createdBy ?? '',
    masterHold: houses.some((house) => house.isMasterAmend),
    houses: houses.map(houseView),
  };
}

/**
 * Hold / release (old updateManifestHouseStatusByManifestId): level 'master' sets both flags on every house of the
 * MAWB; 'house' sets one house, and only while the MAWB itself is not on hold.
 */
export async function setHold(id, { level, hold }) {
  const [house] = await execObjects(
    sql`SELECT Id AS id, MawbNo AS mawbNo, isMasterAmend FROM ManifestArchiveDB WHERE Id = ${id}`,
  );
  if (!house) throw new NotFoundError('House not found.');
  if (level === 'house' && house.isMasterAmend) {
    throw new BadRequestError('The whole MAWB is on hold. Release the MAWB first.');
  }
  const [result] = await execObjects(sql`
    DECLARE @rows int;
    EXEC updateManifestHouseStatusByManifestId @Id = ${id}, @StatusToBeUpdate = ${level}, @Status = ${hold},
      @RowsAffected = @rows OUTPUT;
    SELECT @rows AS rowsAffected;`);
  if (!result?.rowsAffected) throw new NotFoundError('House not found.');
  return { mawbNo: house.mawbNo, rowsAffected: result.rowsAffected };
}

// ---- ZIP ------------------------------------------------------------------------------------------------------

function zipBuffer(entries) {
  return new Promise((resolve, reject) => {
    const zip = new ZipArchive({ zlib: { level: 6 } });
    const chunks = [];
    zip.on('data', (chunk) => chunks.push(chunk));
    zip.on('end', () => resolve(Buffer.concat(chunks)));
    zip.on('error', reject);
    for (const { name, content } of entries) zip.append(content, { name });
    zip.finalize();
  });
}

// old ZIP: Console-Manifest.xlsx (a sheet per house) + <HAWB>.html per house
async function manifestZip(houses, options) {
  const workbook = await consoleManifestWorkbook(houses);
  const used = new Set();
  const pages = houses.map((house) => {
    let name = `${(house.hawbNo || 'house').replace(/[\\/:*?"<>|]/g, '_')}.html`;
    for (let copy = 2; used.has(name.toUpperCase()); copy += 1) name = `${copy}_${name}`;
    used.add(name.toUpperCase());
    return { name, content: houseManifestHtml(house, options) };
  });
  return zipBuffer([{ name: 'Console-Manifest.xlsx', content: workbook }, ...pages]);
}

export async function zipOf(mawbNo) {
  const { summary, houses } = await manifestOf(mawbNo);
  return { fileName: `${summary.mawbNo}.zip`, buffer: await manifestZip(houses, { fromUpload: false }) };
}

// ---- upload ---------------------------------------------------------------------------------------------------

// IST wall time with milliseconds, as the old DateTime.UtcNow.AddHours(5.5)
const istNowText = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 23);

const LIMITS = {
  mawbNo: 100,
  hawbNo: 100,
  dest: 50,
  origin: 50,
  shipperName: 255,
  consigneeName: 255,
  shipmentDate: 50,
  shipperAddress1: 255,
  shipperAddress2: 255,
  shipperCity: 100,
  shipperPostalCode: 20,
  shipperCountry: 10,
  consigneeAddress1: 255,
  consigneeAddress2: 255,
  consigneeCity: 100,
  consigneePostalCode: 20,
  consigneeCountry: 10,
  flightNo: 255,
  flightDate: 255,
  trackingNo: 100,
  currency: 100,
  type: 100,
  billing: 100,
};

function checkLengths(houses) {
  for (const house of houses) {
    for (const [field, max] of Object.entries(LIMITS)) {
      if (String(house[field] ?? '').length > max) {
        throw new BadRequestError(`House ${house.hawbNo || house.trackingNo}: ${field} is longer than ${max} letters.`);
      }
    }
  }
}

const columnValues = (house) => sql`
  ArchiveTime = CONVERT(datetime, ${house.archiveTime}, 121), MawbNo = ${house.mawbNo}, HawbNo = ${house.hawbNo}, Dest = ${house.dest},
  Pkgs = ${house.pkgs}, ActWt = ${house.actWt}, ChrgWt = ${house.chrgWt}, Origin = ${house.origin},
  ShipperName = ${house.shipperName}, ConsigneeName = ${house.consigneeName}, ShipmentDate = ${house.shipmentDate},
  CreatedBy = ${house.createdBy}, ShipperAddress1 = ${house.shipperAddress1}, ShipperAddress2 = ${house.shipperAddress2},
  ShipperCity = ${house.shipperCity}, ShipperPostalCode = ${house.shipperPostalCode},
  ShipperCountry = ${house.shipperCountry}, ConsigneeAddress1 = ${house.consigneeAddress1},
  ConsigneeAddress2 = ${house.consigneeAddress2}, ConsigneeCity = ${house.consigneeCity},
  ConsigneePostalCode = ${house.consigneePostalCode}, ConsigneeCountry = ${house.consigneeCountry},
  FlightNo = ${house.flightNo}, FlightDate = ${house.flightDate}, TrackingNo = ${house.trackingNo},
  Contents = ${house.contents}, Currency = ${house.currency}, Value = ${house.value}, ValueINR = ${house.valueINR},
  Type = ${house.type}, Billing = ${house.billing}`;

/**
 * Saves the houses like the old SaveManifest (insert new MAWB + HAWB, overwrite an existing one), except that a
 * re-upload keeps the hold flags (isMasterAmend / isHouseAmend / isWeightAmend) and Status of the houses already
 * saved; new houses of a MAWB on hold come in on hold too. The old save reset the flags, so holds were lost.
 */
async function saveHouses(houses) {
  return db.transaction(async (tx) => {
    const mawbNo = houses[0].mawbNo;
    const existing = await tx.execute(
      sql`SELECT Id AS id, HawbNo AS hawbNo, isMasterAmend, isHouseAmend
          FROM ManifestArchiveDB WITH (UPDLOCK, HOLDLOCK) WHERE MawbNo = ${mawbNo}`,
      'objects',
    );
    const byHawb = new Map(
      existing.map((row) => [
        String(row.hawbNo ?? '')
          .trim()
          .toUpperCase(),
        row,
      ]),
    );
    const masterHold = existing.some((row) => row.isMasterAmend);
    let inserted = 0;
    let updated = 0;
    for (const house of houses) {
      const saved = byHawb.get(house.hawbNo.trim().toUpperCase());
      if (saved) {
        await tx.execute(sql`UPDATE ManifestArchiveDB SET ${columnValues(house)} WHERE Id = ${saved.id}`);
        updated += 1;
      } else {
        await tx.execute(sql`
          INSERT INTO ManifestArchiveDB (ArchiveTime, Status, MawbNo, HawbNo, Dest, Pkgs, ActWt, ChrgWt, Origin,
            ShipperName, ConsigneeName, ShipmentDate, CreatedBy, ShipperAddress1, ShipperAddress2, ShipperCity,
            ShipperPostalCode, ShipperCountry, ConsigneeAddress1, ConsigneeAddress2, ConsigneeCity, ConsigneePostalCode,
            ConsigneeCountry, FlightNo, FlightDate, TrackingNo, Contents, Currency, Value, ValueINR, Type, Billing,
            isMasterAmend, isHouseAmend, isWeightAmend)
          VALUES (CONVERT(datetime, ${house.archiveTime}, 121), 0, ${house.mawbNo}, ${house.hawbNo}, ${house.dest}, ${house.pkgs},
            ${house.actWt}, ${house.chrgWt}, ${house.origin}, ${house.shipperName}, ${house.consigneeName},
            ${house.shipmentDate}, ${house.createdBy}, ${house.shipperAddress1}, ${house.shipperAddress2},
            ${house.shipperCity}, ${house.shipperPostalCode}, ${house.shipperCountry}, ${house.consigneeAddress1},
            ${house.consigneeAddress2}, ${house.consigneeCity}, ${house.consigneePostalCode}, ${house.consigneeCountry},
            ${house.flightNo}, ${house.flightDate}, ${house.trackingNo}, ${house.contents}, ${house.currency},
            ${house.value}, ${house.valueINR}, ${house.type}, ${house.billing},
            ${masterHold ? 1 : 0}, ${masterHold ? 1 : 0}, 0)`);
        inserted += 1;
      }
    }
    const holdsKept = existing.filter(
      (row) =>
        (row.isHouseAmend || row.isMasterAmend) &&
        houses.some(
          (house) =>
            house.hawbNo.trim().toUpperCase() ===
            String(row.hawbNo ?? '')
              .trim()
              .toUpperCase(),
        ),
    ).length;
    return { inserted, updated, holdsKept, masterHold, notInFile: existing.length - updated };
  });
}

const XLSX_NAME = /\.xlsx$/i;

/** Both UPS files -> saved houses + the ZIP (old FillManifest). */
export async function uploadManifest(files, userName) {
  const upsFile = files?.upsFile?.[0];
  const dataFile = files?.dataFile?.[0];
  if (!upsFile || !dataFile) throw new BadRequestError('Choose both files: the UPS file and the Data file.');
  for (const [file, label] of [
    [upsFile, 'The UPS file'],
    [dataFile, 'The Data file'],
  ]) {
    if (!XLSX_NAME.test(file.originalname)) {
      throw new BadRequestError(`${label} must be an Excel .xlsx file (open it in Excel and save as .xlsx).`);
    }
  }
  const prepared = prepareManifest(
    await readSheetRows(upsFile.buffer, 'The UPS file'),
    await readSheetRows(dataFile.buffer, 'The Data file'),
  );
  const archiveTime = istNowText();
  const houses = prepared.houses.map((house) => ({ ...house, archiveTime, createdBy: userName || 'System' }));
  checkLengths(houses);
  const saved = await saveHouses(houses);
  const buffer = await manifestZip(houses, { fromUpload: true });
  return {
    fileName: `${prepared.mawbNo}.zip`,
    buffer,
    summary: {
      mawbNo: prepared.mawbNo,
      flightNo: prepared.flightNo,
      flightDate: prepared.flightDate,
      houses: houses.length,
      ...saved,
      warnings: prepared.warnings,
    },
  };
}

// ---- Excel report ---------------------------------------------------------------------------------------------

/** Old ManifestRpt.xlsx (sheets Manifest / Planned for TP / On hold), for the MAWBs of the page's filters. */
export async function reportOf(filters) {
  const rows = await execObjects(sql`
    SELECT TOP (${REPORT_LIMIT}) m.*, CONVERT(varchar(19), m.ArchiveTime, 120) AS archiveTimeText,
      CASE WHEN ${IS_TP} THEN 1 ELSE 0 END AS isTp, CASE WHEN ${ON_HOLD} THEN 1 ELSE 0 END AS isHold
    FROM ManifestArchiveDB m
    WHERE m.MawbNo IN (SELECT g.mawbNo FROM (${groupedSql(filters)}) g)
    ORDER BY m.ArchiveTime DESC, m.MawbNo, m.Id`);
  return reportWorkbook([
    { name: 'Manifest', rows },
    { name: 'Planned for TP', rows: rows.filter((row) => row.isTp) },
    { name: 'On hold', rows: rows.filter((row) => row.isHold) },
  ]);
}

// ---- bill -----------------------------------------------------------------------------------------------------

/** Handling bill of a MAWB from the manifestQuotation tariff (old GetManifestQuotation + bill rules). */
export async function billOf(mawbNo) {
  const { summary, houses } = await manifestOf(mawbNo);
  if (!pool.connected) await pool.connect();
  const tariff = await pool
    .request()
    .input('mawbNo', mssql.VarChar(100), cleanMawb(mawbNo))
    .execute('GetManifestQuotation');
  const charges = tariff.recordset ?? [];
  if (!charges.length) throw new NotFoundError('The manifest charges are not set up.');
  const bill = billLines(summary, houses, charges);
  const sum = (key) => houses.reduce((total, house) => total + Number(house[key] ?? 0), 0);
  // type and destination come from the procedure's first group (as the old bill); the totals cover every house
  // (the old bill printed the first group's totals, short when one MAWB had two types or destinations)
  return {
    summary: {
      mawbNo: summary.mawbNo,
      flightDate: summary.flightDate,
      shipmentType: summary.shipmentType,
      dest: summary.dest,
      totalPkgs: sum('pkgs'),
      totalActWt: Math.round(sum('actWt') * 100) / 100,
      totalChrgWt: Math.round(sum('chrgWt') * 100) / 100,
      nosHawb: houses.length,
    },
    ...bill,
  };
}
