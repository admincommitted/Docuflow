import axiosInstance from '@/utils/axiosInstance'

/** The dashboard counters: { counts: [{ key, label, value }], loadedAt }. refresh = read again, not the server's cache. */
export async function fetchDashboardCounts({ refresh = false } = {}) {
  const { data } = await axiosInstance.get('/dashboard/counts', { params: refresh ? { refresh: 1 } : undefined })
  return data.data
}
