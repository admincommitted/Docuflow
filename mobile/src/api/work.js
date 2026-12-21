import { Platform } from 'react-native'
import { api } from './client'
import { shortMoney } from '../lib/format'
import { oneFileOf } from '../lib/files'

export const WORK_PAGE_SIZE = 25

const BILL_STATE = { none: 'Not billed', draft: 'Made, not sent', pending: 'With director', revised: 'Sent back', approved: 'Approved' }
const count = (n, amount) => (n ? `${n} · ${shortMoney(amount) ?? '₹0'}` : null)
const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/**
 * The Work tab's lists (the web Work Queue tabs). `page`: who may see it; `statuses`: the ⋮ menu; `line(row)`: what
 * waits, under the party name. `ticks`: the list has tick boxes (long-press a job) for the bulk buttons.
 */
export const WORK_KINDS = [
  {
    key: 'expenses',
    label: 'Expenses',
    page: 'approval-expense',
    statuses: [
      { key: 'pending', label: 'Waiting for approval' },
      { key: 'approved', label: 'Approved' },
      { key: 'rejected', label: 'Rejected' },
      { key: 'all', label: 'All' },
    ],
    line: (row) =>
      row.pendingCount
        ? `${row.pendingCount} line(s) waiting · ${money(row.pendingAmount)}`
        : row.rejectedCount
          ? `${row.rejectedCount} rejected · ${money(row.rejectedAmount)}`
          : `${row.approvedCount} approved · ${money(row.approvedAmount)}`,
    by: (row) => [row.filedBy && `Filed by ${row.filedBy}`, row.sentAt].filter(Boolean).join(' · '),
    facts: (row) => [
      ['Job', row.jobId],
      ['Docket', row.docketNo, 'wide'],
      ['Approved', count(row.approvedCount, row.approvedAmount)],
      ['Rejected', count(row.rejectedCount, row.rejectedAmount)],
      ['Agent', row.agent, 'full'],
    ],
  },
  {
    key: 'bills',
    label: 'Bills',
    page: 'approval-bill',
    ticks: true,
    statuses: [
      { key: 'pending', label: 'Waiting for approval' },
      { key: 'approved', label: 'Approved' },
      { key: 'revised', label: 'Sent back' },
      { key: 'all', label: 'All' },
    ],
    line: (row) => `Bill ${row.billNo || '—'} · ${money(row.billAmount)}`,
    by: (row) => [row.billedBy && `Billed by ${row.billedBy}`, row.billedAt].filter(Boolean).join(' · '),
    facts: (row) => [
      ['Job', row.jobId],
      ['Docket', row.docketNo, 'wide'],
      ['Bill amount', shortMoney(row.billAmount)],
      ['Billed on', row.billedAt],
      ['Approved by', row.approvedBy],
      ['Agent', row.agent, 'full'],
    ],
  },
  {
    key: 'accounts',
    label: 'Pay',
    page: 'account-pay',
    statuses: [
      { key: 'toPay', label: 'To pay' },
      { key: 'paid', label: 'Paid' },
      { key: 'all', label: 'All' },
    ],
    line: (row) =>
      row.toPayCount
        ? `${row.toPayCount} line(s) to pay · ${money(row.toPayAmount)}`
        : `${row.paidCount} paid · ${money(row.paidAmount)}`,
    by: (row) => [row.filedBy && `Filed by ${row.filedBy}`, row.sentAt].filter(Boolean).join(' · '),
    facts: (row) => [
      ['Job', row.jobId],
      ['Docket', row.docketNo, 'wide'],
      ['Paid', count(row.paidCount, row.paidAmount)],
      ['Bill', BILL_STATE[row.billState] ?? row.billState],
      ['Agent', row.agent, 'full'],
    ],
  },
  {
    key: 'billing',
    label: 'Billing',
    page: 'billing',
    ticks: true,
    statuses: [
      { key: 'unbilled', label: 'Not billed' },
      { key: 'bulk', label: 'Bulk' },
      { key: 'billed', label: 'Billed, not sent' },
      { key: 'pending', label: 'With director' },
      { key: 'revised', label: 'Sent back' },
      { key: 'approved', label: 'Approved' },
      { key: 'all', label: 'All' },
    ],
    line: (row) =>
      row.billNo
        ? `Bill ${row.billNo} · ${money(row.billAmount)}`
        : `${row.paidCount} paid line(s) · ${money(row.paidAmount)}`,
    by: (row) => (row.unpaidCount || row.directorCount || row.draftCount ? 'Some lines still open' : row.sentAt || ''),
    facts: (row) => [
      ['Job', row.jobId],
      ['Docket', row.docketNo, 'wide'],
      ['Paid lines', count(row.paidCount, row.paidAmount)],
      ['Unpaid', row.unpaidCount || null],
      ['With director', row.directorCount || null],
      ['Not sent', row.draftCount || null],
    ],
  },
]

export const kindOf = (key) => WORK_KINDS.find((kind) => kind.key === key)

/** the badge of a row: its state in this list */
export function stateOf(kind, row) {
  if (kind === 'expenses') return row.pendingCount ? ['Waiting', 'amber'] : row.rejectedCount ? ['Rejected', 'red'] : ['Approved', 'green']
  if (kind === 'bills') return { pending: ['Waiting', 'amber'], approved: ['Approved', 'green'], revised: ['Sent back', 'red'] }[row.state] || ['—', 'grey']
  if (kind === 'accounts') return row.toPayCount ? ['To pay', 'amber'] : ['Paid', 'green']
  return (
    {
      unbilled: ['Not billed', 'amber'],
      bulk: ['Bulk', 'primary'],
      billed: ['Billed', 'primary'],
      pending: ['With director', 'amber'],
      revised: ['Sent back', 'red'],
      approved: ['Approved', 'green'],
    }[row.chip] || ['—', 'grey']
  )
}

/** a list's filters as the server takes them; dates only without a search (a search finds the job whatever its date) */
export const workParams = ({ status, recordType, search, from, to }) => ({
  status,
  recordType: recordType || undefined,
  search: search || undefined,
  from: search ? undefined : from || undefined,
  to: search ? undefined : to || undefined,
})

export const workApi = {
  counts: () => api.get('/approvals/counts').then((answer) => answer.data),
  list: (kind, filters, page) =>
    api.get(`/approvals/${kind}`, { params: { ...workParams(filters), page, pageSize: WORK_PAGE_SIZE } }).then((answer) => answer.data),
  /** one job's expense lines, bill and what the user may do (the Expense Filling page's data) */
  file: (type, id) => api.get(`/expense/${type}/${id}`).then((answer) => answer.data),
  approveLines: (type, id, ids) => api.post(`/approvals/expenses/${type}/${id}/approve`, ids ? { ids } : {}),
  rejectLines: (type, id, ids, reason) => api.post(`/approvals/expenses/${type}/${id}/reject`, { ids, reason }),
  approveBill: (type, id) => api.post(`/approvals/bills/${type}/${id}/approve`),
  reviseBill: (type, id, instruction) => api.post(`/approvals/bills/${type}/${id}/revise`, { instruction }),
  approveBills: (items) => api.post('/approvals/bills/bulk-approve', { items }),
  /** Billing: one job's bill (bill no, amount, the bill PDF or photos made one PDF); sendNow / closeExpense as the web */
  makeBill: async (type, id, values) => api.post(`/approvals/billing/${type}/${id}/bill`, await billForm(values), { timeout: 120000 }),
  /** one receipt for jobs of one party marked for bulk; the amount goes on every job (as the web) */
  makeBulkBill: async (items, { from, to, ...values }) => {
    const form = await billForm(values)
    form.append('items', JSON.stringify(items))
    if (from) form.append('from', from)
    if (to) form.append('to', to)
    return api.post('/approvals/billing/bulk/bill', form, { timeout: 120000 })
  },
  sendBill: (type, id) => api.post(`/approvals/billing/${type}/${id}/send`),
  /** Expense Filling's "Close expense & send": closes the filling and sends the bill in one go */
  closeAndSendBill: (type, id) => api.post(`/approvals/billing/${type}/${id}/close-and-send`),
  sendBills: (items) => api.post('/approvals/billing/send', { items }),
  setBulkMark: (items, marked) => api.post('/approvals/billing/bulk/mark', { items, marked }),
  /** files: the payment receipt (a PDF, or photos: one is made smaller, several become one PDF) */
  pay: async (type, id, { ids, transactionNo, files }) => {
    const asset = await oneFileOf(files)
    const form = new FormData()
    form.append('ids', JSON.stringify(ids))
    form.append('transactionNo', transactionNo)
    const isPdf = String(asset.mimeType || asset.name || '').toLowerCase().includes('pdf')
    const name = `Payment ${transactionNo}.${isPdf ? 'pdf' : 'jpg'}`.replace(/[^\w. -]+/g, '_')
    if (Platform.OS === 'web' && asset.file) form.append('file', asset.file, name)
    else form.append('file', { uri: asset.uri, name, type: isPdf ? 'application/pdf' : 'image/jpeg' })
    return api.post(`/approvals/accounts/${type}/${id}/pay`, form, { timeout: 120000 })
  },
}

async function billForm({ billNo, amount, sendNow, closeExpense, files }) {
  const asset = await oneFileOf(files, { pdf: true })
  const form = new FormData()
  form.append('billNo', billNo)
  form.append('amount', amount)
  form.append('sendNow', sendNow ? 'true' : 'false')
  if (closeExpense) form.append('closeExpense', 'true')
  const name = `Bill ${billNo}.pdf`.replace(/[^\w. -]+/g, '_')
  if (Platform.OS === 'web' && asset.file) form.append('file', asset.file, asset.file.name || name)
  else form.append('file', { uri: asset.uri, name, type: 'application/pdf' })
  return form
}

/** a Billing row: a bill can be made (no line still open, some paid) / the made bill can go for approval */
export const canMakeBill = (row) =>
  ['unbilled', 'bulk', 'revised'].includes(row.chip) && !row.draftCount && !row.directorCount && !row.unpaidCount
export const canSendBill = (row) => row.chip === 'billed' && row.isClosed
export const itemOf = (row) => ({ recordType: row.recordType, id: row.shipmentId })

export const countsQuery = { queryKey: ['work', 'counts'], queryFn: workApi.counts, staleTime: 30 * 1000 }
export const workFileQuery = (type, id) => ({
  queryKey: ['work', 'file', type, String(id)],
  queryFn: () => workApi.file(type, id),
  staleTime: 15 * 1000,
})
export const receiptPath = (type, id, lineId, which = 'receipt') => `/expense/${type}/${id}/lines/${lineId}/file?which=${which}`
