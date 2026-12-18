import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './button'
import { SelectBox } from './select-box'

/** The rows-per-page choices every list offers. */
export const PAGE_SIZE_OPTIONS = [25, 50, 100, 200, 500]

const GAP = 'gap'

/**
 * The page buttons to show: always the first and the last page, the current one with `around` pages on each side,
 * and a "…" where pages are left out - e.g. page 1 of 20: 1 2 … 20; page 7: 1 … 6 7 8 … 20.
 */
export function pageButtons(page, totalPages, around = 1) {
  const buttons = []
  for (let number = 1; number <= totalPages; number += 1) {
    const near = Math.abs(number - page) <= around
    if (number === 1 || number === totalPages || near) buttons.push(number)
    else if (buttons[buttons.length - 1] !== GAP) buttons.push(GAP)
  }
  return buttons
}

/**
 * The pager under a table (its right end): rows per page, "2 / 4" (page / pages), previous / page numbers / next.
 * On a phone only the arrows and the page numbers show. The page and the page size live in the screen's state
 * (not in the address bar); the screen asks the server for that page.
 *   page, pageSize, total       - the current page (1 = first), rows per page, rows in all
 *   onPageChange(page)          - a page button / an arrow
 *   onPageSizeChange(size)      - a new rows-per-page (the screen goes back to page 1)
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizes = PAGE_SIZE_OPTIONS,
  disabled,
  className,
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, page), totalPages)
  const firstRow = total ? (current - 1) * pageSize + 1 : 0
  const lastRow = Math.min(current * pageSize, total)
  const goTo = (number) => {
    const target = Math.min(Math.max(1, number), totalPages)
    if (target === current) return
    onPageChange(target)
    // a phone scrolls the whole page: the new rows start at its top (a computer's list does not scroll <main>)
    document.querySelector('main.app-page')?.scrollTo({ top: 0 })
  }

  const numbers = (around, extraClass) => (
    <div className={cn('tw:items-center tw:gap-1', extraClass)}>
      {pageButtons(current, totalPages, around).map((number, index) =>
        number === GAP ? (
          <span key={`gap-${index}`} className="tw:px-0.5 tw:text-muted-foreground" aria-hidden="true">
            …
          </span>
        ) : (
          <Button
            key={number}
            size="sm"
            variant={number === current ? 'default' : 'outline'}
            disabled={disabled}
            className="tw:min-w-6 tw:px-1.5"
            aria-current={number === current ? 'page' : undefined}
            aria-label={`Page ${number}`}
            onClick={() => goTo(number)}
          >
            {number}
          </Button>
        ),
      )}
    </div>
  )

  return (
    <nav
      aria-label="Pages"
      data-slot="pager"
      className={cn(
        'tw:flex tw:flex-wrap tw:items-center tw:justify-end tw:gap-x-4 tw:gap-y-2 tw:text-[12px] tw:text-muted-foreground',
        className,
      )}
    >
      {onPageSizeChange && (
        <div className="tw:hidden tw:sm:block" title="Rows per page">
          <SelectBox
            size="sm"
            className="tw:w-20"
            value={pageSize}
            disabled={disabled}
            onValueChange={(size) => onPageSizeChange(Number(size))}
            options={pageSizes.map((size) => ({ value: size, label: String(size) }))}
          />
        </div>
      )}
      <span className="tw:hidden tw:whitespace-nowrap tw:sm:inline" title={`Rows ${firstRow}-${lastRow} of ${total}`}>
        {current} / {totalPages}
      </span>
      <div className="tw:flex tw:items-center tw:gap-1">
        <Button
          size="icon-sm"
          variant="outline"
          title="Previous page"
          aria-label="Previous page"
          disabled={disabled || current === 1}
          onClick={() => goTo(current - 1)}
        >
          <ChevronLeft />
        </Button>
        {/* a phone shows fewer numbers so the pager stays on one line */}
        {numbers(0, 'tw:flex tw:sm:hidden')}
        {numbers(1, 'tw:hidden tw:sm:flex')}
        <Button
          size="icon-sm"
          variant="outline"
          title="Next page"
          aria-label="Next page"
          disabled={disabled || current === totalPages}
          onClick={() => goTo(current + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </nav>
  )
}
