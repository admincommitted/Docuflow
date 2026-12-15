import axiosInstance from '@/utils/axiosInstance'

/** The dashboard counters: { counts: [{ key, label, value }], loadedAt }. refresh = read again, not the server's cache. */
export async function fetchDashboardCounts({ refresh = false } = {}) {
  const { data } = await axiosInstance.get('/dashboard/counts', { params: refresh ? { refresh: 1 } : undefined })
  return data.data
}

/** Analytics: shipments in a BE/SB date range (per day, party, port, origin; Import and Export). */
export async function fetchAnalyticsSummary({ from, to, refresh = false }) {
  const params = refresh ? { from, to, refresh: 1 } : { from, to }
  const { data } = await axiosInstance.get('/dashboard/analytics/summary', { params })
  return data.data
}

/** Analytics: per year and month (old Yearly Volume). type Import | Export, via Both | Air | Sea. */
export async function fetchYearlyVolume({ type, via }) {
  const { data } = await axiosInstance.get('/dashboard/analytics/yearly', { params: { type, via } })
  return data.data
}

/** Analytics: pending IGM and pending release, counted by age. */
export async function fetchPendingAgeing() {
  const { data } = await axiosInstance.get('/dashboard/analytics/pending')
  return data.data
}
