import { ROW_DOCUMENTS } from './operation.constants.js';

// mssql gives date columns as Date objects (UTC); the grid shows them as YYYY-MM-DD
const text = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  const trimmed = value == null ? '' : String(value).trim();
  return trimmed === '' ? null : trimmed;
};

// 'NO.' in the column means: no LEO yet
const leoDay = (value) => (/^\d{1,4}-/.test(text(value) ?? '') ? text(value) : null);

const flag = (value) => value === true || value === 1 || value === '1';

/** One row of the old list procedures -> the shape the React grid uses (no file paths, only which documents exist). */
export function toShipmentRow(row) {
  const documents = Object.entries(ROW_DOCUMENTS)
    .filter(([, column]) => text(row[column]))
    .map(([kind]) => kind);

  return {
    id: row.Email_Configuration_Id,
    recordType: text(row.Record_Type),
    beType: text(row.BE_Or_SE_Type),
    jobId: text(row.Job_Id),
    portCode: text(row.Port_Code),
    partyName: text(row.ImporterExporter_Name),
    clientName: text(row.partyName),
    packages: text(row.PKG),
    weight: text(row.WT),
    destination: text(row.Port_Of_Final_Destination),
    beNo: text(row.BE_Or_SE_No),
    beDate: text(row.BE_Or_SE_Date),
    leoDate: leoDay(row.Leo_date),
    gatepassDate: text(row.Gatepass_Date),
    gatepassNo: text(row.gatepassNo),
    invoiceNo: text(row.Invoice_No),
    invoiceValue: text(row.INV_Value),
    assessableValue: text(row.TOT_ASS_Val),
    fobValue: text(row.FOB_Value),
    dutyValue: text(row.Total_Duty),
    description: text(row.Description),
    mawbNo: text(row.MAWB_NO),
    hawbNo: text(row.HAWB_No),
    igmNo: text(row.IGM_No),
    igmDate: text(row.IGM_Date),
    scheme: text(row.Scheme_Desc),
    reward: text(row.Reward_Benefit),
    docketNo: text(row.Docket_No),
    containerNo: text(row.containerNo),
    status: text(row.boeStatus),
    planningStatus: text(row.planingStatus),
    dsrClosed: row.dsrStatus != null && !flag(row.dsrStatus),
    currentLocation: text(row.currentlocation),
    dsrUser: text(row.updated_by),
    fileByName: text(row.fileByName),
    fileById: row.fileById ?? null,
    clientId: row.clientId ?? null,
    shipmentStatus: text(row.shipmentStatus),
    origin: text(row.Country_Of_Origin),
    dsrFormId: row.dsrFormId ?? null,
    isClosed: flag(row.isClose),
    hasSupportingDocs: flag(row.IsDocumentUploaded),
    hasDocket: flag(row.isDocketUploaded),
    hasExpense: flag(row.isExpenseFilled),
    documents,
  };
}
