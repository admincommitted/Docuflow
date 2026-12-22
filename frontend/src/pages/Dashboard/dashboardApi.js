import axiosInstance from '@/utils/axiosInstance'

/** The dashboard counters: { counts: [{ key, label, value }], loadedAt }. refresh = read again, not the server's cache. */
export async function fetchDashboardCounts({ refresh = false } = {}) {
  const { data } = await axiosInstance.get('/dashboard/counts', { params: refresh ? { refresh: 1 } : undefined })
  return data.data
}

/** Analytics: shipments in a BE/SB date range (per day, party, port, origin; Import and Export). */
// also money: { money, lastYear } = bills, expenses and margin of those jobs, now and the same days a year before
export async function fetchAnalyticsSummary({ from, to, client = '', party = '', port = '', refresh = false }) {
  // client (agent) / party (importer / exporter) / port: only those shipments
  const params = {
    from,
    to,
    ...(client && { client }),
    ...(party && { party }),
    ...(port && { port }),
    ...(refresh && { refresh: 1 }),
  }
  const { data } = await axiosInstance.get('/dashboard/analytics/summary', { params })
  return data.data
}

/** Analytics filter: every agent of all years, [{ name, count }]. */
export async function fetchAgents() {
  const { data } = await axiosInstance.get('/dashboard/analytics/agents')
  return data.data.agents
}

/** Analytics filter: every importer / exporter one agent ever had, [{ name, count }]. */
export async function fetchImportersOf(client) {
  const { data } = await axiosInstance.get('/dashboard/analytics/importers', { params: { client } })
  return data.data.importers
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
