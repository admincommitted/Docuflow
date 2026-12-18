import fs from 'node:fs';
import { and, eq, inArray, sql } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import { db } from '../../../config/database.js';
import { emailConfiguration } from '../../../db/schema/index.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import { istText } from '../mailImport/mailDates.js';
import { RECORD_TYPES } from './operation.constants.js';
import { fileStamp, safeName, saveUpload } from './operation.files.js';

// Manual BOE / SB entry, Excel bulk upload and Print Challan (old /Leo_Beo).
// Unlike the old app: an existing BE / SB no + date is refused (the SP would overwrite it), Job_Id is written after
// the insert (the SP has no parameter for it), and Excel rows use the same SP (insertTblExcelToDb's table is gone).

const execObjects = (query) => db.execute(query, 'objects');

// '2026-12-12' -> '12-12-2026', or '12/12/2026' with separator '/'
const dmy = (iso, separator = '-') => (iso ? iso.split('-').reverse().join(separator) : '');
const blank = (value) => (value == null ? '' : String(value).trim());

async function shipmentExists(beNo, beDate) {
  const [row] = await db
    .select({ id: emailConfiguration.emailConfigurationId })
    .from(emailConfiguration)
    .where(and(eq(emailConfiguration.beOrSENo, beNo), eq(emailConfiguration.beOrSEDate, beDate)));
  return Boolean(row);
}

/** `entry` uses Email_Configuration column names. */
async function insertShipment(entry) {
  const value = (name) => blank(entry[name]);
  const [inserted] = await execObjects(sql`EXEC usp_Email_Configuration_Insert
    @Port_Code = ${value('Port_Code')}, @BE_Or_SE_No = ${value('BE_Or_SE_No')}, @BE_Or_SE_Date = ${value('BE_Or_SE_Date')},
    @BE_Or_SE_Type = ${value('BE_Or_SE_Type')}, @IEC = ${value('IEC')}, @Br = ${value('Br')}, @GSTIN = ${value('GSTIN')},
    @CB_Code = ${value('CB_Code')}, @ImporterExporter_Name = ${value('ImporterExporter_Name')},
    @ImporterExporter_Address = ${value('ImporterExporter_Address')}, @MAWB_NO = ${value('MAWB_NO')},
    @Invoice_No = ${value('Invoice_No')}, @TOT_ASS_Val = ${value('TOT_ASS_Val')}, @Total_Duty = ${value('Total_Duty')},
    @Country_Of_Origin = ${value('Country_Of_Origin')}, @Port_Of_Loading = ${value('Port_Of_Loading')},
    @ICEGET_Id = ${value('ICEGET_Id')}, @Email_Configuration_Pdf_Url = ${value('Email_Configuration_Pdf_Url') || '#'},
    @Created = ${istText()}, @Updated = ${istText()}, @PKG = ${value('PKG')}, @WT = ${value('WT')},
    @Port_Of_Final_Destination = ${value('Port_Of_Final_Destination')}, @Description = ${value('Description')},
    @INV_Value = ${value('INV_Value')}, @FOB_Value = ${value('FOB_Value')}, @HAWB_No = ${value('HAWB_No')},
    @Record_Type = ${value('Record_Type')}, @IGM_No = ${value('IGM_No')}, @IGM_Date = ${value('IGM_Date')},
    @Scheme_Desc = ${value('Scheme_Desc')}, @Reward_Benefit = ${value('Reward_Benefit')}, @Leo_date = ${value('Leo_date')},
    @nosOfInvoice = ${null}, @nosOfItem = ${null}, @nosOfContainer = ${''}, @shipmentMode = ${null},
    @isReimport = ${null}, @isExam = ${null}, @isHSS = ${null}, @additionalInfo = ${''}, @containerNo = ${''}`);

  const extra = {};
  if (value('Job_Id')) extra.jobId = value('Job_Id');
  if (value('eGatepass_Date')) extra.eGatepassDate = value('eGatepass_Date');
  if (value('dutyValue')) extra.dutyValue = value('dutyValue');
  if (Object.keys(extra).length) {
    await db
      .update(emailConfiguration)
      .set(extra)
      .where(
        and(
          eq(emailConfiguration.beOrSENo, value('BE_Or_SE_No')),
          eq(emailConfiguration.beOrSEDate, value('BE_Or_SE_Date')),
        ),
      );
  }
  return inserted;
}

export async function clientAddresses(clientId) {
  const rows = await execObjects(sql`
    SELECT id, address_line_1, address_line_2, city, state, country, pincode
    FROM clients_address WHERE client_id = ${clientId} ORDER BY id`);
  return rows.map((row) => ({
    id: row.id,
    text: `${blank(row.address_line_1)} ${blank(row.address_line_2)}, City : ${blank(row.city)}, State : ${blank(row.state)}, Country : ${blank(row.country)}, Pincode : ${blank(row.pincode)}.`.replace(
      /\s+/g,
      ' ',
    ),
  }));
}

export async function addManualShipment(recordTypeKey, form, file) {
  if (!file) throw new BadRequestError('Attach the BOE / SB document');
  const beDate = dmy(form.beDate);
  if (await shipmentExists(form.beNo, beDate)) {
    throw new ConflictError(
      `${form.beNo} of ${beDate} is already on the list. Use Info > Update details to change it.`,
    );
  }
  const { storedPath } = await saveUpload('Shipping_BillPDFs', file, `${fileStamp()} ${safeName(file.originalname)}`);
  await insertShipment({
    Port_Code: form.portCode,
    BE_Or_SE_No: form.beNo,
    BE_Or_SE_Date: beDate,
    Record_Type: RECORD_TYPES[recordTypeKey].recordType,
    BE_Or_SE_Type: form.beType,
    ImporterExporter_Name: form.partyName,
    ImporterExporter_Address: form.partyAddress,
    Leo_date: dmy(form.leoDate),
    Invoice_No: form.invoiceNo,
    PKG: form.packages,
    WT: form.weight,
    FOB_Value: form.fobValue,
    MAWB_NO: form.mawbNo,
    HAWB_No: form.hawbNo,
    Country_Of_Origin: form.origin,
    Port_Of_Final_Destination: form.destination,
    Job_Id: form.jobId,
    IEC: form.iec,
    Br: form.br,
    GSTIN: form.gstin,
    CB_Code: form.cbCode,
    TOT_ASS_Val: form.assessableValue,
    Total_Duty: form.dutyValue,
    Port_Of_Loading: form.portOfLoading,
    IGM_No: form.igmNo,
    IGM_Date: dmy(form.igmDate, '/'),
    Scheme_Desc: form.scheme,
    Reward_Benefit: form.reward,
    Description: form.description,
    Email_Configuration_Pdf_Url: storedPath,
  });
}

// the old sheet's columns in order; row 1 holds the headings
export const EXCEL_COLUMNS = [
  'Job_Id',
  'Port_Code',
  'BE_Or_SE_No',
  'BE_Or_SE_Date',
  'Record_Type',
  'ImporterExporter_Name',
  'ImporterExporter_Address',
  'MAWB_NO',
  'HAWB_No',
  'eGatepass_Date',
  'Leo_date',
  'BE_Or_SE_Type',
  'IEC',
  'Br',
  'GSTIN',
  'CB_Code',
  'Invoice_No',
  'TOT_ASS_Val',
  'Total_Duty',
  'dutyValue',
  'Country_Of_Origin',
  'Port_Of_Loading',
  'PKG',
  'WT',
  'Port_Of_Final_Destination',
  'Description',
  'INV_Value',
  'FOB_Value',
  'IGM_No',
  'IGM_Date',
  'Scheme_Desc',
  'Reward_Benefit',
];
const DATE_COLUMNS = new Set(['BE_Or_SE_Date', 'eGatepass_Date', 'Leo_date', 'IGM_Date']);
const MAX_EXCEL_ROWS = 2000;

// dates (Excel dates or typed dd-mm-yyyy / dd/mm/yyyy) come back as dd-mm-yyyy, a bad date as null
function cellText(cell, isDate) {
  let value = cell?.value;
  if (value && typeof value === 'object' && !(value instanceof Date))
    value = value.result ?? value.text ?? value.richText?.map((part) => part.text).join('') ?? '';
  if (isDate) {
    if (value instanceof Date) return value.toISOString().slice(0, 10).split('-').reverse().join('-');
    const match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(blank(value));
    if (match) return `${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}-${match[3]}`;
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(blank(value));
    if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
    return blank(value) ? null : '';
  }
  return blank(value);
}

/** One result per row: added / skipped / error, with the reason. */
export async function addShipmentsFromExcel(recordTypeKey, file, userName) {
  if (!file) throw new BadRequestError('Choose the Excel file (.xlsx)');
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file.buffer);
  } catch {
    throw new BadRequestError('This is not an Excel .xlsx file');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) throw new BadRequestError('The Excel file has no rows');
  if (sheet.rowCount - 1 > MAX_EXCEL_ROWS) throw new BadRequestError(`At most ${MAX_EXCEL_ROWS} rows in one file`);

  const recordType = RECORD_TYPES[recordTypeKey].recordType;
  const results = [];
  for (let rowNo = 2; rowNo <= sheet.rowCount; rowNo += 1) {
    const row = sheet.getRow(rowNo);
    const entry = Object.fromEntries(
      EXCEL_COLUMNS.map((name, index) => [name, cellText(row.getCell(index + 1), DATE_COLUMNS.has(name))]),
    );
    if (EXCEL_COLUMNS.every((name) => !entry[name])) continue;
    const label = { row: rowNo, beNo: entry.BE_Or_SE_No, beDate: entry.BE_Or_SE_Date };

    if (Object.entries(entry).some(([name, value]) => DATE_COLUMNS.has(name) && value === null)) {
      results.push({ ...label, status: 'error', reason: 'A date is not dd-mm-yyyy' });
    } else if (!entry.BE_Or_SE_No || !entry.BE_Or_SE_Date) {
      results.push({ ...label, status: 'error', reason: 'BE / SB no and date are required' });
    } else if (entry.Record_Type && entry.Record_Type.toLowerCase() !== recordType.toLowerCase()) {
      results.push({ ...label, status: 'skipped', reason: `Record type is ${entry.Record_Type}, not ${recordType}` });
    } else if (await shipmentExists(entry.BE_Or_SE_No, entry.BE_Or_SE_Date)) {
      results.push({ ...label, status: 'skipped', reason: 'Already on the list' });
    } else {
      try {
        await insertShipment({ ...entry, Record_Type: recordType, ICEGET_Id: `${userName} (Bulk Inserted)` });
        results.push({ ...label, status: 'added' });
      } catch (error) {
        results.push({ ...label, status: 'error', reason: error.message.slice(0, 200) });
      }
    }
  }
  return {
    added: results.filter((result) => result.status === 'added').length,
    skipped: results.filter((result) => result.status === 'skipped').length,
    failed: results.filter((result) => result.status === 'error').length,
    results,
  };
}

export async function excelTemplate() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Shipments');
  sheet.addRow(EXCEL_COLUMNS);
  sheet.getRow(1).font = { bold: true };
  EXCEL_COLUMNS.forEach((name, index) => {
    sheet.getColumn(index + 1).width = Math.max(12, name.length + 2);
  });
  sheet.addRow(['', 'INDEL4', '1234567', '12-12-2026', 'Import', 'Party name', 'Address', '12345678901']);
  return workbook.xlsx.writeBuffer();
}

const CHALLAN_TEMPLATE = fs.readFileSync(new URL('./templates/challanView.html', import.meta.url), 'utf8');
const escapeHtml = (value) =>
  blank(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

// the template is a page head, one sheet (both copies of one job) and the script; a print of many jobs repeats the sheet
const SHEET_START = CHALLAN_TEMPLATE.indexOf('<div class="sheet">');
const SHEET_END = CHALLAN_TEMPLATE.indexOf('<script>');
const CHALLAN_PARTS = {
  head: CHALLAN_TEMPLATE.slice(0, SHEET_START),
  sheet: CHALLAN_TEMPLATE.slice(SHEET_START, SHEET_END),
  tail: CHALLAN_TEMPLATE.slice(SHEET_END),
};
const fillChallan = (text, values) =>
  text.replace(/\{(\w+)\}/g, (match, name) => (name in values ? escapeHtml(values[name]) : match));

const challanValues = (row, today) => {
  const isImport = row.recordType === 'Import';
  return {
    shiperType: isImport ? 'Import' : 'Export',
    shipmentName: isImport ? 'BOE' : 'SB',
    emailConfigurationId: row.id,
    currentDate: today,
    importerExporterName: row.partyName,
    clientName: row.clientName,
    jobNo: row.jobId,
    master: row.mawbNo,
    house: row.hawbNo,
    weight: row.weight,
    quantity: row.packages,
    beSbNo: row.beNo,
    beSbDate: row.beDate,
  };
};

async function challanRows(recordTypeKey, ids) {
  return db
    .select({
      id: emailConfiguration.emailConfigurationId,
      recordType: emailConfiguration.recordType,
      partyName: emailConfiguration.importerExporterName,
      clientName: emailConfiguration.clientName,
      jobId: emailConfiguration.jobId,
      mawbNo: emailConfiguration.mawbNO,
      hawbNo: emailConfiguration.hawbNo,
      weight: emailConfiguration.wt,
      packages: emailConfiguration.pkg,
      beNo: emailConfiguration.beOrSENo,
      beDate: emailConfiguration.beOrSEDate,
    })
    .from(emailConfiguration)
    .where(
      and(
        inArray(emailConfiguration.emailConfigurationId, ids),
        eq(emailConfiguration.recordType, RECORD_TYPES[recordTypeKey].recordType),
      ),
    );
}

/** Delivery challans of one or more jobs: one HTML page, one A4 sheet (two copies) per job, in the order of ids. */
export async function challanHtml(recordTypeKey, ids) {
  const list = [ids].flat();
  const found = await challanRows(recordTypeKey, list);
  const rows = list.map((id) => found.find((row) => row.id === id)).filter(Boolean);
  if (!rows.length) throw new NotFoundError('Shipment not found');

  const today = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10).split('-').reverse().join('/');
  const first = challanValues(rows[0], today);
  const head = fillChallan(CHALLAN_PARTS.head, rows.length > 1 ? { ...first, beSbNo: `${rows.length} jobs` } : first);
  const sheets = rows.map((row) => fillChallan(CHALLAN_PARTS.sheet, challanValues(row, today))).join('');
  const name = rows.length > 1 ? `${rows.length} jobs` : String(rows[0].beNo || rows[0].id).replace(/[^\w-]/g, '_');
  return { html: head + sheets + CHALLAN_PARTS.tail, fileName: `Challan ${name}.html` };
}
