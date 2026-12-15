import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { BadRequestError } from '../../../core/http/index.js';

// Reads the two UPS Excel files the way the old Manifest/FillManifest did (ExcelDataReader: every cell as text,
// header rows found by name, columns by loose matches, houses joined to the Data file on the tracking no).

const HOUSE_TEMPLATE = fileURLToPath(new URL('./templates/houseTemplate.xlsx', import.meta.url));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (number) => String(number).padStart(2, '0');

// .NET DateTime.ToString() on the old (en-US) server: 12/2/2026 12:00:00 AM
function usDateTime(date) {
  const hours = date.getUTCHours();
  const clock = `${hours % 12 || 12}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} ${hours < 12 ? 'AM' : 'PM'}`;
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()} ${clock}`;
}

// a .NET double prints with 15 significant digits
const netNumber = (value) => String(Number(value.toPrecision(15)));

function cellText(value) {
  if (value == null) return '';
  if (value instanceof Date) return usDateTime(value);
  if (typeof value === 'number') return netNumber(value);
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'object') {
    if (value.richText) return value.richText.map((part) => part.text).join('');
    if ('result' in value || 'formula' in value) return cellText(value.result);
    if ('text' in value) return cellText(value.text);
    if (value.error) return '';
  }
  return String(value);
}

/** First sheet as rows of trimmed text; a merged area keeps its text only in its first cell (as ExcelDataReader). */
export async function readSheetRows(buffer, label) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new BadRequestError(`${label} could not be read. Save it as an Excel .xlsx file and try again.`);
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestError(`${label} has no sheet.`);
  const rows = [];
  const width = sheet.columnCount;
  for (let rowNumber = 1; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const cells = [];
    for (let column = 1; column <= width; column += 1) {
      const cell = row.getCell(column);
      cells.push(cell.isMerged && cell.master !== cell ? '' : cellText(cell.value).trim());
    }
    rows.push(cells);
  }
  return rows;
}

const normalize = (text) =>
  text
    ? text
        .trim()
        .toUpperCase()
        .replace(/[^\p{L}\p{N}]/gu, '')
    : '';

// decimal.TryParse / int.TryParse (invariant digits, thousands commas allowed for decimal only)
function parseDecimal(text) {
  const clean = String(text ?? '').trim();
  if (!/^[+-]?(\d[\d,]*)?(\.\d+)?$/.test(clean) || !/\d/.test(clean)) return null;
  return clean.replace(/,/g, '');
}
const parseInteger = (text) => (/^\s*[+-]?\d+\s*$/.test(String(text ?? '')) ? Number(text) : null);

// old ConvertExcelDate: an Excel serial number becomes dd-MM-yyyy, anything else stays as it is
function convertExcelDate(raw) {
  if (!raw) return '';
  if (!/^\s*[+-]?\d+(\.\d+)?\s*$/.test(raw)) return raw;
  const date = new Date(Math.round((Number(raw) - 25569) * 86400000));
  if (Number.isNaN(date.getTime())) return raw;
  return `${pad(date.getUTCDate())}-${pad(date.getUTCMonth() + 1)}-${date.getUTCFullYear()}`;
}

function flightOf(rows) {
  for (const row of rows) {
    for (const cell of row) {
      if (!cell) continue;
      const upper = cell.toUpperCase().trim();
      const full = /([A-Z0-9]{2,3}-[A-Z0-9]+)\s+DTD[:.]?\s*([0-9]{2}[./-][0-9]{2}[./-][0-9]{4})/i.exec(upper);
      if (full) return { flightNo: full[1], flightDate: full[2].replace(/[./]/g, '-') };
      const dateOnly = /DTD[:.]?\s*([0-9]{2}[./-][0-9]{2}[./-][0-9]{4})/i.exec(upper);
      if (dateOnly) {
        const flight = /([A-Z0-9]{2,3}-[A-Z0-9]+)/i.exec(upper);
        return { flightNo: flight ? flight[1] : '', flightDate: dateOnly[1].replace(/[./]/g, '-') };
      }
    }
  }
  return { flightNo: '', flightDate: '' };
}

function topMawbOf(rows) {
  for (const row of rows.slice(0, 30)) {
    for (const cell of row) {
      if (!cell) continue;
      const clean = cell.trim();
      if (clean.replace(/\D/g, '').length === 11 && clean.includes('-') && !clean.includes(':')) return clean;
    }
  }
  return '';
}

const at = (row, index) => (index >= 0 && row.length > index ? (row[index] ?? '').trim() : '');

function upsColumns(headers) {
  const find = (test) => headers.findIndex(test);
  let track = find((h) => (h.includes('AWBNO') || h.includes('AWB')) && !h.includes('HAWB'));
  if (track === -1) track = find((h) => h === 'AWBNO' || h === 'AWB');
  return {
    hawb: find((h) => h.includes('HAWB')),
    track,
    pkgs: find((h) => h.includes('PKG')),
    actWt: find((h) => h.includes('ACTWT')),
    chrgWt: find((h) => h.includes('CHRGWT') || h.includes('CHARGEWT')),
    dest: find((h) => h.includes('DEST')),
    origin: find((h) => h.includes('ORIGIN')),
    contents: find((h) => h.includes('CONTENTS')),
    currency: find((h) => h.includes('CURRENCY')),
    // Currency / Value is one merged heading: the value is the column after it
    value: find((h) => h.includes('VALUE') && h.includes('CURRENCY')) + 1,
    valueINR: find((h) => h.includes('VALUEINR')),
    type: find((h) => h.includes('TYPE')),
    billing: find((h) => h.includes('BILLING')),
  };
}

const UPS_LABELS = {
  hawb: 'HAWB',
  track: 'AWB No',
  pkgs: 'Pkgs',
  actWt: 'Act Wt',
  chrgWt: 'Chrg Wt',
  dest: 'Dest',
  origin: 'Origin',
  contents: 'Contents',
  currency: 'Currency / Value',
  valueINR: 'Value (INR)',
  type: 'Type',
  billing: 'Billing',
};

function dataColumns(headers) {
  const find = (test) => headers.findIndex(test);
  const partyName = (prefix) =>
    find(
      (h) =>
        h === `${prefix}NAME` ||
        (h.startsWith(prefix) &&
          !['ACCOUNT', 'ADDRESS', 'CITY', 'POSTAL', 'COUNTRY', 'THIRD'].some((w) => h.includes(w))),
    );
  const exact = (name) => find((h) => h === name);
  return {
    track: find((h) => h.includes('TRACKINGNUMBER') || h.includes('TRACKING') || h.includes('AWB')),
    shipName: partyName('SHIPPER'),
    cneeName: partyName('CONSIGNEE'),
    date: exact('SHIPMENTDATE'),
    shipAddr1: exact('SHIPPERADDRESSLINE1'),
    shipAddr2: exact('SHIPPERADDRESSLINE2'),
    shipCity: exact('SHIPPERCITY'),
    shipZip: exact('SHIPPERPOSTALCODE'),
    shipCountry: exact('SHIPPERCOUNTRY'),
    cneeAddr1: exact('CONSIGNEEADDRESSLINE1'),
    cneeAddr2: exact('CONSIGNEEADDRESSLINE2'),
    cneeCity: exact('CONSIGNEECITY'),
    cneeZip: exact('CONSIGNEEPOSTALCODE'),
    cneeCountry: exact('CONSIGNEECOUNTRY'),
  };
}

const DATA_REQUIRED = { track: 'Tracking Number', shipName: 'Shipper Name', cneeName: 'Consignee Name' };
const DATA_LABELS = {
  date: 'Shipment Date',
  shipAddr1: 'Shipper Address Line 1',
  shipAddr2: 'Shipper Address Line 2',
  shipCity: 'Shipper City',
  shipZip: 'Shipper Postal Code',
  shipCountry: 'Shipper Country',
  cneeAddr1: 'Consignee Address Line 1',
  cneeAddr2: 'Consignee Address Line 2',
  cneeCity: 'Consignee City',
  cneeZip: 'Consignee Postal Code',
  cneeCountry: 'Consignee Country',
};

const missingOf = (columns, labels) =>
  Object.entries(labels)
    .filter(([key]) => columns[key] < 0)
    .map(([, label]) => label);

/**
 * The houses of the upload as ManifestArchiveDB rows (no ArchiveTime / CreatedBy yet) plus warnings.
 * Same rules as the old PrepareManifestData; new: a clear error when the MAWB or a needed column is not found.
 */
export function prepareManifest(upsRows, dataRows) {
  const { flightNo, flightDate } = flightOf(upsRows);
  const mawbNo = topMawbOf(upsRows);
  if (!mawbNo) throw new BadRequestError('MAWB No not found in the UPS file (looked for 406-XXXX XXXX at the top).');

  const upsHeaderIndex = upsRows.findIndex((row) => row.some((cell) => cell.toUpperCase().includes('HAWB')));
  if (upsHeaderIndex === -1) throw new BadRequestError('The heading row (with HAWB) was not found in the UPS file.');
  const ups = upsColumns(upsRows[upsHeaderIndex].map(normalize));
  const upsMissing = missingOf({ ...ups, currency: ups.value > 0 ? ups.currency : -1 }, UPS_LABELS);
  if (upsMissing.length) throw new BadRequestError(`Columns missing in the UPS file: ${upsMissing.join(', ')}.`);

  const dataHeaderIndex = dataRows.findIndex((row) =>
    row.some((cell) => cell.toUpperCase().includes('TRACKING') || cell.toUpperCase().includes('AWB')),
  );
  if (dataHeaderIndex === -1) {
    throw new BadRequestError('The heading row (with Tracking Number) was not found in the Data file.');
  }
  const data = dataColumns(dataRows[dataHeaderIndex].map(normalize));
  const dataMissing = missingOf(data, DATA_REQUIRED);
  if (dataMissing.length) throw new BadRequestError(`Columns missing in the Data file: ${dataMissing.join(', ')}.`);

  const parties = new Map();
  for (const row of dataRows.slice(dataHeaderIndex + 1)) {
    const tracking = at(row, data.track);
    if (!tracking) continue;
    parties.set(tracking.toUpperCase(), {
      shipperName: at(row, data.shipName),
      shipperAddress1: at(row, data.shipAddr1),
      shipperAddress2: at(row, data.shipAddr2),
      shipperCity: at(row, data.shipCity),
      shipperPostalCode: at(row, data.shipZip),
      shipperCountry: at(row, data.shipCountry),
      consigneeName: at(row, data.cneeName),
      consigneeAddress1: at(row, data.cneeAddr1),
      consigneeAddress2: at(row, data.cneeAddr2),
      consigneeCity: at(row, data.cneeCity),
      consigneePostalCode: at(row, data.cneeZip),
      consigneeCountry: at(row, data.cneeCountry),
      shipmentDate: convertExcelDate(at(row, data.date)),
    });
  }

  const houses = [];
  let unmatched = 0;
  for (const row of upsRows.slice(upsHeaderIndex + 1)) {
    const hawbNo = at(row, ups.hawb);
    const trackingNo = at(row, ups.track);
    if (!hawbNo && !trackingNo) continue;
    if (hawbNo.toUpperCase().includes('TOTAL') || trackingNo.toUpperCase().includes('TOTAL')) continue;
    const party = parties.get((trackingNo || hawbNo).toUpperCase());
    if (!party) unmatched += 1;
    houses.push({
      mawbNo,
      hawbNo,
      trackingNo,
      dest: at(row, ups.dest),
      origin: at(row, ups.origin),
      pkgs: parseInteger(at(row, ups.pkgs)),
      actWt: parseDecimal(at(row, ups.actWt)),
      chrgWt: parseDecimal(at(row, ups.chrgWt)),
      shipperName: '',
      shipperAddress1: '',
      shipperAddress2: '',
      shipperCity: '',
      shipperPostalCode: '',
      shipperCountry: '',
      consigneeName: '',
      consigneeAddress1: '',
      consigneeAddress2: '',
      consigneeCity: '',
      consigneePostalCode: '',
      consigneeCountry: '',
      shipmentDate: '',
      ...party,
      flightNo,
      flightDate,
      contents: at(row, ups.contents),
      currency: at(row, ups.currency),
      value: parseDecimal(at(row, ups.value)),
      valueINR: parseDecimal(at(row, ups.valueINR)),
      type: at(row, ups.type),
      billing: at(row, ups.billing),
    });
  }
  if (!houses.length) throw new BadRequestError('No house rows found in the UPS file.');

  // the same MAWB + HAWB twice in the file: the last one counts (as the old save)
  const byKey = new Map();
  for (const house of houses) byKey.set(house.hawbNo.toUpperCase(), house);
  const unique = [...byKey.values()];

  const warnings = [];
  if (!flightNo && !flightDate) warnings.push('Flight No / date (… DTD:dd.mm.yyyy) not found in the UPS file.');
  const optionalMissing = missingOf(data, DATA_LABELS);
  if (optionalMissing.length) warnings.push(`Not in the Data file: ${optionalMissing.join(', ')}.`);
  if (unmatched) warnings.push(`${unmatched} house(s) have no line in the Data file (shipper / consignee left empty).`);
  if (unique.length < houses.length) warnings.push(`${houses.length - unique.length} repeated house line(s) skipped.`);
  return { mawbNo, flightNo, flightDate, houses: unique, warnings };
}

// ---- outputs -------------------------------------------------------------------------------------------------

/** Text date of a house (M/d/yyyy h:mm:ss AM, dd-MM-yyyy or yyyy-MM-dd) -> Date (UTC) or null. */
export function parseOldDate(text) {
  const clean = String(text ?? '').trim();
  let match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s|$)/.exec(clean);
  if (match) return new Date(Date.UTC(+match[3], +match[1] - 1, +match[2]));
  match = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(clean);
  if (match) return new Date(Date.UTC(+match[3], +match[2] - 1, +match[1]));
  match = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean);
  if (match) return new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  return null;
}

/** dd-MMM-yyyy (02-Dec-2026), '' when the text is not a date */
export function ddMmmYyyy(text) {
  const date = parseOldDate(text);
  return date ? `${pad(date.getUTCDate())}-${MONTHS[date.getUTCMonth()]}-${date.getUTCFullYear()}` : '';
}

const numberOrNull = (value) => (value == null || value === '' ? null : Number(value));

/** Console-Manifest.xlsx of the old ZIP: one sheet per house, filled into houseTemplate.xlsx. */
export async function consoleManifestWorkbook(houses) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(HOUSE_TEMPLATE);
  const template = workbook.getWorksheet('House');
  const image = template.getImages()[0];
  const used = new Set();
  for (const house of houses) {
    let name = (house.hawbNo || 'HOUSE').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'HOUSE';
    for (let copy = 2; used.has(name.toUpperCase()); copy += 1) name = `${name.slice(0, 28)}_${copy}`;
    used.add(name.toUpperCase());
    const sheet = workbook.addWorksheet(name);
    sheet.model = { ...template.model, id: sheet.id, name, mergeCells: template.model.merges, media: [] };
    if (image) {
      const { tl, ext } = image.range;
      sheet.addImage(Number(image.imageId), { tl: { col: tl.col, row: tl.row }, ext, editAs: 'oneCell' });
    }
    const set = (address, value) => {
      sheet.getCell(address).value = value;
    };
    set('D23', house.hawbNo);
    set('J6', house.hawbNo);
    set('E15', house.mawbNo);
    set('D7', ddMmmYyyy(house.shipmentDate));
    set('L10', numberOrNull(house.value));
    set('M10', house.currency);
    set('B7', house.shipperName);
    set('B8', house.shipperAddress1);
    set('B9', house.shipperAddress2);
    set('B10', `${house.shipperCity ?? ''}, ${house.shipperCountry ?? ''}`);
    set('B16', house.consigneeName);
    set('B17', house.consigneeAddress1);
    set('B18', house.consigneeAddress2);
    set('B19', `${house.consigneeCity ?? ''}, ${house.consigneeCountry ?? ''}`);
    set('D11', numberOrNull(house.pkgs));
    set('F11', numberOrNull(house.actWt));
    set('L12', numberOrNull(house.chrgWt));
    set('D13', house.contents);
    set('H12', house.trackingNo);
  }
  workbook.removeWorksheet(template.id);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

const REPORT_COLUMNS = [
  ['ArchiveTime', (row) => row.archiveTimeText],
  ['MawbNo', (row) => row.MawbNo],
  ['HawbNo', (row) => row.HawbNo],
  ['Dest', (row) => row.Dest],
  ['Pkgs', (row) => row.Pkgs],
  ['ActWt', (row) => numberOrNull(row.ActWt)],
  ['ChrgWt', (row) => numberOrNull(row.ChrgWt)],
  ['Origin', (row) => row.Origin],
  ['ShipperName', (row) => row.ShipperName],
  ['ConsigneeName', (row) => row.ConsigneeName],
  ['ShipmentDate', (row) => shipmentDateText(row.ShipmentDate)],
  ['CreatedBy', (row) => row.CreatedBy],
  ['ShipperAddress1', (row) => row.ShipperAddress1],
  ['ShipperAddress2', (row) => row.ShipperAddress2],
  ['ShipperCity', (row) => row.ShipperCity],
  ['ShipperPostalCode', (row) => row.ShipperPostalCode],
  ['ShipperCountry', (row) => row.ShipperCountry],
  ['ConsigneeAddress1', (row) => row.ConsigneeAddress1],
  ['ConsigneeAddress2', (row) => row.ConsigneeAddress2],
  ['ConsigneeCity', (row) => row.ConsigneeCity],
  ['ConsigneePostalCode', (row) => row.ConsigneePostalCode],
  ['ConsigneeCountry', (row) => row.ConsigneeCountry],
  ['FlightNo', (row) => row.FlightNo],
  ['FlightDate', (row) => row.FlightDate],
  ['TrackingNo', (row) => row.TrackingNo],
  ['Contents', (row) => row.Contents],
  ['Currency', (row) => row.Currency],
  ['Value', (row) => numberOrNull(row.Value)],
  ['ValueINR', (row) => numberOrNull(row.ValueINR)],
  ['Type', (row) => row.Type],
  ['Billing', (row) => row.Billing],
];

// old report: a parsable shipment date as dd-MM-yyyy, anything else as stored
function shipmentDateText(text) {
  const date = parseOldDate(text);
  return date ? `${pad(date.getUTCDate())}-${pad(date.getUTCMonth() + 1)}-${date.getUTCFullYear()}` : text;
}

/** The old ManifestRpt.xlsx: one sheet per group ("Manifest (12)"), the 31 ManifestArchiveDB columns. */
export async function reportWorkbook(sheets) {
  const workbook = new ExcelJS.Workbook();
  for (const { name, rows } of sheets) {
    if (!rows.length) continue;
    const sheet = workbook.addWorksheet(`${name} (${rows.length})`.slice(0, 31));
    sheet.addRow(REPORT_COLUMNS.map(([header]) => header));
    sheet.getRow(1).eachCell((cell) => {
      cell.font = { bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD3D3D3' } };
    });
    for (const row of rows) sheet.addRow(REPORT_COLUMNS.map(([, value]) => value(row) ?? null));
    sheet.columns.forEach((column, index) => {
      const longest = Math.max(...sheet.getColumn(index + 1).values.map((value) => String(value ?? '').length));
      column.width = Math.min(Math.max(longest + 2, 8), 60);
    });
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
  }
  if (!workbook.worksheets.length) throw new BadRequestError('No houses for these filters.');
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
