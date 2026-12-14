import axiosInstance from '@/utils/axiosInstance'

const fileUrl = (recordType, id) => `/expense/${recordType}/${id}`

/** { shipment, expenses, charges } of one shipment */
export async function fetchExpenseFile(recordType, id) {
  const { data } = await axiosInstance.get(fileUrl(recordType, id))
  return data.data
}

/** line: the form values (JSON), file: the receipt (optional) */
export async function addExpenseLine(recordType, id, line, file) {
  const form = new FormData()
  form.append('line', JSON.stringify(line))
  if (file) form.append('file', file)
  const { data } = await axiosInstance.post(`${fileUrl(recordType, id)}/lines`, form)
  return data.data
}

export async function deleteExpenseLine(recordType, id, expenseId) {
  await axiosInstance.delete(`${fileUrl(recordType, id)}/lines/${expenseId}`)
}

export async function fetchExpenseReceipt(recordType, id, expenseId, which = 'receipt') {
  const { data } = await axiosInstance.get(`${fileUrl(recordType, id)}/lines/${expenseId}/file`, {
    params: { which },
    responseType: 'blob',
  })
  return data
}

export async function sendForApproval(recordType, id, docketNo) {
  await axiosInstance.post(`${fileUrl(recordType, id)}/send-for-approval`, { docketNo })
}

export async function setExpenseClosed(recordType, id, closed) {
  await axiosInstance.post(`${fileUrl(recordType, id)}/${closed ? 'close' : 'reopen'}`)
}
