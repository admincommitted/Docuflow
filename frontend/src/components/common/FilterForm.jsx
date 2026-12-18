import { useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * The filter form of a list. On a phone only the search box (className "phone-search"), the Search button and a
 * "Filters" button show; the other filters open under them, two on a line, and fold again after a search.
 * Children with className "phone-keep" always show. summary: the filters in use, shown while folded (a date range).
 * The layout is in styles/tailwind.css (.filter-form).
 */
export default function FilterForm({ onSubmit, summary, className, children }) {
  const [open, setOpen] = useState(false)
  const Icon = open ? X : SlidersHorizontal
  return (
    <form
      data-open={open ? '' : undefined}
      onSubmit={(event) => {
        setOpen(false)
        onSubmit(event)
      }}
      className={cn('filter-form', className)}
    >
      {children}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="phone-toggle tw:hidden tw:h-8 tw:cursor-pointer tw:items-center tw:gap-1.5 tw:rounded-md tw:border tw:border-border tw:bg-card tw:px-2.5 tw:text-[12px] tw:font-semibold tw:text-foreground tw:max-md:inline-flex"
      >
        <Icon className="tw:size-3.5" /> {open ? 'Close' : 'Filters'}
      </button>
      {summary && !open && (
        <span className="phone-summary tw:hidden tw:text-[11.5px] tw:text-muted-foreground tw:max-md:block">
          {summary}
        </span>
      )}
    </form>
  )
}

/** "11-12-2026 to 18-12-2026" for the summary; empty without dates. */
export const datesText = (from, to) => [from, to].filter(Boolean).join(' to ')
