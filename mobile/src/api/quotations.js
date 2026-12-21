import { Platform } from 'react-native'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { api } from './client'
import { canOpen } from '../store/sessionStore'

/** /api/masters/quotations - client rate cards, the same calls as the web Quotation page (the server checks the page). */
const URL = '/masters/quotations'

// Quotation (create, edit, renew, on / off) and Quotation View (look, estimate, print): the old two menu entries
export const QUOTATION_PAGES = ['master-quotation', 'master-quotation-report']
export const canSeeQuotations = (pages) => canOpen(pages, ...QUOTATION_PAGES)
export const canEditQuotations = (pages) => canOpen(pages, 'master-quotation')

const params = (filters) =>
  Object.fromEntries(Object.entries(filters ?? {}).filter(([, value]) => value !== '' && value != null))

export const quotationsApi = {
  list: (filters) => api.get(URL, { params: params(filters) }).then((answer) => answer.data),
  one: (id) => api.get(`${URL}/${id}`).then((answer) => answer.data),
  // the first call after the server starts can take long (it reads the port codes of every shipment)
  options: () => api.get(`${URL}/options`, { timeout: 90000 }).then((answer) => answer.data),
  save: (id, body) => (id ? api.put(`${URL}/${id}`, body) : api.post(URL, body)),
  setActive: (id, active) => api.patch(`${URL}/${id}/active`, { active }),
  renew: (id, body) => api.post(`${URL}/${id}/renew`, body),
  estimate: (id, body) => api.post(`${URL}/${id}/estimate`, body).then((answer) => answer.data),
  // the printed pages come as HTML (not wrapped like the other answers)
  rateCardHtml: (id) => api.get(`${URL}/${id}/print`, { responseType: 'text', transformResponse: (raw) => raw }),
  estimateHtml: (id, body) =>
    api.post(`${URL}/${id}/estimate/print`, body, { responseType: 'text', transformResponse: (raw) => raw }),
}

export const quotationListQuery = (filters) => ({
  queryKey: ['quotations', 'list', filters ?? null],
  queryFn: () => quotationsApi.list(filters),
  staleTime: 60 * 1000,
})
export const quotationQuery = (id) => ({
  queryKey: ['quotations', 'one', String(id)],
  queryFn: () => quotationsApi.one(id),
  staleTime: 60 * 1000,
})
export const quotationOptionsQuery = {
  queryKey: ['quotations', 'options'],
  queryFn: quotationsApi.options,
  staleTime: 5 * 60 * 1000,
}

/** A printed page (rate card, estimate) as a PDF to share (WhatsApp, mail, print); the web preview prints it. */
export async function sharePage(html, fileName) {
  if (Platform.OS === 'web') return Print.printAsync({ html })
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 })
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not open on this phone.')
  return Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: fileName, UTI: 'com.adobe.pdf' })
}

// ---------- labels: the values are the ones the server expects (quotation.rules.js) ----------
export const BASIS_OPTIONS = [
  { value: 'flat', label: 'Flat' },
  { value: 'perUnit', label: 'Per unit' },
  { value: 'percent', label: 'Percent of' },
  { value: 'slab', label: 'Slab' },
  { value: 'actual', label: 'At actual' },
]
export const UNIT_OPTIONS = [
  { value: 'chargableWT', label: 'Chargeable wt' },
  { value: 'WT', label: 'Gross wt' },
  { value: 'PKG', label: 'Packages' },
  { value: 'nosOfItem', label: 'Items' },
]
export const PERCENT_OF_OPTIONS = [
  { value: 'TOT_ASS_Val', label: 'Assessable value' },
  { value: 'Total_Duty', label: 'Duty' },
]
export const SLAB_ON_OPTIONS = [
  { value: 'chargableWt', label: 'Chargeable wt' },
  { value: 'Wt', label: 'Gross wt' },
  { value: 'pkg', label: 'Packages' },
  { value: 'nosOfItem', label: 'Items' },
  { value: 'TOT_ASS_Val', label: 'Assessable value' },
]
export const SLAB_RULE_OPTIONS = [
  { value: 'fixed', label: 'Fixed', note: 'Amount of the slab the value falls in' },
  { value: 'perUnit', label: 'Per unit', note: 'Each unit at its slab rate' },
  { value: 'perBlock', label: 'Per block', note: 'Full slabs at their amount, the last per block' },
  { value: 'blockPerUnit', label: 'Block in every slab', note: 'Every slab per block' },
]
export const BLOCK_RULES = ['perBlock', 'blockPerUnit']

// the estimate's shipment values, in the order the server names them in `inputs`
export const ESTIMATE_INPUTS = {
  chargeableWeight: 'Chargeable wt (kg)',
  grossWeight: 'Gross wt (kg)',
  packages: 'Packages',
  items: 'Items',
  assessableValue: 'Assessable value (₹)',
  duty: 'Duty (₹)',
}

export const EXPIRING_DAYS = 15
export const RENEW_WITHIN_DAYS = 30

const DAY_MS = 86400000
const dayNumber = (ymd) => Math.round(Date.parse(`${String(ymd).slice(0, 10)}T00:00:00Z`) / DAY_MS)

/** whole days from today (India time) to a YYYY-MM-DD date; negative = past */
export function daysUntil(ymd, today) {
  if (!ymd) return null
  return dayNumber(ymd) - dayNumber(today)
}

/** YYYY-MM-DD moved by days / years */
export function shiftDate(ymd, { days = 0, years = 0 }) {
  const date = new Date(`${String(ymd).slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return ''
  date.setUTCFullYear(date.getUTCFullYear() + years)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** Rs figure the office way: 1,23,456.5 */
export const rupees = (value) =>
  `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

/** "Ends in 5 days" / "Ended" while it is still on, so a card about to stop billing is seen */
export function expiryBadge(row, today) {
  const left = daysUntil(row.validTo, today)
  if (row.active === false || left == null) return null
  if (left < 0) return { label: 'Ended', tone: 'red' }
  if (left <= EXPIRING_DAYS) return { label: left === 0 ? 'Ends today' : `Ends in ${left} days`, tone: 'amber' }
  return null
}
