import { useEffect, useRef } from 'react'
import { API_REFRESHED_EVENT } from '@/utils/axiosInstance'

/**
 * Calls onRefresh when a kept read call starting with urlPrefix was fetched again in the background and came back
 * different (see the cache in utils/axiosInstance.js), so the page swaps in the new data without a spinner.
 */
export function useApiRefresh(urlPrefix, onRefresh) {
  const latest = useRef(onRefresh)
  useEffect(() => {
    latest.current = onRefresh
  })
  useEffect(() => {
    const listener = (event) => {
      if (event.detail?.url?.startsWith(urlPrefix)) latest.current()
    }
    window.addEventListener(API_REFRESHED_EVENT, listener)
    return () => window.removeEventListener(API_REFRESHED_EVENT, listener)
  }, [urlPrefix])
}
