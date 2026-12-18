import { api } from './client'

const fresh = (refresh) => (refresh ? { refresh: 1 } : {})

/** the web Dashboard → Analytics figures (kept on the server a few minutes) */
export const analyticsApi = {
  summary: (refresh) => api.get('/dashboard/analytics/summary', { params: fresh(refresh) }).then((answer) => answer.data),
  yearly: (type, refresh) =>
    api.get('/dashboard/analytics/yearly', { params: { type, ...fresh(refresh) } }).then((answer) => answer.data),
  pending: (refresh) => api.get('/dashboard/analytics/pending', { params: fresh(refresh) }).then((answer) => answer.data),
}
