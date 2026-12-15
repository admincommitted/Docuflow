import ExcelJS from 'exceljs';
import { listAccountJobs } from './approvals.accounts.js';
import { EXPORT_LIMIT, listBillingJobs } from './approvals.billing.js';
import { listConsoleBills } from './approvals.console.js';
import { listBillJobs, listExpenseJobs } from './approvals.service.js';

// Work Queue Excel: every row of the tab's filters (not only the page), read with the tab's own list query. The
// columns follow the tab's table (without Action); a cell that shows two values on screen is two columns here.

const RECORD_TYPE_TEXT = { import: 'Import', export: 'Export' };
const BILL_STATE_TEXT = { billed: 'Not sent', pending: 'Waiting approval', approved: 'Approved', revised: 'Revised' };
const BILLING_CHIP_TEXT = { unbilled: 'Unbilled', bulk: 'Bulk marked', ...BILL_STATE_TEXT };
const ACCOUNT_BILL_TEXT = { none: 'Not billed', ...BILL_STATE_TEXT, billed: 'Billed' };

/** 'yyyy-mm-dd[ hh:mm]' -> 'dd-mm-yyyy[ hh:mm]' */
const dmy = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(String(value || '').trim());
  return match ? `${match[3]}-${match[2]}-${match[1]}${match[4]}` : value || '';
};
const count = (value) => (value ? Number(value) : '');
const amount = (countKey, amountKey) => (row) => (row[countKey] ? row[amountKey] : '');

const MONEY = '#,##0.00';
// [header, value (key or row => value), width, number format]
const JOB = [
  ['BE / SB No', 'beNo', 16],
  ['BE / SB date', 'beDate', 12],
  ['Type', (row) => RECORD_TYPE_TEXT[row.recordType] || '', 8],
  ['Party', 'party', 34],
  ['Agent', 'agent', 28],
  ['Job', 'jobId', 14],
  ['Docket', 'docketNo', 18],
];

const COLUMNS = {
  expenses: [
    ...JOB,
    ['Waiting lines', (row) => count(row.pendingCount), 8],
    ['Waiting amount', amount('pendingCount', 'pendingAmount'), 14, MONEY],
    ['Approved lines', (row) => count(row.approvedCount), 8],
    ['Approved amount', amount('approvedCount', 'approvedAmount'), 14, MONEY],
    ['Rejected lines', (row) => count(row.rejectedCount), 8],
    ['Rejected amount', amount('rejectedCount', 'rejectedAmount'), 14, MONEY],
    ['Filed by', 'filedBy', 18],
    ['Sent on', (row) => dmy(row.sentAt), 16],
    ['Last action by', 'actionBy', 18],
    ['Last action on', (row) => dmy(row.actionAt), 18],
  ],
  bills: [
    ...JOB,
    ['Bill no', 'billNo', 16],
    ['Bill amount', 'billAmount', 14, MONEY],
    ['Billed by', 'billedBy', 18],
    ['Billed on', (row) => dmy(row.billedAt), 16],
    ['Status', (row) => BILL_STATE_TEXT[row.state] || '', 16],
    ['Approved by', 'approvedBy', 18],
    ['Approved on', (row) => dmy(row.approvedAt), 16],
  ],
  'console-bills': [
    ['Shipment no', 'shipmentNo', 16],
    ['Shipment date', 'shipmentDate', 12],
    ['Docket', 'docketNo', 18],
    ['Client', 'client', 34],
    ['Sub client', 'subClient', 28],
    ['MAWB', 'mawbNo', 16],
    ['MAWB date', 'mawbDate', 12],
    ['HAWB qty', 'hawbQuantity', 8],
    ['Bill no', 'billNo', 16],
    ['Bill amount', 'billAmount', 14, MONEY],
    ['Billed by', 'billedBy', 18],
    ['Billed on', (row) => dmy(row.billedAt), 16],
    ['Status', (row) => BILL_STATE_TEXT[row.state] || '', 16],
    ['Approved by', 'approvedBy', 18],
    ['Approved on', (row) => dmy(row.approvedAt), 16],
  ],
  accounts: [
    ...JOB,
    ['To pay lines', (row) => count(row.toPayCount), 8],
    ['To pay amount', amount('toPayCount', 'toPayAmount'), 14, MONEY],
    ['Paid lines', (row) => count(row.paidCount), 8],
    ['Paid amount', amount('paidCount', 'paidAmount'), 14, MONEY],
    ['Filed by', 'filedBy', 18],
    ['Sent on', (row) => dmy(row.sentAt), 16],
    ['Last paid by', 'lastPaidBy', 18],
    ['Last paid on', (row) => dmy(row.lastPaidAt), 16],
    ['Bill status', (row) => ACCOUNT_BILL_TEXT[row.billState] || '', 16],
  ],
  billing: [
    ...JOB,
    ['Paid lines', (row) => count(row.paidCount), 8],
    ['Paid amount', 'paidAmount', 14, MONEY],
    [
      'Not ready',
      (row) =>
        [
          row.draftCount && `${row.draftCount} not sent`,
          row.directorCount && `${row.directorCount} with director`,
          row.unpaidCount && `${row.unpaidCount} not paid`,
        ]
          .filter(Boolean)
          .join(', '),
      20,
    ],
    ['Sent to billing', (row) => dmy(row.sentAt), 16],
    ['Expense', (row) => (row.isClosed ? 'Closed' : 'Open'), 9],
    ['Bill no', 'billNo', 16],
    ['Bulk bill', (row) => (row.billNo && row.billKind === 'bulk' ? 'Bulk' : ''), 8],
    ['Bill amount', 'billAmount', 14, MONEY],
    ['Billed by', 'billedBy', 18],
    ['Status', (row) => BILLING_CHIP_TEXT[row.chip] || '', 16],
  ],
};

const SHEET_NAMES = {
  expenses: 'Expenses',
  bills: 'Bills',
  'console-bills': 'Break bulk bills',
  accounts: 'Accounts',
  billing: 'Billing',
};

const allRows = (filters) => ({ ...filters, page: 1, pageSize: EXPORT_LIMIT });

const READERS = {
  expenses: (filters) => listExpenseJobs(allRows(filters)),
  bills: (filters) => listBillJobs(allRows(filters)),
  'console-bills': (filters) => listConsoleBills(allRows(filters)),
  accounts: (filters) => listAccountJobs(allRows(filters)),
  billing: (filters) => listBillingJobs(filters, { all: true }),
};

/** kind: expenses | bills | console-bills | accounts | billing; filters: the list's (page is ignored) */
export async function exportWorkQueue(kind, filters) {
  const { rows, total } = await READERS[kind](filters);
  const columns = COLUMNS[kind];
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(SHEET_NAMES[kind]);
  sheet.columns = [{ header: 'S.No', width: 6 }, ...columns.map(([header, , width]) => ({ header, width }))];
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  rows.forEach((row, index) => {
    sheet.addRow([
      index + 1,
      ...columns.map(([, value]) => (typeof value === 'function' ? value(row) : row[value]) ?? ''),
    ]);
  });
  columns.forEach(([, , , format], index) => {
    if (format) sheet.getColumn(index + 2).numFmt = format;
  });
  if (total > rows.length) {
    sheet.addRow([]);
    sheet.addRow([
      `Only the first ${rows.length.toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')} rows are in this file. Narrow the filters.`,
    ]).font = { bold: true, color: { argb: 'FFC00000' } };
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
