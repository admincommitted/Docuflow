import axiosInstance from '@/utils/axiosInstance'

// /api/approvals: lists of the Work Queue page, the director's and accounts' actions (also used by Expense Filling)

/** kind: 'expenses' | 'bills' | 'console-bills' | 'accounts'; params: status, page, pageSize, search, recordType, expenseById, from, to */
export async function fetchApprovalList(kind, params) {
  const { data } = await axiosInstance.get(`/approvals/${kind}`, { params })
  return data.data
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
