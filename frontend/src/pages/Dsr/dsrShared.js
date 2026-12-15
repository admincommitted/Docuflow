import { useEffect, useState } from 'react'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import { notify } from '@/components/ui/notify'

// Small things every DSR tab uses.

/** The status steps of a record type: [{ step, text, section }] ([] until loaded or with no record type). */
export function useDsrStatuses(recordType) {
  const [statuses, setStatuses] = useState([])
  useEffect(() => {
    if (!recordType) return undefined
    let live = true
    axiosInstance
      .get('/dsr/statuses', { params: { recordType } })
      .then(({ data }) => live && setStatuses(data.data))
      .catch((error) => notify.error('Status list not loaded', { description: errorMessage(error) }))
    return () => {
      live = false
    }
  }, [recordType])
  return recordType ? statuses : []
}

/** The history text ("A (Up. By X) 12-12-2026 11:51 AM, B ...") as a list of { text, by, at }. */
export function splitHistory(history) {
  return String(history || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const at = entry.match(/(\d{2}-\d{2}-\d{4} \d{1,2}:\d{2} ?[AP]M)$/i)?.[1] || ''
      const rest = at ? entry.slice(0, -at.length).trim() : entry
      const by = rest.match(/\(Up\. By ([^)]*)\)\s*$/i)?.[1] || ''
      const text = by ? rest.replace(/\(Up\. By [^)]*\)\s*$/i, '').trim() : rest
      return { text, by, at }
    })
}
