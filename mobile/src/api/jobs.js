import { api } from './client'
import { daysAgoIso, todayIso } from '../lib/dates'

/** The lists of the Jobs tab: each view is one of the web app's list modes. */
export const VIEWS = {
  import: [
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: 'week', label: 'Last 7 days' },
    { key: 'pending', label: 'Release pending' },
    { key: 'gatepass', label: "Today's gatepass" },
    { key: 'released', label: 'Released today' },
  ],
  export: [
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: 'week', label: 'Last 7 days' },
    { key: 'pending', label: 'Handover pending' },
    { key: 'gatepass', label: "Today's gatepass" },
    { key: 'released', label: 'Released today' },
  ],
}

/** a picked From–To date range (the filter sheet), next to the fixed lists */
export const RANGE_VIEW = { key: 'range', label: 'Date range' }

/** what to search in (the web app's search fields) */
export const SEARCH_FIELDS = [
  { key: 'besb', label: 'BE / SB no' },
  { key: 'job', label: 'Job no' },
  { key: 'master', label: 'MAWB / MBL' },
  { key: 'house', label: 'HAWB / HBL' },
  { key: 'docket', label: 'Docket' },
  { key: 'impExp', label: 'Party' },
]

function paramsOf({ view, search, field, shipmentType, from, to }) {
  const base = { shipmentType: shipmentType || 'both' }
  const today = todayIso()
  switch (view) {
    case 'search':
      return { ...base, mode: 'param', search, paramField: field }
    case 'range':
      return { ...base, mode: 'date', from, to }
    case 'yesterday':
      return { ...base, mode: 'date', from: daysAgoIso(1), to: daysAgoIso(1) }
    case 'week':
      return { ...base, mode: 'date', from: daysAgoIso(6), to: today }
    case 'pending':
      return { ...base, mode: 'pending' }
    case 'gatepass':
      return { ...base, mode: 'gatepass', from: today, to: today }
    case 'released':
      return { ...base, mode: 'released', from: today, to: today }
    default:
      return { ...base, mode: 'today' }
  }
}

export const jobsApi = {
  list: (type, filters) => api.get(`/operations/${type}`, { params: paramsOf(filters) }).then((answer) => answer.data),
  summary: (type, id) => api.get(`/operations/${type}/${id}/summary`).then((answer) => answer.data),
  search: (q) => api.get('/operations/search', { params: { q } }).then((answer) => answer.data.results),
  party: (name) => api.get('/operations/party-summary', { params: { name } }).then((answer) => answer.data),
  counts: (refresh) =>
    api.get('/dashboard/counts', { params: refresh ? { refresh: 1 } : {} }).then((answer) => answer.data),
}

export const summaryQuery = (type, id) => ({
  queryKey: ['job', type, String(id)],
  queryFn: () => jobsApi.summary(type, id),
  staleTime: 60_000,
})
