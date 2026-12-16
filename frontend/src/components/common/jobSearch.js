import { useEffect } from 'react'
import { useAuthStore } from '@/store'
import { useUiStore } from '@/store/uiStore'
import { PAGES } from '@/routes/pages'

/** The page of a job and how it opens there: searched by its BE / SB no, with the tracker drawer open. */
export const jobLink = ({ recordType, id, beNo }) =>
  `/${recordType}-operation?job=${id}${beNo ? `&q=${encodeURIComponent(beNo)}` : ''}`

/** Opens the job search from anywhere with Ctrl+K / Cmd+K (only for users who may open Import or Export). */
export function useJobSearchShortcut() {
  const canSearch = useAuthStore((state) =>
    state.pages.some((page) => page === PAGES.importOperation || page === PAGES.exportOperation),
  )
  const setOpen = useUiStore((state) => state.setJobSearchOpen)
  useEffect(() => {
    if (!canSearch) return undefined
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canSearch, setOpen])
  return canSearch
}
