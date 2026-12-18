import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eraser, FileSpreadsheet, Info, ListFilter, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'
import { Badge, Button, DataTable, Hint, IconButton, Input, Pagination, Skeleton } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { clearApiCache, errorMessage } from '@/utils/axiosInstance'

// Shared parts of the Warehouse tabs: date-time text, the server-paged list loader + its table card, notices,
// the facts strip and a row action button that keeps its tooltip while disabled.

const PAGE_SIZES = [10, 25, 50, 100, 200]
const DEFAULT_PAGE_SIZE = 25
const SKELETON_ROWS = 10

/** 'yyyy-MM-dd[ T]HH:mm[:ss...]' -> 'dd-MM-yyyy HH:mm'; 'yyyy-MM-dd' -> 'dd-MM-yyyy'; other text as it is */
export function dmyHm(value) {
  const text = String(value || '').trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(text)
  if (!match) return text
  const date = `${match[3]}-${match[2]}-${match[1]}`
  return match[4] ? `${date} ${match[4]}:${match[5]}` : date
}

/** loadPage({ ...applied, page, pageSize }) -> { rows, total }. search(filters) applies the filters (page 1). */
export function useServerList(loadPage, defaults, label) {
  const [filters, setFilters] = useState(defaults)
  const [applied, setApplied] = useState(defaults)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [result, setResult] = useState({ rows: [], total: 0, totalBoxes: null })
  const [loading, setLoading] = useState(true)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let live = true
    const load = async () => {
      setLoading(true)
      try {
        const answer = await loadPage({ ...applied, page, pageSize })
        if (live) setResult(answer)
      } catch (error) {
        if (live) notify.error(`${label} not loaded`, { description: errorMessage(error) })
      } finally {
        if (live) setLoading(false)
      }
    }
    load()
    return () => {
      live = false
    }
  }, [loadPage, label, applied, page, pageSize, version])

  const search = useCallback((next) => {
    setApplied({ ...next })
    setPage(1)
  }, [])

  const clear = useCallback(() => {
    setFilters(defaults)
    setApplied(defaults)
    setPage(1)
  }, [defaults])

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  return {
    filters,
    setFilters,
    applied,
    search,
    clear,
    reload,
    result,
    loading,
    page,
    pageSize,
    setPage,
    setPageSize: (size) => {
      setPageSize(size)
      setPage(1)
    },
  }
}

/** The table card: quick filter on the shown page, count, refresh, optional Excel; the pager under the table. */
export function WarehouseTable({ list, columns, noun, quickFilterKeys, emptyText, onExport, exporting, extra, phone }) {
  const [quickFilter, setQuickFilter] = useState('')
  const { result, loading, page, pageSize, setPage, setPageSize, reload } = list

  const shownRows = useMemo(() => {
    const needle = quickFilter.trim().toLowerCase()
    if (!needle) return result.rows
    return result.rows.filter((row) =>
      quickFilterKeys.some((key) =>
        String(row[key] ?? '')
          .toLowerCase()
          .includes(needle),
      ),
    )
  }, [result.rows, quickFilter, quickFilterKeys])

  return (
    <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
        <div className="phone-fill tw:w-56 tw:max-w-full">
          <Input
            leftIcon={ListFilter}
            placeholder="Filter this page"
            value={quickFilter}
            onChange={(event) => setQuickFilter(event.target.value)}
          />
        </div>
        <Badge variant="info">
          {quickFilter.trim() ? `${shownRows.length} of ` : ''}
          {result.total.toLocaleString('en-IN')} {noun}
        </Badge>
        {extra}
        <div className="tw:ml-auto tw:flex tw:items-center tw:gap-1">
          <IconButton
            icon={RefreshCw}
            label="Reload"
            variant="outline"
            iconClassName={loading ? 'tw:animate-spin' : ''}
            disabled={loading}
            onClick={() => {
              clearApiCache()
              reload()
            }}
          />
          {onExport && (
            <Hint text="All rows of these filters, not only this page">
              <Button variant="success" onClick={onExport} disabled={exporting || !result.total}>
                {exporting ? <LoaderCircle className="tw:animate-spin" /> : <FileSpreadsheet />} Excel
              </Button>
            </Hint>
          )}
        </div>
      </div>
      <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
        {loading && !result.rows.length ? (
          <div className="tw:flex tw:flex-col tw:gap-1.5 tw:p-2">
            {Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <Skeleton key={index} className="tw:h-6" />
            ))}
          </div>
        ) : (
          <DataTable
            phone={phone}
            columns={columns}
            rows={shownRows}
            emptyText={emptyText}
            className={loading ? 'tw:whitespace-nowrap tw:opacity-60' : 'tw:whitespace-nowrap'}
            containerClassName="tw:h-full"
          />
        )}
      </div>
      {result.total > PAGE_SIZES[0] && (
        <div className="tw:border-t tw:border-border tw:px-2 tw:py-1.5">
          <Pagination
            page={page}
            pageSize={pageSize}
            total={result.total}
            pageSizes={PAGE_SIZES}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            disabled={loading}
          />
        </div>
      )}
    </div>
  )
}

/** An icon button of a table row; a disabled one still shows why in its tooltip. */
export function RowAction({ icon: Icon, label, disabledReason, className, onClick }) {
  const disabled = Boolean(disabledReason)
  return (
    <Hint text={disabled ? disabledReason : label}>
      <span className="tw:inline-flex" tabIndex={disabled ? 0 : undefined}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          disabled={disabled}
          className={className}
          onClick={onClick}
        >
          <Icon />
        </Button>
      </span>
    </Hint>
  )
}

export function Notice({ tone = 'info', children, className }) {
  const Icon = tone === 'warning' ? TriangleAlert : Info
  return (
    <p
      className={cn(
        'tw:m-0 tw:flex tw:items-start tw:gap-2 tw:rounded-md tw:border tw:px-2.5 tw:py-1.5 tw:text-[12px]',
        tone === 'warning'
          ? 'tw:border-warning/30 tw:bg-warning/10 tw:text-warning'
          : 'tw:border-primary/25 tw:bg-primary/5 tw:text-head',
        className,
      )}
    >
      <Icon className="tw:mt-px tw:size-3.5 tw:shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** facts: [[label, value], ...] in a light strip */
export function FactsStrip({ facts, className }) {
  return (
    <div
      className={cn(
        'tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-1 tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:px-2 tw:py-1.5 tw:sm:grid-cols-4 tw:lg:grid-cols-7',
        className,
      )}
    >
      {facts.map(([label, value]) => (
        <div key={label} className="tw:min-w-0">
          <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">{label}</p>
          <p className="tw:m-0 tw:truncate tw:text-[12px] tw:font-semibold" title={value || ''}>
            {value || '-'}
          </p>
        </div>
      ))}
    </div>
  )
}

export const firstError = (errors) => Object.values(errors).find(Boolean) || ''

/** The sticky bar under a form: a note on the left, Clear + the save button on the right. */
export function SaveBar({ note, onClear, onSave, saving, disabled, saveIcon: SaveIcon, saveLabel }) {
  return (
    <div className="tw:sticky tw:bottom-0 tw:z-10 tw:flex tw:flex-wrap tw:items-center tw:justify-end tw:gap-2 tw:rounded-md tw:border tw:border-border tw:bg-background tw:px-2.5 tw:py-1.5">
      <span className="tw:mr-auto tw:text-[11px] tw:text-muted-foreground">{note}</span>
      <Button onClick={onClear} disabled={saving}>
        <Eraser /> Clear
      </Button>
      <Button variant="default" onClick={onSave} disabled={saving || disabled}>
        {saving ? <LoaderCircle className="tw:animate-spin" /> : <SaveIcon />} {saveLabel}
      </Button>
    </div>
  )
}

export function ManualBadge() {
  return (
    <Hint text="Entered without a BE / SB: link it before Stock Out">
      <Badge variant="warning">Manual – not linked</Badge>
    </Hint>
  )
}
