// The DSR form, grouped into sections so a field is easy to find. Keys match backend/src/modules/dsr/dsr.fields.js
// (they are the dsrForm column keys). span = columns out of 12 on a wide screen (6 normal fields to a row):
// 1 = a short value (time, currency, items, PKG), 2 = normal, 3-4 = names, 12 = full row.
// type: text | amount | int | date | time | datetime | select | party | textarea
// air / sea mark fields only one mode uses (the form can hide the other mode's fields).

export const DSR_SECTIONS = [
  {
    key: 'job',
    title: 'Job & party',
    hint: 'Who the shipment is for',
    fields: [
      { key: 'jobId', label: 'Job Id', required: true, span: 2 },
      {
        key: 'recordType',
        label: 'Record type',
        type: 'select',
        options: ['Import', 'Export'],
        required: true,
        span: 2,
      },
      { key: 'clientId', label: 'Party (agent)', type: 'party', required: true, span: 4 },
      { key: 'location', label: 'Location', span: 2 },
      { key: 'trackingId', label: 'Docket / tracking Id', span: 2 },
      { key: 'importerExporterName', label: 'Importer / exporter', span: 4 },
      { key: 'supplierName', label: 'Supplier / shipper', span: 4 },
    ],
  },
  {
    key: 'shipment',
    title: 'Shipment & transport',
    hint: 'Airway bill / bill of lading, IGM, packages',
    fields: [
      { key: 'mawbNO', label: 'MAWB No', span: 2, air: true },
      { key: 'mawbDate', label: 'MAWB date', type: 'date', span: 2, air: true },
      { key: 'hawbNo', label: 'HAWB No', span: 2, air: true },
      { key: 'hawbDate', label: 'HAWB date', type: 'date', span: 2, air: true },
      { key: 'flyDate', label: 'Flight date', type: 'date', span: 2, air: true },
      { key: 'mbl', label: 'MBL No', span: 2, sea: true },
      { key: 'hbl', label: 'HBL No', span: 2, sea: true },
      { key: 'eta', label: 'ETA', type: 'date', span: 2 },
      { key: 'igmNo', label: 'IGM No', span: 2 },
      { key: 'igmDate', label: 'IGM date', type: 'date', span: 2 },
      { key: 'gatewayIgmNo', label: 'Gateway IGM No', span: 2, sea: true },
      { key: 'gatewayIgmDate', label: 'Gateway IGM date', type: 'date', span: 2, sea: true },
      { key: 'countryOfOrigin', label: 'Origin', span: 2 },
      { key: 'portOfFinalDestination', label: 'Destination', span: 2 },
      { key: 'pkg', label: 'PKG', span: 1 },
      { key: 'wt', label: 'Weight', span: 1 },
      { key: 'marksNo', label: 'Marks & No', span: 2 },
      { key: 'containerNo', label: 'Container No(s)', span: 4, sea: true, placeholder: 'C1, C2, ...' },
    ],
  },
  {
    key: 'invoice',
    title: 'Invoice & duty',
    hint: 'Values in rupees unless a currency is given',
    fields: [
      { key: 'invoiceNo', label: 'Invoice No', span: 2 },
      { key: 'invoiceDate', label: 'Invoice date', type: 'date', span: 2 },
      { key: 'invValue', label: 'Invoice value', type: 'amount', span: 2 },
      { key: 'currency', label: 'Currency', span: 1, placeholder: 'USD' },
      { key: 'toi', label: 'TOI', span: 1, placeholder: 'CIF' },
      { key: 'totASSVal', label: 'Assessable value', type: 'amount', span: 2 },
      { key: 'grossValue', label: 'Gross total', type: 'amount', span: 2 },
      { key: 'bcdValue', label: 'BCD', type: 'amount', span: 2 },
      { key: 'igstValue', label: 'IGST', type: 'amount', span: 2 },
      { key: 'totalDuty', label: 'Total duty', type: 'amount', span: 2 },
      { key: 'dutyInt', label: 'Duty interest', type: 'amount', span: 2 },
      { key: 'lateFillDate', label: 'Late filing charge', type: 'amount', span: 2 },
      { key: 'challanNo', label: 'Challan No', span: 2 },
    ],
  },
  {
    key: 'boe',
    title: 'Bill of entry',
    hint: 'BE No + BE date + record type find an existing DSR',
    fields: [
      { key: 'boeNo', label: 'BE / SB No', span: 2 },
      { key: 'boeFilled', label: 'BE / SB date', type: 'date', span: 2 },
      { key: 'itemNos', label: 'Total items', type: 'int', span: 1 },
      { key: 'assementDate', label: 'Assessment date', type: 'date', span: 2 },
      { key: 'description', label: 'Description of goods', type: 'textarea', span: 12 },
    ],
  },
  {
    key: 'documents',
    title: 'Documents & query',
    hint: 'Checklist sent, query raised and replied, approval',
    fields: [
      { key: 'docRecDt', label: 'Docs received', type: 'date', span: 2 },
      { key: 'docRecTime', label: 'Time', type: 'time', span: 1 },
      { key: 'checklistSendDate', label: 'Checklist sent', type: 'date', span: 2 },
      { key: 'checklistSendTime', label: 'Time', type: 'time', span: 1 },
      { key: 'approveDate', label: 'Approval date', type: 'date', span: 2 },
      { key: 'reqQuery', label: 'Query raised', span: 4 },
      { key: 'queryDate', label: 'Query date', type: 'date', span: 2 },
      { key: 'queryReply', label: 'Query reply', span: 4 },
      { key: 'queryReplyDate', label: 'Reply date', type: 'date', span: 2 },
    ],
  },
  {
    key: 'customs',
    title: 'Customs & release',
    hint: 'Duty, out of charge, gate pass, release and dispatch',
    fields: [
      { key: 'dutyReqDt', label: 'Duty requested', type: 'datetime', span: 2 },
      { key: 'dutyRecDt', label: 'Duty received', type: 'datetime', span: 2 },
      { key: 'printReadyDt', label: 'Print ready', type: 'datetime', span: 2 },
      { key: 'adcNocDate', label: 'ADC NOC date', type: 'date', span: 2 },
      { key: 'ceCerDate', label: 'CE certificate date', type: 'date', span: 2 },
      { key: 'oocDt', label: 'OOC date', type: 'date', span: 2 },
      { key: 'gatepassDate', label: 'Gate pass date', type: 'date', span: 2 },
      { key: 'releaseDt', label: 'Release date', type: 'date', span: 2 },
      { key: 'dispatchDate', label: 'Dispatch date', type: 'date', span: 2 },
      { key: 'totalDay', label: 'Total days', type: 'int', span: 1, readOnly: true, hint: 'Counted from the DSR date' },
    ],
  },
]

export const DSR_FIELD_LIST = DSR_SECTIONS.flatMap((section) =>
  section.fields.map((field) => ({ ...field, section: section.key })),
)
export const DSR_FIELD_MAP = Object.fromEntries(DSR_FIELD_LIST.map((field) => [field.key, field]))
export const emptyDsr = () => Object.fromEntries(DSR_FIELD_LIST.map((field) => [field.key, '']))

// lg:col-span-N needs the class written out in full for Tailwind to see it
export const SPAN_CLASS = {
  1: 'tw:col-span-1 tw:sm:col-span-1 tw:lg:col-span-1',
  2: 'tw:col-span-2 tw:sm:col-span-2 tw:lg:col-span-2',
  3: 'tw:col-span-2 tw:sm:col-span-3 tw:lg:col-span-3',
  4: 'tw:col-span-2 tw:sm:col-span-4 tw:lg:col-span-4',
  12: 'tw:col-span-2 tw:sm:col-span-6 tw:lg:col-span-12',
}
