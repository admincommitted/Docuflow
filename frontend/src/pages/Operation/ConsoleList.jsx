import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eraser, FileSpreadsheet, LoaderCircle, Pencil, Plus, RefreshCw, Search, Upload } from 'lucide-react'
import FilterForm, { datesText } from '@/components/common/FilterForm'
import {
  Badge,
  Button,
  DataTable,
  DateInput,
  Hint,
  IconButton,
  Input,
  Pagination,
  Segmented,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { today } from '@/utils/dates'
import { blobErrorMessage, saveBlob } from '@/utils/fileDownload'
import { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { useApiRefresh } from '@/hooks/useApiRefresh'
import { saveJobNav } from '@/pages/Expense/jobNav'
import { fetchConsoleDocsZip, fetchConsoleReport, fetchConsoles, uploadConsoleDocs } from './operationApi'
import RowDialogs from './RowDialogs'
import { DocsCell, ExpenseCell, UploadButton } from './rowCells'

// The Console tab of Import Operation: old Console List (open), closedConsoleShipment (released) and the Console
// Report (Excel), paged on the server.

const STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'released', label: 'Released' },
]
const EMPTY_FILTERS = { status: 'open', from: '', to: '', search: '' }
const DEFAULT_PAGE_SIZE = 50
const PAGER_FROM = 10
const SAVED_KEY = 'docuflow-list-console'
const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

function readSaved() {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED_KEY)) || null
  } catch {
    return null
  }
}

const requestParams = (filters) => ({
  status: filters.status,
  ...(filters.from && { from: filters.from }),
  ...(filters.to && { to: filters.to }),
  ...(filters.search.trim() && { search: filters.search.trim() }),
})

function TableSkeleton() {
  return (
    <div className="tw:flex tw:flex-col" aria-label="Loading consoles">
      <Skeleton className="tw:h-7 tw:rounded-none" />
      {Array.from({ length: 10 }, (_, index) => (
        <div key={index} className="tw:flex tw:items-center tw:gap-3 tw:border-b tw:border-border tw:px-2 tw:py-2">
          <Skeleton className="tw:h-3.5 tw:w-10" />
          <Skeleton className="tw:h-3.5 tw:w-16" />
          <Skeleton className="tw:h-3.5 tw:w-20" />
          <Skeleton className="tw:h-3.5 tw:flex-1" />
          <Skeleton className="tw:h-3.5 tw:w-24" />
        </div>
      ))}
    </div>
  )
}

const pair = (first, second) => [first, second].filter(Boolean).join(' · ') || '—'

export default function ConsoleList({ modeTabs }) {
  const [saved] = useState(readSaved)
  const [filters, setFilters] = useState(() => saved?.filters || EMPTY_FILTERS)
  const [paging, setPaging] = useState(() => ({
    page: saved?.page || 1,
    pageSize: saved?.pageSize || DEFAULT_PAGE_SIZE,
  }))
  const [loaded, setLoaded] = useState(() => saved?.filters || EMPTY_FILTERS)
  const [result, setResult] = useState({ rows: [], total: 0 })
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [action, setAction] = useState(null)
  const closeDialog = useCallback(() => setAction(null), [])

  const load = useCallback(async (activeFilters, page, pageSize) => {
    if (activeFilters.from && activeFilters.to && activeFilters.from > activeFilters.to) {
      return notify.warning('Check the dates', { description: 'From date must be before To date' })
    }
    setLoading(true)
    try {
      const fresh = await fetchConsoles({ ...requestParams(activeFilters), page, pageSize })
      setResult(fresh)
      saveJobNav(
        'console',
        fresh.rows.map((row) => ({ recordType: 'console', shipmentId: row.id, beNo: row.beNo })),
      )
      setLoaded(activeFilters)
      setPaging({ page, pageSize })
      sessionStorage.setItem(SAVED_KEY, JSON.stringify({ filters: activeFilters, page, pageSize }))
    } catch (error) {
      notify.error('Consoles not loaded', { description: errorMessage(error) })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(saved?.filters || EMPTY_FILTERS, saved?.page || 1, saved?.pageSize || DEFAULT_PAGE_SIZE)
  }, [saved, load])

  const setFilter = (name) => (value) =>
    setFilters((current) => ({ ...current, [name]: value?.target ? value.target.value : value }))
  const reload = useCallback(() => load(loaded, paging.page, paging.pageSize), [load, loaded, paging])
  useApiRefresh('/consoles', reload)

  const submit = (event) => {
    event.preventDefault()
    load(filters, 1, paging.pageSize)
  }
  const clear = () => {
    setFilters(EMPTY_FILTERS)
    load(EMPTY_FILTERS, 1, paging.pageSize)
  }
  const changeStatus = (status) => {
    const next = { ...filters, status }
    setFilters(next)
    load(next, 1, paging.pageSize)
  }

  const downloadExcel = async () => {
    setExporting(true)
    try {
      saveBlob(await fetchConsoleReport(requestParams(loaded)), `console-report-${today()}.xlsx`)
    } catch (error) {
      notify.error('Report not downloaded', { description: await blobErrorMessage(error) })
    } finally {
      setExporting(false)
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'sn',
        header: 'S.No',
        align: 'right',
        cell: (row, index) => (paging.page - 1) * paging.pageSize + index + 1,
      },
      {
        key: 'action',
        header: 'Action',
        cell: (row) =>
          row.isClosed ? (
            <Hint text="Released: open it again from Filling to edit">
              <Badge variant="success">Released</Badge>
            </Hint>
          ) : (
            <IconButton
              icon={Pencil}
              label="Edit console"
              size="icon-sm"
              className="tw:size-6 tw:rounded-md tw:text-rose-600 tw:hover:bg-rose-500/10"
              onClick={() => setAction({ kind: 'consoleForm', row })}
            />
          ),
      },
      {
        key: 'expense',
        header: 'Expense',
        cell: (row) => (
          <span className="tw:flex tw:items-center tw:gap-1.5">
            <ExpenseCell row={row} recordType="console" />
            {row.lineCount > 0 && (
              <Hint text={`${row.lineCount} line(s)`}>
                <span className="tw:text-[11px] tw:text-muted-foreground tw:tabular-nums">{money(row.total)}</span>
              </Hint>
            )}
          </span>
        ),
      },
      {
        key: 'docs',
        header: 'Docs',
        cell: (row) => (
          <span className="tw:flex tw:items-center tw:gap-1">
            <DocsCell
              row={row}
              recordType="console"
              hasDocs={row.docCount > 0}
              fetchZip={() => fetchConsoleDocsZip(row.id)}
            />
            {row.docCount > 0 && <span className="tw:text-[11px] tw:text-muted-foreground">{row.docCount}</span>}
          </span>
        ),
      },
      {
        key: 'upload',
        header: 'Upload',
        cell: (row) => (
          <UploadButton
            label="Choose files to add to this console's documents"
            icon={Upload}
            multiple
            upload={(files) => uploadConsoleDocs(row.id, files)}
            onDone={reload}
            successTitle="Documents uploaded"
          />
        ),
      },
      { key: 'beNo', header: 'Shipment No' },
      { key: 'beDate', header: 'Shipment Date' },
      { key: 'docketNo', header: 'Docket No' },
      {
        key: 'partyName',
        header: 'Party Name',
        cell: (row) =>
          row.partyName === 'Select Party Name' ? (
            <span className="tw:text-muted-foreground">Not picked</span>
          ) : (
            row.partyName
          ),
      },
      { key: 'subPartyName', header: 'Sub Party' },
      { key: 'mawbNo', header: 'MAWB No' },
      { key: 'hawbNo', header: 'HAWB No' },
      { key: 'quantityHawb', header: 'Qty HAWB', align: 'right' },
      { key: 'flight', header: 'Flight No / Date', cell: (row) => pair(row.flightNo, row.flightDate) },
      { key: 'igm', header: 'IGM No / Date', cell: (row) => pair(row.igmNo, row.igmDate) },
      { key: 'route', header: 'Origin → Dest.', cell: (row) => `${row.origin || '—'} → ${row.destination || '—'}` },
      { key: 'chargableWT', header: 'Chg. WT', align: 'right' },
      {
        key: 'consoleType',
        header: 'Type',
        cell: (row) =>
          row.consoleType === 'Export' ? <Badge variant="outline">Export</Badge> : row.consoleType || 'Import',
      },
      { key: 'createdBy', header: 'Created By' },
      { key: 'created', header: 'Start Date' },
    ],
    [paging, reload],
  )

  return (
    <>
      <FilterForm
        summary={datesText(filters.from, filters.to)}
        onSubmit={submit}
        className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5"
      >
        {modeTabs}
        <div className="tw:w-44">
          <Segmented options={STATUS_OPTIONS} value={filters.status} onValueChange={changeStatus} aria-label="Status" />
        </div>
        <Hint text="Shipment date from">
          <div className="tw:w-28">
            <DateInput value={filters.from} onValueChange={setFilter('from')} maxDate={filters.to || undefined} />
          </div>
        </Hint>
        <Hint text="Shipment date to">
          <div className="tw:w-28">
            <DateInput value={filters.to} onValueChange={setFilter('to')} minDate={filters.from || undefined} />
          </div>
        </Hint>
        <div className="phone-search tw:w-60 tw:max-w-full">
          <Input
            leftIcon={Search}
            placeholder="MAWB, HAWB, party, docket, shipment no"
            value={filters.search}
            onChange={setFilter('search')}
          />
        </div>
        <Button type="submit" variant="default" disabled={loading}>
          {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
        </Button>
        <Button type="button" variant="outline" onClick={clear} disabled={loading}>
          <Eraser /> Clear
        </Button>

        <div className="phone-tools tw:ml-auto tw:flex tw:items-center tw:gap-1">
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
          <Button type="button" variant="default" onClick={() => setAction({ kind: 'consoleForm', row: null })}>
            <Plus /> New console
          </Button>
          <Hint text="Consoles of this filter with their charges and totals">
            <span className="tw:inline-flex">
              <Button type="button" variant="success" onClick={downloadExcel} disabled={!result.total || exporting}>
                {exporting ? <LoaderCircle className="tw:animate-spin" /> : <FileSpreadsheet />} Excel
              </Button>
            </span>
          </Hint>
        </div>
      </FilterForm>

      <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
        <div className="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
          <Badge variant="info">
            {result.total.toLocaleString('en-IN')} {result.total === 1 ? 'console' : 'consoles'}
          </Badge>
          <span className="tw:text-[11px] tw:text-muted-foreground">
            {loaded.status === 'released' ? 'Released consoles' : 'Open consoles'}
          </span>
        </div>
        <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
          {loading && !result.rows.length ? (
            <TableSkeleton />
          ) : (
            <DataTable
              phone={{
                title: 'partyName',
                badge: 'consoleType',
                main: ['beNo', 'beDate', 'mawbNo', 'docketNo', 'expense', 'docs'],
              }}
              columns={columns}
              rows={result.rows}
              rowClassName={(row) => (row.isClosed ? 'tw:bg-emerald-50 tw:dark:bg-emerald-500/10' : undefined)}
              emptyText="No consoles for these filters"
              className="tw:whitespace-nowrap"
              containerClassName="tw:h-full"
            />
          )}
        </div>
        {result.total > PAGER_FROM && (
          <div className="tw:border-t tw:border-border tw:px-2 tw:py-1.5">
            <Pagination
              page={paging.page}
              pageSize={paging.pageSize}
              total={result.total}
              onPageChange={(page) => load(loaded, page, paging.pageSize)}
              onPageSizeChange={(size) => load(loaded, 1, size)}
              pageSizes={[25, 50, 100, 200]}
              disabled={loading}
            />
          </div>
        )}
      </div>
      <RowDialogs
        action={action}
        recordType="console"
        numberLabel="Shipment No"
        onClose={closeDialog}
        onSaved={reload}
      />
    </>
  )
}
