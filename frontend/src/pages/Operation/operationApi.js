import axiosInstance, { prefetchApi } from '@/utils/axiosInstance'
import { daysAgo, today } from '@/utils/dates'

/** Shipments of one list: recordType 'import' | 'export', params { mode, from, to, shipmentType, boeType, search, paramField } */
export async function fetchShipments(recordType, params, signal) {
  const { data } = await axiosInstance.get(`/operations/${recordType}`, { params, signal })
  return data.data
}

export const prefetchShipments = (recordType, params) => prefetchApi(`/operations/${recordType}`, params)

export async function fetchDocument(recordType, id, kind) {
  const { data } = await axiosInstance.get(`/operations/${recordType}/${id}/documents/${kind}`, {
    responseType: 'blob',
  })
  return data
}

// ---- documents straight from the mailbox (view / download only) ----
export const mailDocsForNumber = (beNo) => ({ search: beNo })
export const mailDocsForWeek = () => ({ from: daysAgo(6), to: today() })
export const prefetchMailDocuments = (params) => prefetchApi('/mail-documents', params)

export async function fetchMailDocuments(params) {
  const { data } = await axiosInstance.get('/mail-documents', { params })
  return data.data
}

export async function fetchMailDocument({ folderNo, uid, part }) {
  const { data } = await axiosInstance.get(`/mail-documents/${folderNo}/${uid}/${part}`, { responseType: 'blob' })
  return data
}

/** The agent of the job with this BE / SB no: { agentName, email, mobile, jobId } (blanks when unknown). */
export const mailContactsParams = (beNo, recordType) => ({ beNo, recordType })
export const prefetchMailContacts = (beNo, recordType) =>
  beNo?.length >= 3 && prefetchApi('/mail-documents/contacts', mailContactsParams(beNo, recordType))

export async function fetchMailContacts(beNo, recordType) {
  const { data } = await axiosInstance.get('/mail-documents/contacts', {
    params: mailContactsParams(beNo, recordType),
  })
  return data.data
}

/** Mails mailbox documents from the no-reply address. body: { files: [{ folderNo, uid, part }], to, cc, bcc, subject, message } */
export async function sendMailDocuments(body) {
  const { data } = await axiosInstance.post('/mail-documents/send', body)
  return data.data
}

// ---- WhatsApp: one file straight to the agent's WhatsApp (company number linked by QR on the server) ----
/** { enabled, status, number, canConnect }: is the company number linked (it is linked in Profile & Settings) */
export async function fetchWhatsappState() {
  const { data } = await axiosInstance.get('/mail-documents/whatsapp', { cache: false })
  return data.data
}

/** body: { file: { folderNo, uid, part }, to, caption } */
export async function sendWhatsappDocument(body) {
  const { data } = await axiosInstance.post('/mail-documents/whatsapp/send', body)
  return data.data
}

export async function fetchSupportingZip(recordType, id) {
  const response = await axiosInstance.get(`/operations/${recordType}/${id}/supporting-docs`, { responseType: 'blob' })
  const disposition = response.headers['content-disposition'] || ''
  const fileName = /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `shipment_${id}_documents.zip`
  return { blob: response.data, fileName }
}

// ---- row actions ----
const rowUrl = (recordType, id) => `/operations/${recordType}/${id}`

/** Starts the mailbox search on hover, so the timeline is ready (or nearly) when the icon is clicked. */
export const prefetchConversation = (recordType, id) => prefetchApi(`${rowUrl(recordType, id)}/conversation`)

export async function fetchConversation(recordType, id) {
  const { data } = await axiosInstance.get(`${rowUrl(recordType, id)}/conversation`)
  return data.data
}

export async function saveDetails(recordType, id, details) {
  const { data } = await axiosInstance.put(`${rowUrl(recordType, id)}/details`, details)
  return data
}

export async function fetchStatus(recordType, id) {
  const { data } = await axiosInstance.get(`${rowUrl(recordType, id)}/status`)
  return data.data
}

export async function saveStatus(recordType, id, status) {
  const { data } = await axiosInstance.put(`${rowUrl(recordType, id)}/status`, status)
  return data
}

const filesForm = (files) => {
  const form = new FormData()
  for (const file of files) form.append('files', file)
  return form
}

export async function uploadSupportingDocs(recordType, id, files) {
  const { data } = await axiosInstance.post(`${rowUrl(recordType, id)}/supporting-docs`, filesForm(files))
  return data.data
}

export async function uploadDocket(recordType, id, files) {
  const { data } = await axiosInstance.post(`${rowUrl(recordType, id)}/docket`, filesForm(files))
  return data.data
}

export async function deleteShipment(recordType, id) {
  await axiosInstance.delete(rowUrl(recordType, id))
}

export async function fetchAirline(mawb) {
  const { data } = await axiosInstance.get('/operations/airline', { params: { mawb } })
  return data.data.airline
}

export async function fetchBarcodeLabels(recordType, id, label) {
  const { data } = await axiosInstance.post(`${rowUrl(recordType, id)}/barcode`, label, { responseType: 'blob' })
  return data
}

// ---- manual entry, Excel upload, challan ----

export async function fetchClientAddresses(clientId) {
  const { data } = await axiosInstance.get('/operations/client-addresses', { params: { clientId } })
  return data.data
}

/** fields: the manual form values, file: the BOE / SB PDF */
export async function addManualShipment(recordType, fields, file) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) if (value !== '' && value != null) form.append(name, value)
  form.append('file', file)
  const { data } = await axiosInstance.post(`/operations/${recordType}/manual`, form)
  return data
}

export async function uploadShipmentsExcel(recordType, file) {
  const form = new FormData()
  form.append('file', file)
  const { data } = await axiosInstance.post(`/operations/${recordType}/manual/excel`, form)
  return data.data
}

export async function fetchExcelTemplate() {
  const { data } = await axiosInstance.get('/operations/excel-template', { responseType: 'blob' })
  return data
}

/** LDB / ACMES / ICEGATE answer of one shipment, always asked live: { sections: [{ title, columns, rows }], message } */
export async function fetchTracking(recordType, id, source, numbers) {
  const { data } = await axiosInstance.get(`${rowUrl(recordType, id)}/track/${source}`, {
    params: numbers,
    cache: false,
  })
  return data.data
}

export async function fetchChallan(recordType, id) {
  const { data } = await axiosInstance.get(`${rowUrl(recordType, id)}/challan`, { responseType: 'blob' })
  return data
}

// ---- Console (break bulk) tab ----

/** params { status: 'open' | 'released', from, to, search, page, pageSize } -> { rows, total, page, pageSize } */
export async function fetchConsoles(params) {
  const { data } = await axiosInstance.get('/consoles', { params })
  return data.data
}

/** -> { console, warnings } */
export async function saveConsole(id, values) {
  const { data } = id
    ? await axiosInstance.put(`/consoles/${id}`, values)
    : await axiosInstance.post('/consoles', values)
  return data.data
}

export async function uploadConsoleDocs(id, files) {
  const { data } = await axiosInstance.post(`/consoles/${id}/docs`, filesForm(files))
  return data.data
}

export async function fetchConsoleDocsZip(id) {
  const response = await axiosInstance.get(`/consoles/${id}/docs/zip`, { responseType: 'blob' })
  const disposition = response.headers['content-disposition'] || ''
  const fileName = /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `console_${id}_documents.zip`
  return { blob: response.data, fileName }
}

export async function fetchConsoleReport(params) {
  const { data } = await axiosInstance.get('/consoles/report', { params, responseType: 'blob' })
  return data
}

// ---- old Expense Open-Close (bulk, by BE / SB date) ----
export const defaultExpenseCloseForm = () => ({ from: daysAgo(30), to: today(), action: 'close' })

const expenseCloseUrl = (recordType) => `/operations/expense-close/${recordType}/preview`

// kept in the read cache like other reads (a hover starts it); Confirm sends the count back, so an old count changes nothing
export async function fetchExpenseClosePreview(recordType, { from, to, action }) {
  const { data } = await axiosInstance.get(expenseCloseUrl(recordType), { params: { from, to, action } })
  return data.data
}

export const prefetchExpenseClosePreview = (recordType, { from, to, action }) =>
  prefetchApi(expenseCloseUrl(recordType), { from, to, action })

export async function applyExpenseClose(recordType, body) {
  const { data } = await axiosInstance.post(`/operations/expense-close/${recordType}`, body)
  return data.data
}

// ---- job tracker, ticked rows, global search, party summary ----

export const jobSummaryUrl = (recordType, id) => `${rowUrl(recordType, id)}/summary`

/** -> { job, timeline, delay, dsr, documents, money? } (money only for users allowed to see expenses / bills) */
export async function fetchJobSummary(recordType, id) {
  const { data } = await axiosInstance.get(jobSummaryUrl(recordType, id))
  return data.data
}

export const prefetchJobSummary = (recordType, id) => prefetchApi(jobSummaryUrl(recordType, id))

/** Expense / bill of the rows on screen: { [id]: { expense, billed, difference, state, noBill } } */
export async function fetchListMoney(recordType, ids) {
  const { data } = await axiosInstance.post(`/operations/${recordType}/money`, { ids }, { readOnly: true })
  return data.data
}

const fileNameOf = (response, fallback) =>
  /filename="?([^";]+)"?/i.exec(response.headers['content-disposition'] || '')?.[1] || fallback

/** One zip, a folder per ticked job. -> { blob, fileName, jobs } */
export async function fetchBulkDocsZip(recordType, ids) {
  const response = await axiosInstance.post(
    `/operations/${recordType}/bulk/docs-zip`,
    { ids },
    { responseType: 'blob', readOnly: true },
  )
  return {
    blob: response.data,
    fileName: fileNameOf(response, `${recordType}_documents.zip`),
    jobs: Number(response.headers['x-job-count']) || 0,
  }
}

export async function fetchBulkChallan(recordType, ids) {
  const { data } = await axiosInstance.post(
    `/operations/${recordType}/bulk/challan`,
    { ids },
    { responseType: 'blob', readOnly: true },
  )
  return data
}

/** -> { blob, printed, skipped: ['BE no', ...] } */
export async function fetchBulkLabels(recordType, ids) {
  const response = await axiosInstance.post(
    `/operations/${recordType}/bulk/labels`,
    { ids },
    { responseType: 'blob', readOnly: true },
  )
  const skipped = decodeURIComponent(response.headers['x-skipped-jobs'] || '')
  return {
    blob: response.data,
    printed: Number(response.headers['x-printed-jobs']) || 0,
    skipped: skipped ? skipped.split(', ') : [],
  }
}

/** -> { results: [{ id, recordType, beNo, beDate, jobId, partyName, portCode, mode, matched }] } */
export async function searchJobs(q, signal) {
  const { data } = await axiosInstance.get('/operations/search', { params: { q }, signal })
  return data.data
}

const partyUrl = '/operations/party-summary'

export async function fetchPartySummary(name) {
  const { data } = await axiosInstance.get(partyUrl, { params: { name } })
  return data.data
}

export const prefetchPartySummary = (name) => name && prefetchApi(partyUrl, { name })
