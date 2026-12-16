import axiosInstance from '@/utils/axiosInstance'

const URL = '/masters/quotations'

const params = (filters) =>
  Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value != null))

export async function fetchQuotations(filters) {
  const { data } = await axiosInstance.get(URL, { params: params(filters) })
  return data.data
}

export async function fetchQuotation(id) {
  const { data } = await axiosInstance.get(`${URL}/${id}`)
  return data.data
}

export async function fetchQuotationOptions() {
  const { data } = await axiosInstance.get(`${URL}/options`)
  return data.data
}

/** The rate card page (HTML) as a Blob, to open in a new tab. */
export async function fetchRateCard(id) {
  const { data } = await axiosInstance.get(`${URL}/${id}/print`, { responseType: 'blob' })
  return data
}

export async function saveQuotation(id, body) {
  const { data } = id ? await axiosInstance.put(`${URL}/${id}`, body) : await axiosInstance.post(URL, body)
  return data
}

export async function setQuotationActive(id, active) {
  const { data } = await axiosInstance.patch(`${URL}/${id}/active`, { active })
  return data
}

// A rate card page fetched on hover is kept a short while, so the click opens it at once.
const RATE_CARD_FRESH_MS = 30 * 1000
const rateCardPending = new Map()

/** Starts loading the rate card page (hover / focus of the Print button). */
export function prefetchRateCard(id) {
  const kept = rateCardPending.get(id)
  if (kept && Date.now() - kept.at < RATE_CARD_FRESH_MS) return kept.promise
  const promise = fetchRateCard(id)
  promise.catch(() => rateCardPending.delete(id))
  rateCardPending.set(id, { at: Date.now(), promise })
  return promise
}

/** The rate card page: the one loading / loaded on hover when still fresh, else a new fetch. */
export async function takeRateCard(id) {
  const blob = await prefetchRateCard(id)
  rateCardPending.delete(id)
  return blob
}

export const prefetchRateCardProps = (id) => {
  const start = () => prefetchRateCard(id).catch(() => {})
  return { onMouseEnter: start, onFocus: start, onTouchStart: start }
}

/** body: { values: { chargeableWeight, ... }, mode: 'mandatory' | 'all', include: [lineId] } */
export async function fetchEstimate(id, body) {
  const { data } = await axiosInstance.post(`${URL}/${id}/estimate`, body, { readOnly: true })
  return data.data
}

/** The estimate page (HTML) as a Blob, to open in a new tab. */
export async function fetchEstimatePage(id, body) {
  const { data } = await axiosInstance.post(`${URL}/${id}/estimate/print`, body, {
    responseType: 'blob',
    readOnly: true,
  })
  return data
}

export async function renewQuotation(id, body) {
  const { data } = await axiosInstance.post(`${URL}/${id}/renew`, body)
  return data
}
