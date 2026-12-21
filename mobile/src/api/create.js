import { api } from './client'
import { appendFile, oneFileOf } from '../lib/files'
import { dmy } from '../lib/dates'

/**
 * The phone's two "create" forms, on the same APIs as the web app:
 * an expense line for a job (Expense Filling) and a manual BOE / SB (Manual Entry, same fields as the web).
 */

// the job's own file values go back unchanged with every line (the server saves them on the job too);
// a sub-client / "file by" name only when there is one: without an id the server answers "Select Name"
const jobValuesOf = (job) => ({
  docketNo: job.docketNo || null,
  cargoTypeId: job.cargoTypeId || null,
  clientId: job.clientId || null,
  clientName: job.clientId ? job.clientName : null,
  subClientId: job.subClientId || null,
  subClientName: job.subClientId ? job.subClientName : null,
  chargableWT: job.chargableWT || null,
  containerType: job.containerType || null,
  containerSize: job.containerSize || null,
  nosOfContainer: job.nosOfContainer || null,
  containerNo: job.containerNo || null,
  clearanceType: job.clearanceType || 'Custom Clearence',
  fileById: job.fileById || null,
  fileByName: job.fileById ? job.fileByName : null,
})

export const createApi = {
  /** line: { chargeId, amount, paymode, date, narration, directorApproval, docketNo }; receipts: picked files (photos become one PDF) */
  addExpense: async (type, id, job, line, receipts, fileValues = {}) => {
    const receipt = await oneFileOf(receipts)
    const form = new FormData()
    // fileValues: the job's file fields as changed on the form (cargo type, agent, containers …)
    const values = { ...jobValuesOf(job), ...fileValues }
    form.append('line', JSON.stringify({ ...values, ...line, docketNo: line.docketNo || values.docketNo || job.docketNo || null }))
    if (receipt) appendFile(form, 'file', receipt, `Receipt ${line.amount} ${dmy(line.date)}`)
    return api.post(`/expense/${type}/${id}/lines`, form, { timeout: 120000 })
  },
  /** change: { chargeId (only on a line not sent), amount, paymode, date, narration }; receipts: a new receipt (optional) */
  editExpense: async (type, id, lineId, change, receipts) => {
    const receipt = await oneFileOf(receipts)
    const form = new FormData()
    form.append('line', JSON.stringify(change))
    if (receipt) appendFile(form, 'file', receipt, `Receipt ${change.amount} ${dmy(change.date)}`)
    return api.patch(`/expense/${type}/${id}/lines/${lineId}`, form, { timeout: 120000 })
  },
  /** marks the line deleted: it leaves the totals and queues (the web still shows it in red) */
  deleteExpense: (type, id, lineId) => api.delete(`/expense/${type}/${id}/lines/${lineId}`),
  sendForApproval: (type, id, docketNo) => api.post(`/expense/${type}/${id}/send-for-approval`, { docketNo }),
  /** Expense close (closed true) or Open again, as the web button */
  setClosed: (type, id, closed) => api.post(`/expense/${type}/${id}/${closed ? 'close' : 'reopen'}`),
  /** form: the manual BOE / SB fields; documents: the BOE / SB file or its photos, page by page (needed) */
  addJob: async (type, form, documents) => {
    const document = await oneFileOf(documents)
    const body = new FormData()
    Object.entries(form).forEach(([key, value]) => {
      if (value != null && String(value).trim() !== '') body.append(key, String(value).trim())
    })
    appendFile(body, 'file', document, `${type === 'import' ? 'BOE' : 'SB'} ${form.beNo} ${dmy(form.beDate)}`)
    return api.post(`/operations/${type}/manual`, body, { timeout: 120000 })
  },
}

/** the party list (client master) and one party's saved addresses, as on the web Manual form */
export const partiesQuery = {
  queryKey: ['lookups', 'clients'],
  queryFn: () => api.get('/lookups/clients').then((answer) => answer.data.map((item) => ({ value: String(item.id), label: item.name.trim() }))),
  staleTime: 30 * 60 * 1000,
}
export const addressesQuery = (clientId) => ({
  queryKey: ['lookups', 'client-addresses', clientId],
  queryFn: () =>
    api
      .get('/operations/client-addresses', { params: { clientId } })
      .then((answer) => answer.data.map((item) => ({ value: String(item.id), label: item.text }))),
  enabled: Boolean(clientId),
  staleTime: 5 * 60 * 1000,
})

export const BOE_TYPES = [
  { value: 'H', label: 'H · Home Consumption' },
  { value: 'W', label: 'W · Warehouse' },
  { value: 'X', label: 'X · Ex-Bond' },
]

/** the web's dropdown lists ('clients' | 'users' | 'cargo-types') as { value, label } */
export const lookupQuery = (kind) => ({
  queryKey: ['lookups', kind],
  queryFn: () => api.get(`/lookups/${kind}`).then((answer) => answer.data.map((item) => ({ value: String(item.id), label: String(item.name).trim() }))),
  staleTime: 5 * 60 * 1000,
})
