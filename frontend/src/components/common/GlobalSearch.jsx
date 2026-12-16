import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleArrowLeft, CircleArrowRight, LoaderCircle, Search } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/utils/axiosInstance'
import { useUiStore } from '@/store/uiStore'
import { jobLink } from './jobSearch'
import { searchJobs } from '@/pages/Operation/operationApi'

const MIN_LENGTH = 3
const DEBOUNCE_MS = 250

/** The search button of the sidebar (a box when the sidebar is open, an icon when folded). */
export function JobSearchButton({ collapsed }) {
  const setOpen = useUiStore((state) => state.setJobSearchOpen)
  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)
  return (
    <button
      type="button"
      aria-label="Search jobs (Ctrl+K)"
      title="Search jobs (Ctrl+K)"
      onClick={() => setOpen(true)}
      className={cn(
        'tw:flex tw:h-7 tw:w-full tw:cursor-pointer tw:items-center tw:gap-1.5 tw:rounded-md tw:border tw:border-(--sidebar-border) tw:bg-transparent tw:px-2 tw:text-[12px] tw:text-muted-foreground tw:transition-colors tw:hover:border-primary/50',
        collapsed && 'tw:lg:size-8 tw:lg:justify-center tw:lg:px-0',
      )}
    >
      <Search className="tw:size-3.5 tw:shrink-0" />
      <span className={cn('tw:flex-1 tw:truncate tw:text-left', collapsed && 'tw:lg:hidden')}>Search jobs</span>
      <kbd
        className={cn(
          'tw:rounded tw:border tw:border-border tw:px-1 tw:font-mono tw:text-[10px]',
          collapsed && 'tw:lg:hidden',
        )}
      >
        {isMac ? '⌘K' : 'Ctrl K'}
      </kbd>
    </button>
  )
}

const TYPE = {
  import: { label: 'Import', icon: CircleArrowLeft, number: 'BE' },
  export: { label: 'Export', icon: CircleArrowRight, number: 'SB' },
}

/** The job search popup: BE / SB, HAWB / MAWB, container, job, docket or party; Enter opens the job. */
export default function GlobalSearch() {
  const open = useUiStore((state) => state.jobSearchOpen)
  const setOpen = useUiStore((state) => state.setJobSearchOpen)
  const navigate = useNavigate()
  const [text, setText] = useState('')
  // the answer for one search text: { term, results, error }; an older answer than the text shows as loading
  const [answer, setAnswer] = useState({ term: '', results: [], error: '' })
  const term = text.trim()
  const searching = term.length >= MIN_LENGTH
  const loading = searching && answer.term !== term
  const results = searching && !loading ? answer.results : []
  const error = searching && !loading ? answer.error : ''

  useEffect(() => {
    if (!searching) return undefined
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const found = await searchJobs(term, controller.signal)
        setAnswer({ term, results: found.results, error: '' })
      } catch (failure) {
        if (!controller.signal.aborted) setAnswer({ term, results: [], error: errorMessage(failure) })
      }
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [term, searching])

  const close = (next) => {
    setOpen(next)
    if (!next) setText('')
  }
  const choose = (hit) => {
    close(false)
    navigate(jobLink(hit))
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="tw:top-[15%] tw:translate-y-0 tw:p-0 tw:sm:max-w-xl" showCloseButton={false}>
        <DialogTitle className="tw:sr-only">Search jobs</DialogTitle>
        <DialogDescription className="tw:sr-only">
          BE / SB no, HAWB / MAWB, container, job or docket no, or party name
        </DialogDescription>
        <Command shouldFilter={false} className="tw:rounded-lg">
          <div className="tw:relative">
            <CommandInput
              value={text}
              onValueChange={setText}
              placeholder="BE / SB, HAWB / MAWB, container, job, docket or party"
              autoFocus
            />
            {loading && (
              <LoaderCircle className="tw:absolute tw:top-1.5 tw:right-2 tw:size-4 tw:animate-spin tw:text-muted-foreground" />
            )}
          </div>
          <CommandList className="tw:max-h-[60vh]">
            {!searching ? (
              <p className="tw:px-3 tw:py-4 tw:text-center tw:text-[12px] tw:text-muted-foreground">
                Type at least {MIN_LENGTH} characters
              </p>
            ) : error ? (
              <p className="tw:px-3 tw:py-4 tw:text-center tw:text-[12px] tw:text-destructive">{error}</p>
            ) : (
              !loading && <CommandEmpty>No job found for "{term}"</CommandEmpty>
            )}
            {results.map((hit) => {
              const type = TYPE[hit.recordType]
              const Icon = type.icon
              return (
                <CommandItem
                  key={`${hit.recordType}-${hit.id}`}
                  value={`${hit.recordType}-${hit.id}`}
                  onSelect={() => choose(hit)}
                  className="tw:gap-2 tw:py-1.5"
                >
                  <Icon className="tw:size-4 tw:text-primary" />
                  <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col">
                    <span className="tw:truncate tw:text-[12.5px] tw:font-semibold">
                      {type.number} {hit.beNo || '—'}
                      <span className="tw:font-normal tw:text-muted-foreground"> · {hit.beDate || '—'}</span>
                      {hit.jobId && <span className="tw:font-normal tw:text-muted-foreground"> · Job {hit.jobId}</span>}
                    </span>
                    <span className="tw:truncate tw:text-[11.5px] tw:text-muted-foreground">
                      {hit.partyName || '—'} · {hit.portCode || '—'}
                      {hit.mode ? ` (${hit.mode})` : ''}
                    </span>
                  </div>
                  <span className="tw:shrink-0 tw:rounded tw:bg-muted tw:px-1.5 tw:text-[10.5px] tw:text-muted-foreground">
                    {type.label}
                    {hit.matched ? ` · ${hit.matched}` : ''}
                  </span>
                </CommandItem>
              )
            })}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
