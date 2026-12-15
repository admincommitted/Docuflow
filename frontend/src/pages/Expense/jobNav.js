// The jobs of the list page the user came from (Work Queue tab, Import / Export list, Console tab), kept per list so
// Expense Filling can step to the previous / next job. key: the Work Queue tab or the record type.

const storageKey = (key) => `docuflow-jobnav-${key}`

/** jobs: [{ recordType, shipmentId, beNo }] in the order shown */
export function saveJobNav(key, jobs) {
  try {
    sessionStorage.setItem(
      storageKey(key),
      JSON.stringify(
        jobs
          .filter((job) => job.recordType && job.shipmentId)
          .map(({ recordType, shipmentId, beNo }) => ({ recordType, shipmentId: Number(shipmentId), beNo })),
      ),
    )
  } catch {
    // storage full or blocked: the page just shows no previous / next
  }
}

export function readJobNav(key) {
  try {
    const jobs = JSON.parse(sessionStorage.getItem(storageKey(key)))
    return Array.isArray(jobs) ? jobs : []
  } catch {
    return []
  }
}

export const expenseFillingUrl = (job, back) =>
  `/expense-filling?type=${job.recordType}&id=${job.shipmentId}${back ? `&back=${back}` : ''}`
