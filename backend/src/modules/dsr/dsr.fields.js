// Every DSR form field the screens read and write: key = the dsrForm column's key in db/schema/dsr.js.
// The same keys are used by the frontend (pages/Dsr/dsrFields.js), which holds the labels and sections.
//
// type decides how a value is checked and stored (the old table keeps most dates as text):
//   text     - trimmed text, empty -> null
//   amount   - a number written as text ("12,345.60" -> "12345.60")
//   int      - whole number as text (items, days, packages)
//   date     - varchar column, stored 'yyyy-mm-dd' (as the ICEGATE rows and the old page wrote it)
//   time     - varchar column, stored 'hh:mm AM' (the old page's format)
//   datetime - datetime2 column, stored 'yyyy-mm-dd hh:mm:ss'
//   ddate    - datetime2 column holding only a date (MAWB / HAWB date)
export const DSR_FIELDS = {
  jobId: { type: 'text', max: 100 },
  recordType: { type: 'text', max: 10 },
  clientId: { type: 'int' },
  clientName: { type: 'text', max: 100 },
  location: { type: 'text', max: 100 },
  trackingId: { type: 'text', max: 100 },
  importerExporterName: { type: 'text', max: 100 },
  supplierName: { type: 'text', max: 100 },

  mawbNO: { type: 'text', max: 100 },
  mawbDate: { type: 'ddate' },
  hawbNo: { type: 'text', max: 4000 },
  hawbDate: { type: 'ddate' },
  mbl: { type: 'text', max: 100 },
  hbl: { type: 'text', max: 100 },
  igmNo: { type: 'text', max: 100 },
  igmDate: { type: 'date' },
  gatewayIgmNo: { type: 'text', max: 100 },
  gatewayIgmDate: { type: 'date' },
  countryOfOrigin: { type: 'text', max: 100 },
  portOfFinalDestination: { type: 'text', max: 4000 },
  eta: { type: 'date' },
  flyDate: { type: 'date' },
  pkg: { type: 'text', max: 100 },
  wt: { type: 'text', max: 4000 },
  marksNo: { type: 'text', max: 100 },
  containerNo: { type: 'text', max: 8000 },

  invoiceNo: { type: 'text', max: 100 },
  invoiceDate: { type: 'date' },
  invValue: { type: 'amount', max: 4000 },
  currency: { type: 'text', max: 100 },
  toi: { type: 'text', max: 100 },
  totASSVal: { type: 'amount', max: 100 },
  grossValue: { type: 'amount', max: 100 },
  bcdValue: { type: 'amount', max: 100 },
  igstValue: { type: 'amount', max: 100 },
  totalDuty: { type: 'amount', max: 100 },
  dutyInt: { type: 'amount', max: 100 },
  lateFillDate: { type: 'amount', max: 100 },
  challanNo: { type: 'text', max: 100 },

  boeNo: { type: 'text', max: 100 },
  boeFilled: { type: 'date' },
  itemNos: { type: 'int', max: 100 },
  assementDate: { type: 'date' },
  description: { type: 'text', max: 8000 },

  docRecDt: { type: 'date' },
  docRecTime: { type: 'time' },
  checklistSendDate: { type: 'date' },
  checklistSendTime: { type: 'time' },
  reqQuery: { type: 'text', max: 100 },
  queryDate: { type: 'date' },
  queryReply: { type: 'text', max: 100 },
  queryReplyDate: { type: 'date' },
  approveDate: { type: 'date' },

  dutyReqDt: { type: 'datetime' },
  dutyRecDt: { type: 'datetime' },
  printReadyDt: { type: 'datetime' },
  adcNocDate: { type: 'date' },
  ceCerDate: { type: 'date' },
  oocDt: { type: 'date' },
  gatepassDate: { type: 'date' },
  releaseDt: { type: 'date' },
  dispatchDate: { type: 'date' },
  totalDay: { type: 'int', max: 100 },
};

export const DSR_FIELD_KEYS = Object.keys(DSR_FIELDS);
