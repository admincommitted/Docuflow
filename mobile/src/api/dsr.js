import { api } from './client'

/** the lists of the DSR tab (the web DSR Review "Planned" filter) */
export const DSR_VIEWS = [
  { key: 'mine', label: 'My plan', needs: 'dsr-plan' },
  { key: 'none', label: 'Not planned' },
  { key: 'all', label: 'All open' },
  { key: 'closed', label: 'Closed' },
]

export const PAGE_SIZE = 25

/** the list's filters as the server takes them; dates only without a search (a search finds the DSR whatever its date) */
export const listParams = ({ view, recordType, priority, search, from, to }) => ({
  planned: view === 'closed' ? 'all' : view,
  recordType: recordType || undefined,
  priority: priority ? 'true' : undefined,
  search: search || undefined,
  searchIn: 'all',
  from: search ? undefined : from || undefined,
  to: search ? undefined : to || undefined,
})

export const dsrApi = {
  list: (filters, page) =>
    api
      .get(filters.view === 'closed' ? '/dsr/closed' : '/dsr/open', { params: { ...listParams(filters), page, pageSize: PAGE_SIZE } })
      .then((answer) => answer.data),
  history: (id) => api.get(`/dsr/${id}/history`).then((answer) => answer.data),
  statuses: (recordType) => api.get('/dsr/statuses', { params: { recordType } }).then((answer) => answer.data),
  updateStatus: (id, body) => api.post(`/dsr/${id}/status`, body),
  close: (id, force) => api.post(`/dsr/${id}/close`, { force }),
  reopen: (id) => api.post(`/dsr/${id}/reopen`),
  plan: (ids) => api.post('/dsr/plan', { ids }),
  giveBack: (ids) => api.post('/dsr/return', { ids }),
}

export const historyQuery = (id) => ({
  queryKey: ['dsr-history', String(id)],
  queryFn: () => dsrApi.history(id),
  staleTime: 30_000,
})

// the status steps hardly ever change: read once per app start
export const statusesQuery = (recordType) => ({
  queryKey: ['dsr-statuses', recordType],
  queryFn: () => dsrApi.statuses(recordType),
  staleTime: Infinity,
  enabled: Boolean(recordType),
})
