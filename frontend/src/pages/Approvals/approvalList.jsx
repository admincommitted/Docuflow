import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eraser, FileSpreadsheet, FolderOpen, ListFilter, LoaderCircle, RefreshCw, Search } from 'lucide-react'
import FilterForm, { datesText } from '@/components/common/FilterForm'
import {
  Badge,
  Button,
  DataTable,
  DateInput,
  FormField,
  Hint,
  IconButton,
  Input,
  Pagination,
  SearchSelect,
  SelectBox,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useApiRefresh } from '@/hooks/useApiRefresh'
import { useOptions } from '@/hooks/useOptions'
import { clearApiCache, errorMessage, prefetchApi, prefetchProps } from '@/utils/axiosInstance'
import { today } from '@/utils/dates'
import { blobErrorMessage, saveBlob } from '@/utils/fileDownload'
import { saveJobNav } from '@/pages/Expense/jobNav'
import { CHARGE_OPTIONS_URL, fetchApprovalExcel, fetchApprovalList, fetchChargeOptions } from './approvalsApi'

// Shared parts of the Expenses and Bills tabs: the list loader (server pages, last filters kept per tab in
// sessionStorage), the filter card and the table card.

const PAGE_SIZES = [10, 25, 50, 100]
const DEFAULT_PAGE_SIZE = 25
const RECORD_TYPE_OPTIONS = ['Import', 'Export']

export const money = (value) =>
  value == null ? '—' : `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/** 'yyyy-mm-dd[ hh:mm]' -> 'dd-mm-yyyy[ hh:mm]'; other text as it is */
export const dmy = (value) => {
  const text = String(value || '').trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(text)
  return match ? `${match[3]}-${match[2]}-${match[1]}${match[4]}` : text
}

export const blankFilters = (status = 'pending') => ({
  status,
  source: 'jobs',
  search: '',
  recordType: '',
  expenseById: '',
  charge: '',
  dateBy: 'be',
  from: '',
  to: '',
})

const requestParams = ({ source: _source, ...filters }) =>
  Object.fromEntries(
    Object.entries({ ...filters, search: (filters.search || '').trim() }).filter(
      ([, value]) => value !== '' && value != null,
    ),
  )

/** the list address: the Bills tab reads break bulk (console) bills with Source = Break bulk */
const listKind = (kind, filters) => (kind === 'bills' && filters.source === 'console' ? 'console-bills' : kind)

const savedKey = (kind) => `docuflow-approvals-${kind}`

function readSaved(kind) {
  try {
    return JSON.parse(sessionStorage.getItem(savedKey(kind)))
  } catch {
    return null
  }
}

/**
 * kind: 'expenses' | 'bills' | 'accounts' | 'billing'. Loads one server page with the applied filters; Search applies the
 * form's filters. defaultStatus: the Status a new / cleared list starts with; makeBlank(status): a tab's own blank filters.
 */
export function useApprovalList(kind, defaultStatus = 'pending', makeBlank = blankFilters) {
  const [saved] = useState(() => readSaved(kind))
  const [filters, setFilters] = useState(() => saved?.filters || makeBlank(defaultStatus))
  const [applied, setApplied] = useState(() => saved?.filters || makeBlank(defaultStatus))
  const [page, setPage] = useState(saved?.page || 1)
  const [pageSize, setPageSize] = useState(saved?.pageSize || DEFAULT_PAGE_SIZE)
  const [result, setResult] = useState({ rows: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let live = true
    const load = async () => {
      setLoading(true)
      try {
        const data = await fetchApprovalList(listKind(kind, applied), { ...requestParams(applied), page, pageSize })
        if (!live) return
        setResult(data)
        // Expense Filling steps through this page's jobs (previous / next)
        if (listKind(kind, applied) === kind) saveJobNav(kind, data.rows)
      } catch (error) {
        if (live) notify.error('Approval list not loaded', { description: errorMessage(error) })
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
    setFilters(makeBlank(defaultStatus))
    setApplied(makeBlank(defaultStatus))
    setPage(1)
  }, [defaultStatus, makeBlank])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  // kept data shown at once was fetched again in the background and changed: show the new rows
  useApiRefresh('/approvals/', reload)

  return {
    kind,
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

/** The charge names, loaded when the pointer / focus first reaches the Charge filter (or a charge is already set). */
function useChargeOptions(preload) {
  const [options, setOptions] = useState([])
  const [asked, setAsked] = useState(false)
  const load = useCallback(() => setAsked(true), [])
  useEffect(() => {
    if (!asked && !preload) return
    let live = true
    const read = async () => {
      try {
        const loaded = await fetchChargeOptions()
        if (live) setOptions(loaded)
      } catch (error) {
        if (live) notify.error('Charges not loaded', { description: errorMessage(error) })
      }
    }
    read()
    return () => {
      live = false
    }
  }, [asked, preload])
  // the GET starts on hover / focus (prefetchProps); the list then reads it from the same call
  const props = Object.fromEntries(
    Object.entries(prefetchProps(CHARGE_OPTIONS_URL)).map(([event, start]) => [
      event,
      () => {
        start()
        load()
      },
    ]),
  )
  return { options, props }
}

/**
 * statuses: [{ value, label }]; withExpenseBy adds the "Expense by" user filter (expenses tab); sources: [{ value,
 * label }] adds the Source select (bills tab), which applies at once; dateBys: [{ value, label }] adds "Date by" and
 * withCharge the Charge filter (accounts tab).
 */
export function ApprovalFilters({ list, statuses, withExpenseBy, sources, dateBys, withCharge }) {
  const users = useOptions('users')
  const { filters, setFilters, search, clear, loading } = list
  const charges = useChargeOptions(Boolean(withCharge && filters.charge))
  const dateLabel = dateBys?.find((option) => option.value === (filters.dateBy || 'be'))?.label
  const set = (name) => (value) => setFilters((current) => ({ ...current, [name]: value ?? '' }))

  const isConsole = filters.source === 'console'
  const changeSource = (source) => {
    const next = { ...filters, source: source || 'jobs' }
    setFilters(next)
    search(next)
  }

  const submit = (event) => {
    event.preventDefault()
    search(filters)
  }

  return (
    <FilterForm
      summary={datesText(filters.from, filters.to)}
      onSubmit={submit}
      className="tw:flex tw:flex-wrap tw:items-end tw:gap-x-2 tw:gap-y-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5"
    >
      {sources && (
        <FormField label="Source" className="tw:w-28">
          <SelectBox options={sources} value={filters.source || 'jobs'} onValueChange={changeSource} />
        </FormField>
      )}
      <FormField label="Status" className="tw:w-32">
        <SelectBox options={statuses} value={filters.status} onValueChange={set('status')} />
      </FormField>
      <FormField label="Search" className="phone-search tw:w-56 tw:max-w-full">
        <Input
          leftIcon={Search}
          placeholder={isConsole ? 'Shipment, docket, client, MAWB...' : 'BE / SB, job, docket, party...'}
          value={filters.search}
          maxLength={100}
          onChange={(event) => set('search')(event.target.value)}
        />
      </FormField>
      <FormField label="Record type" className="tw:w-28">
        <SelectBox
          options={RECORD_TYPE_OPTIONS}
          value={filters.recordType}
          onValueChange={set('recordType')}
          placeholder="All"
          clearable
          clearLabel="All"
        />
      </FormField>
      {withExpenseBy && (
        <FormField label="Expense by" className="tw:w-44">
          <SearchSelect
            options={users}
            value={filters.expenseById}
            onValueChange={set('expenseById')}
            placeholder="All users"
          />
        </FormField>
      )}
      {withCharge && (
        <FormField label="Charge" className="tw:w-44">
          <div {...charges.props}>
            <SearchSelect
              options={charges.options}
              value={filters.charge}
              onValueChange={set('charge')}
              placeholder="All charges"
            />
          </div>
        </FormField>
      )}
      {dateBys && (
        <FormField label="Date by" className="tw:w-32">
          <SelectBox options={dateBys} value={filters.dateBy || 'be'} onValueChange={set('dateBy')} />
        </FormField>
      )}
      <FormField
        label={dateBys ? `${dateLabel} from` : isConsole ? 'Shipment date from' : 'BE / SB date from'}
        className="tw:w-28"
      >
        <DateInput value={filters.from} onValueChange={set('from')} maxDate={filters.to || undefined} />
      </FormField>
      <FormField label="To" className="tw:w-28">
        <DateInput value={filters.to} onValueChange={set('to')} minDate={filters.from || undefined} />
      </FormField>
      <div className="tw:flex tw:items-center tw:gap-1.5">
        <Button type="submit" variant="default" disabled={loading}>
          {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
        </Button>
        <Button type="button" variant="outline" onClick={clear}>
          <Eraser /> Clear
        </Button>
      </div>
    </FilterForm>
  )
}

const SKELETON_ROWS = 8

/**
 * The table card: count, reload, the rows (one per job) and the pager when there are more than 10. toolbar: buttons
 * next to the count; selection: DataTable's tick column.
 */
export function ApprovalTable({ list, columns, noun, emptyText, toolbar, selection, phone }) {
  const { result, loading, page, pageSize, setPage, setPageSize, reload } = list
  const [exporting, setExporting] = useState(false)

  // every row of the applied filters, not only this page
  const downloadExcel = async () => {
    const kind = listKind(list.kind, list.applied)
    const fileKind = kind === 'console-bills' ? 'break-bulk-bills' : kind
    setExporting(true)
    try {
      saveBlob(await fetchApprovalExcel(kind, requestParams(list.applied)), `work-queue-${fileKind}-${today()}.xlsx`)
    } catch (error) {
      notify.error('Excel not downloaded', { description: await blobErrorMessage(error) })
    } finally {
      setExporting(false)
    }
  }
  const [quickFilter, setQuickFilter] = useState('')

  // quick filter over the rows already shown (any column's text); S.No keeps the row's place on the page
  const shownRows = useMemo(() => {
    const rows = result.rows.map((row, index) => ({ ...row, sn: (page - 1) * pageSize + index + 1 }))
    const needle = quickFilter.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((row) =>
      Object.values(row).some(
        (value) => value != null && typeof value !== 'object' && String(value).toLowerCase().includes(needle),
      ),
    )
  }, [result.rows, page, pageSize, quickFilter])

  return (
    <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5 tw:max-md:flex-wrap">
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
        {toolbar}
        <Hint
          text={
            result.total
              ? `All ${result.total.toLocaleString('en-IN')} ${noun} of these filters`
              : 'Nothing to export: no rows for these filters'
          }
        >
          <span className="tw:ml-auto tw:inline-flex">
            <Button variant="success" onClick={downloadExcel} disabled={exporting || !result.total}>
              {exporting ? <LoaderCircle className="tw:animate-spin" /> : <FileSpreadsheet />} Excel
            </Button>
          </span>
        </Hint>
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
            columns={[
              // S.No first, counted across pages
              { key: 'sn', header: 'S.No', align: 'right', cell: (row) => row.sn },
              ...columns,
            ]}
            rows={shownRows}
            rowKey="key"
            selection={selection}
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

/** Opens the job's Expense Filling page, where every approval of the job is done. back: the tab to come back to. */
export function OpenJobButton({ row, back }) {
  if (!row.shipmentId || !row.recordType) return <span className="tw:text-muted-foreground">—</span>
  return (
    <Button variant="outline" size="sm" asChild>
      <Link
        to={`/expense-filling?type=${row.recordType}&id=${row.shipmentId}&back=${back}`}
        // load the job while the pointer is on the button, so the page opens with its data
        onMouseEnter={() => prefetchApi(`/expense/${row.recordType}/${row.shipmentId}`)}
        onFocus={() => prefetchApi(`/expense/${row.recordType}/${row.shipmentId}`)}
      >
        <FolderOpen /> Open
      </Link>
    </Button>
  )
}

export const JOB_COLUMNS = [
  {
    key: 'beNo',
    header: 'BE / SB No',
    className: 'tw:font-semibold',
  },
  { key: 'beDate', header: 'BE / SB date' },
  {
    key: 'recordType',
    header: 'Type',
    cell: (row) =>
      row.recordType && <Badge variant="neutral">{row.recordType === 'import' ? 'Import' : 'Export'}</Badge>,
  },
  {
    key: 'party',
    header: 'Party',
    cell: (row) => (
      <span className="tw:flex tw:max-w-[240px] tw:flex-col tw:leading-tight" title={row.party || ''}>
        <span className="tw:truncate">{row.party || '—'}</span>
        {row.agent && <span className="tw:truncate tw:text-[11px] tw:text-muted-foreground">{row.agent}</span>}
      </span>
    ),
  },
  {
    key: 'jobId',
    header: 'Job / docket',
    cell: (row) => (
      <span className="tw:flex tw:flex-col tw:leading-tight">
        <span>{row.jobId || '—'}</span>
        <span className="tw:text-[11px] tw:text-muted-foreground">{row.docketNo || ''}</span>
      </span>
    ),
  },
]

/** "by + on" in one cell */
export function ByOnCell({ by, on }) {
  if (!by && !on) return <span className="tw:text-muted-foreground">—</span>
  return (
    <span className="tw:flex tw:flex-col tw:leading-tight">
      <span>{by || '—'}</span>
      <span className="tw:text-[11px] tw:text-muted-foreground">{dmy(on)}</span>
    </span>
  )
}
