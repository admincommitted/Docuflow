import { dsrForm } from '../../db/schema/index.js';

// The dsrForm columns a DSR report layout may show. A layout row (DSR_Report_Columns.Column_Name) keeps the PHYSICAL
// column name, as the old page saved it, so the old app still reads layouts saved here.
// The old page could pick every column and sent the SQL from the browser; only these columns are read here.
// Left out: status ("for software" in the old hint), File_Url, user ids, status step, planning dates, clientId.
//
// format: text | date (varchar 'yyyy-mm-dd' -> dd-mm-yyyy) | ddate (datetime2 holding a date) |
//         datetime (datetime2 -> dd-mm-yyyy hh:mm) | history (currStatus: 'A, B, C') | flag (bit -> Yes / No)
const GROUPS = {
  Job: [
    ['id', 'id', 'DSR Id'],
    ['Job_Id', 'jobId', 'Job Id'],
    ['recordType', 'recordType', 'Record type'],
    ['clientName', 'clientName', 'Party (agent)'],
    ['Location', 'location', 'Location'],
    ['trackingId', 'trackingId', 'Docket / tracking Id'],
    ['ImporterExporter_Name', 'importerExporterName', 'Importer / exporter'],
    ['ImporterExporter_Address', 'importerExporterAddress', 'Importer / exporter address'],
    ['Supplier_Name', 'supplierName', 'Supplier / shipper'],
    ['consigneeName', 'consigneeName', 'Consignee'],
    ['shipper', 'shipper', 'Shipper'],
  ],
  Shipment: [
    ['MAWB_NO', 'mawbNO', 'MAWB No'],
    ['MAWB_Date', 'mawbDate', 'MAWB date', 'ddate'],
    ['HAWB_No', 'hawbNo', 'HAWB No'],
    ['HAWB_Date', 'hawbDate', 'HAWB date', 'ddate'],
    ['HAWB', 'hawb', 'HAWB'],
    ['flyDate', 'flyDate', 'Flight date', 'date'],
    ['MBL', 'mbl', 'MBL No'],
    ['HBL', 'hbl', 'HBL No'],
    ['BL_No', 'blNo', 'BL No'],
    ['House_No', 'houseNo', 'House No'],
    ['ETA', 'eta', 'ETA', 'date'],
    ['igm_No', 'igmNo', 'IGM No'],
    ['igm_Date', 'igmDate', 'IGM date', 'date'],
    ['gateway_igm_No', 'gatewayIgmNo', 'Gateway IGM No'],
    ['gateway_igm_Date', 'gatewayIgmDate', 'Gateway IGM date', 'date'],
    ['Country_Of_Origin', 'countryOfOrigin', 'Origin'],
    ['Port_Of_Final_Destination', 'portOfFinalDestination', 'Destination'],
    ['PKG', 'pkg', 'PKG'],
    ['WT', 'wt', 'Weight'],
    ['dmgPkg', 'dmgPkg', 'Damaged PKG'],
    ['marksNo', 'marksNo', 'Marks & No'],
    ['containerNo', 'containerNo', 'Container No(s)'],
  ],
  'Invoice & duty': [
    ['Invoice_No', 'invoiceNo', 'Invoice No'],
    ['invoiceDate', 'invoiceDate', 'Invoice date', 'date'],
    ['INV_Value', 'invValue', 'Invoice value'],
    ['currency', 'currency', 'Currency'],
    ['TOI', 'toi', 'TOI'],
    ['TOT_ASS_Val', 'totASSVal', 'Assessable value'],
    ['Gross_Value', 'grossValue', 'Gross total'],
    ['BCD_Value', 'bcdValue', 'BCD'],
    ['IGST_Value', 'igstValue', 'IGST'],
    ['Total_Duty', 'totalDuty', 'Total duty'],
    ['duty_int', 'dutyInt', 'Duty interest'],
    ['late_fill_date', 'lateFillDate', 'Late filing charge'],
    ['challanNo', 'challanNo', 'Challan No'],
  ],
  BE: [
    ['boeNo', 'boeNo', 'BE / SB No'],
    ['boeFilled', 'boeFilled', 'BE / SB date', 'date'],
    ['item_Nos', 'itemNos', 'Total items'],
    ['assement_Date', 'assementDate', 'Assessment date', 'date'],
    ['Description', 'description', 'Description of goods'],
    ['boeStatus', 'boeStatus', 'Current status'],
    ['currStatus', 'currStatus', 'History (remarks)', 'history'],
  ],
  Documents: [
    ['docRecDt', 'docRecDt', 'Docs received', 'date'],
    ['docRecTime', 'docRecTime', 'Docs received time'],
    ['checklistSendDate', 'checklistSendDate', 'Checklist sent', 'date'],
    ['checklistSendTime', 'checklistSendTime', 'Checklist sent time'],
    ['approveDate', 'approveDate', 'Approval date', 'date'],
    ['reqQuery', 'reqQuery', 'Query raised'],
    ['queryDate', 'queryDate', 'Query date', 'date'],
    ['queryReply', 'queryReply', 'Query reply'],
    ['queryReplyDate', 'queryReplyDate', 'Reply date', 'date'],
  ],
  'Customs & release': [
    ['dutyReqDt', 'dutyReqDt', 'Duty requested', 'datetime'],
    ['dutyRecDt', 'dutyRecDt', 'Duty received', 'datetime'],
    ['printReadyDt', 'printReadyDt', 'Print ready', 'datetime'],
    ['adcNocDate', 'adcNocDate', 'ADC NOC date', 'date'],
    ['ceCerDate', 'ceCerDate', 'CE certificate date', 'date'],
    ['OOC_dt', 'oocDt', 'OOC date', 'date'],
    ['gatepassDate', 'gatepassDate', 'Gate pass date', 'date'],
    ['releaseDt', 'releaseDt', 'Release date', 'date'],
    ['dispatch_Date', 'dispatchDate', 'Dispatch date', 'date'],
    ['totalDay', 'totalDay', 'Total days'],
    ['planingStatus', 'planingStatus', 'Planning status'],
    ['isPriorityPlan', 'isPriorityPlan', 'Priority', 'flag'],
  ],
  Other: [
    ['created_by', 'createdBy', 'Created by'],
    ['created', 'created', 'Created on', 'datetime'],
    ['updated_by', 'updatedBy', 'Updated by'],
    ['updated', 'updated', 'Updated on', 'datetime'],
  ],
};

export const REPORT_COLUMNS = Object.entries(GROUPS).flatMap(([group, columns]) =>
  columns.map(([name, key, label, format = 'text']) => ({ name, key, label, group, format, column: dsrForm[key] })),
);

const BY_NAME = new Map(REPORT_COLUMNS.map((column) => [column.name.toLowerCase(), column]));

/** A saved / asked column name -> its catalogue entry (case does not matter), or undefined. */
export const reportColumn = (name) =>
  BY_NAME.get(
    String(name ?? '')
      .trim()
      .toLowerCase(),
  );

/** What the designer needs (no drizzle column objects). */
export const columnCatalogue = () =>
  REPORT_COLUMNS.map(({ name, label, group, format }) => ({ name, label, group, format }));

const pad = (number) => String(number).padStart(2, '0');

function dateParts(value) {
  if (value instanceof Date) {
    return {
      ymd: [value.getUTCFullYear(), pad(value.getUTCMonth() + 1), pad(value.getUTCDate())],
      hm: [pad(value.getUTCHours()), pad(value.getUTCMinutes())],
    };
  }
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  return match ? { ymd: match.slice(1, 4), hm: match[4] ? [match[4], match[5]] : null } : null;
}

/** A dsrForm value as the report shows it (text; dates dd-mm-yyyy; anything not a date stays as written). */
export function formatValue(format, value) {
  if (value == null || value === '') return '';
  if (format === 'flag') return value === true || value === 1 || value === '1' ? 'Yes' : 'No';
  if (format === 'date' || format === 'ddate' || format === 'datetime') {
    const parts = dateParts(value);
    if (!parts) return String(value).trim();
    const day = `${parts.ymd[2]}-${parts.ymd[1]}-${parts.ymd[0]}`;
    return format === 'datetime' && parts.hm ? `${day} ${parts.hm[0]}:${parts.hm[1]}` : day;
  }
  return String(value).trim();
}

/** currStatus 'A (Up. By X) 12-12-2026 11:51 AM, B ...' -> entries (the old page split it on ','). */
export const historyEntries = (value) =>
  String(value ?? '')
    .split(', ')
    .map((entry) => entry.trim())
    .filter(Boolean);
