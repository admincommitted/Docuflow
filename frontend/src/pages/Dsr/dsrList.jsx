import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eraser, FileSpreadsheet, Flag, ListFilter, LoaderCircle, RefreshCw, Search, TriangleAlert } from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  DateInput,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Hint,
  IconButton,
  Input,
  Pagination,
  SearchSelect,
  SelectBox,
  Skeleton,
  Switch,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useOptions } from '@/hooks/useOptions'
import axiosInstance, { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, saveBlob } from '@/utils/fileDownload'
import { today } from '@/utils/dates'
import { useDsrStatuses } from './dsrShared'

// Shared parts of the Review (open DSRs) and Close DSR (closed DSRs) tabs: the filter card, the list loader (server
// pages, last filters kept per tab in sessionStorage), the table card and a few cells.

export const SEARCH_IN_OPTIONS = [
  { value: 'all', label: 'Everywhere' },
  { value: 'job', label: 'Job No' },
  { value: 'besb', label: 'BE / SB No' },
  { value: 'master', label: 'MAWB' },
  { value: 'house', label: 'HAWB' },
  { value: 'docket', label: 'Docket No' },
  { value: 'importer', label: 'Importer / exporter' },
  { value: 'agent', label: 'Party (agent)' },
]

const RECORD_TYPE_OPTIONS = ['Import', 'Export']
const PAGE_SIZES = [10, 25, 50, 100, 200]
const DEFAULT_PAGE_SIZE = 25

export const blankFilters = (createdBy = '') => ({
  searchIn: 'all',
  search: '',
  createdBy,
  recordType: '',
  clientId: '',
  statusStep: '',
  from: '',
  to: '',
  priority: false,
  planned: 'all',
})

export const requestParams = (filters) =>
  Object.fromEntries(
    Object.entries({
      ...filters,
      search: filters.search.trim(),
      priority: filters.priority ? 'true' : '',
      planned: filters.planned === 'all' ? '' : filters.planned,
    }).filter(([, value]) => value !== '' && value != null),
  )

const savedKey = (kind) => `docuflow-dsr-${kind}`

function readSaved(kind) {
  try {
    return JSON.parse(sessionStorage.getItem(savedKey(kind)))
  } catch {
    return null
  }
}

/** kind: 'open' | 'closed'. Loads one server page with the applied filters; Search applies the form's filters. */
export function useDsrList(kind, defaults) {
  const [saved] = useState(() => readSaved(kind))
  const [filters, setFilters] = useState(() => saved?.filters || defaults)
  const [applied, setApplied] = useState(() => saved?.filters || defaults)
  const [page, setPage] = useState(saved?.page || 1)
  const [pageSize, setPageSize] = useState(saved?.pageSize || DEFAULT_PAGE_SIZE)
  const [result, setResult] = useState({ rows: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let live = true
    const load = async () => {
      setLoading(true)
      try {
        const { data } = await axiosInstance.get(`/dsr/${kind}`, {
          params: { ...requestParams(applied), page, pageSize },
        })
        if (live) setResult(data.data)
      } catch (error) {
        if (live) notify.error('DSR list not loaded', { description: errorMessage(error) })
      } finally {
        if (live) setLoading(false)
      }
    }
    load()
    return () => {
      live = false
    }
  }, [kind, applied, page, pageSize, version])

  useEffect(() => {
    sessionStorage.setItem(savedKey(kind), JSON.stringify({ filters: applied, page, pageSize }))
  }, [kind, applied, page, pageSize])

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

  const exportExcel = async () => {
    setExporting(true)
    try {
      const response = await axiosInstance.get(`/dsr/${kind}/export`, {
        params: requestParams(applied),
        responseType: 'blob',
      })
      saveBlob(response.data, `${kind}-dsr-${today()}.xlsx`)
      const count = Number(response.headers['x-row-count'] || 0).toLocaleString('en-IN')
      if (response.headers['x-capped'] === '1')
        notify.warning(`Only the first ${count} rows exported`, { description: 'Narrow the filters to get the rest' })
      else notify.success(`${count} rows exported`)
    } catch (error) {
      notify.error('Excel not made', { description: await blobErrorMessage(error) })
    } finally {
      setExporting(false)
    }
  }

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
    exportExcel,
    exporting,
  }
}

// the creator names, kept for the session: a save on the page empties the axios cache, the names do not change with it
let dsrUsersRequest = null

const fetchDsrUsers = () => {
  dsrUsersRequest ??= (async () => {
    try {
      const { data } = await axiosInstance.get('/dsr/users')
      return data.data
    } catch (error) {
      dsrUsersRequest = null
      throw error
    }
  })()
  return dsrUsersRequest
}

/** Everyone who made a DSR (+ the signed-in user), for the "Created / updated by" filter. */
function useDsrUsers(me) {
  const [names, setNames] = useState([])
  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        const loaded = await fetchDsrUsers()
        if (live) setNames(loaded)
      } catch (error) {
        if (live) notify.error('User list not loaded', { description: errorMessage(error) })
      }
    }
    load()
    return () => {
      live = false
    }
  }, [])
  return useMemo(() => {
    const all = me && !names.includes(me) ? [me, ...names] : names
    return all.map((name) => ({ value: name, label: name }))
  }, [names, me])
}

/**
 * The filter card. dateLabel names what From / To filter on (it differs per tab).
 * onSearch(filters) runs the search; onClear() goes back to the tab's defaults.
 */
export function DsrFilterForm({ filters, setFilters, onSearch, onClear, loading, me, dateLabel }) {
  const clients = useOptions('clients')
  const users = useDsrUsers(me)
  const statuses = useDsrStatuses(filters.recordType)
  const statusOptions = useMemo(
    () => statuses.map((item) => ({ value: String(item.step), label: `${item.step}. ${item.text}` })),
    [statuses],
  )
  const set = (name) => (value) => setFilters((current) => ({ ...current, [name]: value ?? '' }))

  const submit = (event) => {
    event.preventDefault()
    onSearch(filters)
  }

  return (
    <form
      onSubmit={submit}
      className="tw:flex tw:flex-wrap tw:items-end tw:gap-x-2 tw:gap-y-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5"
    >
      <FormField label="Search in" className="tw:w-36">
        <SelectBox options={SEARCH_IN_OPTIONS} value={filters.searchIn} onValueChange={set('searchIn')} />
      </FormField>
      <FormField label="Search" className="tw:w-52 tw:max-w-full">
        <Input
          leftIcon={Search}
          placeholder="Job, BE / SB, MAWB, HAWB..."
          value={filters.search}
          maxLength={100}
          onChange={(event) => set('search')(event.target.value)}
        />
      </FormField>
      <FormField label="Created / updated by" className="tw:w-44">
        <SearchSelect
          options={users}
          value={filters.createdBy}
          onValueChange={set('createdBy')}
          placeholder="All users"
          emptyText="No user"
        />
      </FormField>
      <FormField label="Record type" className="tw:w-28">
        <SelectBox
          options={RECORD_TYPE_OPTIONS}
          value={filters.recordType}
          onValueChange={(value) => setFilters((current) => ({ ...current, recordType: value, statusStep: '' }))}
          placeholder="All"
          clearable
          clearLabel="All"
        />
      </FormField>
      <FormField label="Party" className="tw:w-56 tw:max-w-full">
        <SearchSelect options={clients} value={filters.clientId} onValueChange={set('clientId')} placeholder="All" />
      </FormField>
      <FormField label="Current status" className="tw:w-56 tw:max-w-full">
        <Hint text={filters.recordType ? '' : 'Pick a record type first'}>
          <div>
            <SearchSelect
              options={statusOptions}
              value={filters.statusStep}
              onValueChange={set('statusStep')}
              placeholder="All"
              disabled={!filters.recordType}
            />
          </div>
        </Hint>
      </FormField>
      <FormField label={`${dateLabel} from`} className="tw:w-28">
        <DateInput value={filters.from} onValueChange={set('from')} maxDate={filters.to || undefined} />
      </FormField>
      <FormField label="To" className="tw:w-28">
        <DateInput value={filters.to} onValueChange={set('to')} minDate={filters.from || undefined} />
      </FormField>
      <label className="tw:flex tw:h-7 tw:cursor-pointer tw:items-center tw:gap-1.5 tw:text-[12px]">
        <Switch size="sm" checked={filters.priority} onCheckedChange={set('priority')} />
        Priority only
      </label>
      {/* Search + Clear right after the last filter, not pushed to the far edge */}
      <div className="tw:flex tw:items-center tw:gap-1.5">
        <Button type="submit" variant="default" disabled={loading}>
          {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
        </Button>
        <Button type="button" variant="outline" onClick={onClear}>
          <Eraser /> Clear
        </Button>
      </div>
    </form>
  )
}

const SKELETON_ROWS = 10

/**
 * The table card: quick filter on the shown page, count, refresh, Excel; the pager under the table.
 * actions: extra toolbar items after the count; selection: tick column (DataTable selection).
 */
export function ListTable({ list, columns, noun, quickFilterKeys, emptyText, actions, selection }) {
  const [quickFilter, setQuickFilter] = useState('')
  const { result, loading, page, pageSize, setPage, setPageSize, reload, exportExcel, exporting } = list
  // a text search is counted up to 1000 ("1000+"): while the pages are full the pager offers one page more
  const capped = Boolean(result.totalCapped)
  const pagerTotal = !capped
    ? result.total
    : result.rows.length === pageSize
      ? Math.max(result.total, page * pageSize + 1)
      : (page - 1) * pageSize + result.rows.length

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
        <div className="tw:w-56 tw:max-w-full">
          <Input
            leftIcon={ListFilter}
            placeholder="Filter this page"
            value={quickFilter}
            onChange={(event) => setQuickFilter(event.target.value)}
          />
        </div>
        <Badge variant="info">
          {quickFilter.trim() ? `${shownRows.length} of ` : ''}
          {capped ? '1000+' : result.total.toLocaleString('en-IN')} {noun}
        </Badge>
        {actions}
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
          <Hint
            text={
              result.total
                ? 'All rows of these filters (up to 20,000), not only this page'
                : 'Nothing to export: no rows for these filters'
            }
          >
            <span className="tw:inline-flex">
              <Button variant="success" onClick={exportExcel} disabled={exporting || !result.total}>
                {exporting ? <LoaderCircle className="tw:animate-spin" /> : <FileSpreadsheet />} Excel
              </Button>
            </span>
          </Hint>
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
            columns={columns}
            rows={shownRows}
            emptyText={emptyText}
            selection={selection}
            className={loading ? 'tw:whitespace-nowrap tw:opacity-60' : 'tw:whitespace-nowrap'}
            containerClassName="tw:h-full"
          />
        )}
      </div>
      {pagerTotal > PAGE_SIZES[0] && (
        <div className="tw:border-t tw:border-border tw:px-2 tw:py-1.5">
          <Pagination
            page={page}
            pageSize={pageSize}
            total={pagerTotal}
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

// ---------- cells ----------

/** 'yyyy-mm-dd[ hh:mm]' -> 'dd-mm-yyyy[ hh:mm]'; other text as it is */
export const dmy = (value) => {
  const text = String(value || '').trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(text)
  return match ? `${match[3]}-${match[2]}-${match[1]}${match[4]}` : text
}

/** Long text on one line, cut with "…" (full text on hover). */
export function TextCell({ value, width = 'tw:max-w-[200px]' }) {
  return (
    <span className={`tw:block tw:truncate ${width}`} title={value || ''}>
      {value}
    </span>
  )
}

export function StatusCell({ step, text }) {
  if (!text && step == null) return <span className="tw:text-muted-foreground">-</span>
  return (
    <Hint text={text}>
      <span className="tw:inline-flex tw:max-w-[240px] tw:items-center tw:gap-1">
        {step != null && <Badge variant="info">{step}</Badge>}
        <span className="tw:truncate">{text}</span>
      </span>
    </Hint>
  )
}

export function LastUpdateCell({ update }) {
  if (!update) return <span className="tw:text-muted-foreground">-</span>
  const detail = [update.by && `by ${update.by}`, update.at].filter(Boolean).join(', ')
  return (
    <Hint text={`${update.text}${detail ? ` (${detail})` : ''}`}>
      <span className="tw:flex tw:max-w-[260px] tw:flex-col tw:leading-tight">
        <span className="tw:truncate">{update.text}</span>
        <span className="tw:truncate tw:text-[11px] tw:text-muted-foreground">{detail}</span>
      </span>
    </Hint>
  )
}

export function DaysBadge({ days }) {
  if (days == null) return null
  const variant = days > 15 ? 'danger' : days > 7 ? 'warning' : 'neutral'
  return <Badge variant={variant}>{days}</Badge>
}

export function PriorityFlag({ on }) {
  if (!on) return null
  return (
    <Hint text="Priority plan">
      <Flag className="tw:size-3.5 tw:fill-red-500 tw:text-red-500" aria-label="Priority plan" />
    </Hint>
  )
}

/** The "by + on" of a row in one cell. */
export function ByOnCell({ by, on }) {
  if (!by && !on) return <span className="tw:text-muted-foreground">-</span>
  return (
    <span className="tw:flex tw:flex-col tw:leading-tight">
      <span>{by || '-'}</span>
      <span className="tw:text-[11px] tw:text-muted-foreground">{dmy(on)}</span>
    </span>
  )
}

/** A small yes / no popup. warning shows in an amber box above the buttons. */
export function ConfirmDialog({
  open,
  title,
  description,
  warning,
  confirmLabel,
  confirmIcon: Icon,
  busy,
  onConfirm,
  onClose,
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="tw:sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {warning ? (
            <p className="tw:m-0 tw:flex tw:items-start tw:gap-2 tw:rounded-md tw:border tw:border-warning/30 tw:bg-warning/10 tw:p-2 tw:text-[12px] tw:text-warning">
              <TriangleAlert className="tw:mt-px tw:size-4 tw:shrink-0" />
              {warning}
            </p>
          ) : (
            <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">Are you sure?</p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={warning ? 'danger' : 'default'} onClick={onConfirm} disabled={busy}>
            {busy ? <LoaderCircle className="tw:animate-spin" /> : Icon && <Icon />} {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
