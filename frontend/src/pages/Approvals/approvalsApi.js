import axiosInstance from '@/utils/axiosInstance'

// /api/approvals: lists of the Work Queue page, the director's and accounts' actions (also used by Expense Filling)

/** kind: 'expenses' | 'bills' | 'console-bills' | 'accounts'; params: status, page, pageSize, search, recordType, expenseById, from, to */
export async function fetchApprovalList(kind, params) {
  const { data } = await axiosInstance.get(`/approvals/${kind}`, { params })
  return data.data
}

/** The list as Excel (every row of the filters, not only the page): a Blob. kind as fetchApprovalList */
export async function fetchApprovalExcel(kind, params) {
  const { data } = await axiosInstance.get(`/approvals/${kind}/export`, { params, responseType: 'blob' })
  return data
}

export const CHARGE_OPTIONS_URL = '/approvals/accounts/charges'

/** Charge names for the Accounts tab's Charge filter -> [{ value, label }] */
export async function fetchChargeOptions() {
  const { data } = await axiosInstance.get(CHARGE_OPTIONS_URL)
  return data.data.map((name) => ({ value: name, label: name }))
}

/** { expenses, bills, consoleBills, accounts }: jobs waiting (null for a kind the user may not see) */
export async function fetchApprovalCounts() {
  const { data } = await axiosInstance.get('/approvals/counts')
  return data.data
}

const jobUrl = (kind, recordType, id) => `/approvals/${kind}/${recordType}/${id}`

/** ids: the lines to approve; leave out to approve every line of the job that waits */
export async function approveExpenseLines(recordType, id, ids) {
  const { data } = await axiosInstance.post(`${jobUrl('expenses', recordType, id)}/approve`, ids ? { ids } : {})
  return data
}

export async function rejectExpenseLines(recordType, id, ids, reason) {
  const { data } = await axiosInstance.post(`${jobUrl('expenses', recordType, id)}/reject`, { ids, reason })
  return data
}

export async function approveBill(recordType, id) {
  const { data } = await axiosInstance.post(`${jobUrl('bills', recordType, id)}/approve`)
  return data
}

export async function reviseBill(recordType, id, instruction) {
  const { data } = await axiosInstance.post(`${jobUrl('bills', recordType, id)}/revise`, { instruction })
  return data
}

/** items: [{ recordType, id }] (max 200) -> { approved: [...], failed: [{ id, beNo, message }] } */
export async function bulkApproveBills(items) {
  const { data } = await axiosInstance.post('/approvals/bills/bulk-approve', { items })
  return data
}

/** Break bulk (console) bills, by consoleShipment id */
export async function approveConsoleBill(id) {
  const { data } = await axiosInstance.post(`/approvals/console-bills/${id}/approve`)
  return data
}

export async function reviseConsoleBill(id, instruction) {
  const { data } = await axiosInstance.post(`/approvals/console-bills/${id}/revise`, { instruction })
  return data
}

export async function fetchConsoleBillFile(id) {
  const { data } = await axiosInstance.get(`/approvals/console-bills/${id}/bill-file`, { responseType: 'blob' })
  return data
}

/** Accounts pay lines of one job with one transaction no and one receipt file -> { paid, amount, transactionNo } */
export async function payExpenseLines(recordType, id, { ids, transactionNo, file }) {
  const form = new FormData()
  form.append('ids', JSON.stringify(ids))
  form.append('transactionNo', transactionNo)
  form.append('file', file)
  const { data } = await axiosInstance.post(`/approvals/accounts/${recordType}/${id}/pay`, form)
  return data
}

// ---------- Billing ----------

const billForm = ({ billNo, amount, sendNow, closeExpense, file }) => {
  const form = new FormData()
  form.append('billNo', billNo)
  form.append('amount', amount)
  form.append('sendNow', sendNow ? 'true' : 'false')
  if (closeExpense) form.append('closeExpense', 'true')
  form.append('file', file)
  return form
}

/** Parties and branches of the jobs in the date range (the Billing filter lists) */
export async function fetchBillingOptions(params) {
  const { data } = await axiosInstance.get('/approvals/billing/options', { params })
  return data.data
}

/** One job's bill: bill no, amount, PDF; sendNow also sends it for approval (closeExpense: closing the filling first) */
export async function makeBill(recordType, id, values) {
  const { data } = await axiosInstance.post(`/approvals/billing/${recordType}/${id}/bill`, billForm(values))
  return data
}

/** items: [{ recordType, id }] of one party; the same receipt no and amount go on every job */
export async function makeBulkBill(items, { from, to, ...values }) {
  const form = billForm(values)
  form.append('items', JSON.stringify(items))
  if (from) form.append('from', from)
  if (to) form.append('to', to)
  const { data } = await axiosInstance.post('/approvals/billing/bulk/bill', form)
  return data
}

export async function sendBillForApproval(recordType, id) {
  const { data } = await axiosInstance.post(`/approvals/billing/${recordType}/${id}/send`)
  return data
}

/** Closes the job's expense filling and sends its bill for approval, in one step */
export async function closeExpenseAndSendBill(recordType, id) {
  const { data } = await axiosInstance.post(`/approvals/billing/${recordType}/${id}/close-and-send`)
  return data
}

/** -> { sent: [...], failed: [{ beNo, message }] } */
export async function sendBillsForApproval(items) {
  const { data } = await axiosInstance.post('/approvals/billing/send', { items })
  return data
}

export async function setBulkMark(items, marked) {
  const { data } = await axiosInstance.post('/approvals/billing/bulk/mark', { items, marked })
  return data
}

/** The job's charges from the client's rate card: { card, reason, facts, lines, totals } */
export async function fetchJobQuotation(recordType, id) {
  const { data } = await axiosInstance.get(`/approvals/billing/${recordType}/${id}/quotation`)
  return data.data
}

/** keys: the ticked quotation lines -> the proforma invoice page (HTML blob) */
export async function fetchProforma(recordType, id, keys) {
  const { data } = await axiosInstance.get(`/approvals/billing/${recordType}/${id}/proforma`, {
    params: { keys: keys.join(',') },
    responseType: 'blob',
  })
  return data
}
