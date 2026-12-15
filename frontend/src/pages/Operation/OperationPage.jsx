import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Download,
  FilePlus2,
  FileSpreadsheet,
  ListFilter,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import {
  Badge,
  Button,
  DataTable,
  DateInput,
  Hint,
  IconButton,
  Input,
  Pagination,
  Skeleton,
  SelectBox,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { daysAgo, today } from '@/utils/dates'
import { blobErrorMessage, exportCsv, saveBlob } from '@/utils/fileDownload'
import { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { useApiRefresh } from '@/hooks/useApiRefresh'
import { fetchExpenseFile } from '@/pages/Expense/expenseApi'
import { saveJobNav } from '@/pages/Expense/jobNav'
import { fetchDashboardCounts } from '@/pages/Dashboard/dashboardApi'
import { useAuthStore } from '@/store'
import { PAGES } from '@/routes/pages'
import { defaultExpenseCloseForm, fetchDocument, fetchShipments, prefetchExpenseClosePreview } from './operationApi'
import ConsoleList from './ConsoleList'
import ExpenseCloseDialog from './ExpenseCloseDialog'
import RowDialogs from './RowDialogs'
import { BoeLinksCell, DocketCell, DocsCell, ExpenseCell, InfoCell, UploadCell } from './rowCells'
import {
  BOE_TYPE_OPTIONS,
  OPERATION_TYPES,
  PARAM_FIELD_OPTIONS,
  QUICK_FILTER_FIELDS,
  SHIPMENT_TYPE_OPTIONS,
} from './operationConfig'

const DEFAULT_PAGE_SIZE = 50
const MIN_SEARCH_LENGTH = 3

/** The filters a link (?view=today | yesterday | gatepass | console) opens with. */
function filtersFromView(view) {
  const base = {
    mode: 'today',
    from: daysAgo(7),
    to: today(),
    shipmentType: 'both',
    boeType: '',
    search: '',
    paramField: 'job',
  }
  if (view === 'yesterday') return { ...base, mode: 'date', from: daysAgo(1), to: daysAgo(1) }
  if (view === 'gatepass') return { ...base, mode: 'gatepass', from: today(), to: today() }
  if (view === 'console') return { ...base, mode: 'console' }
  return base
}

/** Only what the chosen mode uses goes to the server. */
function requestParams(filters, hasBoeType) {
  if (filters.mode === 'today' || filters.mode === 'pending') return { mode: filters.mode }
  if (filters.mode === 'param')
    return {
      mode: 'param',
      search: filters.search.trim(),
      paramField: filters.paramField,
    }
  return {
    mode: filters.mode,
    from: filters.from,
    to: filters.to,
    shipmentType: filters.shipmentType,
    ...(hasBoeType && filters.boeType && { boeType: filters.boeType }),
    ...(filters.search.trim() && { search: filters.search.trim() }),
  }
}

// the last search of each list, so coming back (e.g. from Expense Filling) shows the same rows
const savedListKey = (type) => `docuflow-list-${type}`

function readSavedList(type, view) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(savedListKey(type)))
    return saved && (!view || saved.view === view) ? saved : null
  } catch {
    return null
  }
}

const SKELETON_ROWS = 12

/** Grey rows in the table's shape while the first list loads. */
function TableSkeleton() {
  return (
    <div className="tw:flex tw:flex-col" aria-label="Loading shipments">
      <Skeleton className="tw:h-7 tw:rounded-none" />
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className="tw:flex tw:items-center tw:gap-3 tw:border-b tw:border-border tw:px-2 tw:py-2">
          <Skeleton className="tw:h-3.5 tw:w-12" />
          <Skeleton className="tw:h-3.5 tw:w-14" />
          <Skeleton className="tw:h-3.5 tw:w-16" />
          <Skeleton className="tw:h-3.5 tw:w-20" />
          <Skeleton className="tw:h-3.5 tw:flex-1" />
          <Skeleton className="tw:h-3.5 tw:w-24" />
          <Skeleton className="tw:h-3.5 tw:w-16" />
        </div>
      ))}
    </div>
  )
}

// green = shipment closed, yellow = handed over (planning status "Out"), like the old grid
const rowTone = (row) =>
  row.isClosed
    ? 'tw:bg-emerald-50 tw:dark:bg-emerald-500/10'
    : row.planningStatus === 'Out'
      ? 'tw:bg-amber-50 tw:dark:bg-amber-500/10'
      : undefined

// the BOE file a ticked row downloads: final, else first copy, else gatepass (old "Download BOEs")
const BEST_DOCUMENT = ['final-copy', 'first-copy', 'gatepass']
const ADMIN_ROLES = ['ADMIN', 'DIRECTOR']

/** The header counters of the old page (from the dashboard numbers, cached on the server). */
function Counters({ items }) {
  const [counts, setCounts] = useState(null)
  useEffect(() => {
    const load = async () => {
      try {
        const result = await fetchDashboardCounts()
        setCounts(Object.fromEntries(result.counts.map((count) => [count.key, count])))
      } catch {
        setCounts({})
      }
    }
    load()
  }, [])
  return items.map(({ key, label, to }) => (
    <Hint key={key} text={counts?.[key]?.label || label}>
      <Link
        to={to}
        className="tw:inline-flex tw:h-7 tw:items-center tw:gap-1.5 tw:rounded-md tw:border tw:border-strip-border tw:bg-card tw:px-2 tw:text-[12px] tw:font-medium tw:text-foreground tw:transition-colors tw:hover:border-primary/50"
      >
        {label}
        {counts ? (
          <span className="tw:rounded tw:bg-primary tw:px-1.5 tw:font-mono tw:text-[11px] tw:font-bold tw:text-white">
            {(counts[key]?.value ?? 0).toLocaleString('en-IN')}
          </span>
        ) : (
          <Skeleton className="tw:h-4 tw:w-7" />
        )}
      </Link>
    </Hint>
  ))
}

/** Import / Export list; a new type or dashboard link (?view=) starts it fresh with that view's filters. */
export default function OperationPage({ type }) {
  const [searchParams] = useSearchParams()
  const pages = useAuthStore((state) => state.pages)
  const hasJobs = pages.includes(type === 'import' ? PAGES.importOperation : PAGES.exportOperation)
  // a user with only the Console tab opens straight on it
  const view = hasJobs ? searchParams.get('view') : 'console'
  return <OperationList key={`${type}-${view}`} type={type} view={view} hasJobs={hasJobs} />
}

function OperationList({ type, view, hasJobs }) {
  const hasConsole = useAuthStore((state) => state.pages.includes(PAGES.importConsole))
  const baseConfig = OPERATION_TYPES[type]
  const config = useMemo(
    () => ({
      ...baseConfig,
      modes: baseConfig.modes.filter((mode) => (mode.value === 'console' ? hasConsole : hasJobs)),
    }),
    [baseConfig, hasConsole, hasJobs],
  )
  // ?view=console (back from a console's Filling) always opens the Console tab; a saved tab the user lost is dropped
  const [saved] = useState(() => {
    const kept = view === 'console' ? null : readSavedList(type, view)
    return kept && config.modes.some((mode) => mode.value === kept.filters?.mode) ? kept : null
  })
  const [filters, setFilters] = useState(() => saved?.filters || filtersFromView(view))
  const [loadedFilters, setLoadedFilters] = useState(null)
  const [result, setResult] = useState({
    shipments: [],
    total: 0,
    truncated: false,
  })
  const [loading, setLoading] = useState(false)
  const [quickFilter, setQuickFilter] = useState(saved?.quickFilter || '')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(saved?.pageSize || DEFAULT_PAGE_SIZE)
  const [ticked, setTicked] = useState([])
  const [action, setAction] = useState(null)
  const [downloading, setDownloading] = useState(false)
  const canDelete = useAuthStore((state) => (state.user?.roles || []).some((role) => ADMIN_ROLES.includes(role)))
  const canBulkClose = useAuthStore((state) => state.pages.includes(PAGES.expenseBulkClose))
  const [bulkCloseOpen, setBulkCloseOpen] = useState(false)
  const closeDialog = useCallback(() => setAction(null), [])

  const setFilter = (name) => (value) => setFilters((current) => ({ ...current, [name]: value }))

  const load = useCallback(
    async (activeFilters, startPage = 1) => {
      // the Console tab loads its own list
      if (activeFilters.mode === 'console') return
      if (activeFilters.mode === 'param' && activeFilters.search.trim().length < MIN_SEARCH_LENGTH) {
        notify.warning('Search text too short', {
          description: `Type at least ${MIN_SEARCH_LENGTH} characters to search`,
        })
        return
      }
      setLoading(true)
      try {
        const fresh = await fetchShipments(config.recordType, requestParams(activeFilters, config.hasBoeType))
        setResult(fresh)
        setLoadedFilters(activeFilters)
        setPage(startPage)
        setTicked([])
        if (activeFilters.mode === 'param' && !fresh.total) {
          notify.info('Nothing found', { description: `No shipment matches "${activeFilters.search.trim()}"` })
        }
        if (fresh.truncated) {
          notify.warning('Showing the first 5,000 rows', {
            description: `${fresh.total.toLocaleString('en-IN')} rows match. Narrow the dates to see all.`,
          })
        }
      } catch (error) {
        notify.error('Shipments not loaded', { description: errorMessage(error) })
      } finally {
        setLoading(false)
      }
    },
    [config],
  )

  // loads once when the page opens (with the saved search, if any); a new ?view= remounts the page
  useEffect(() => {
    load(saved?.filters || filtersFromView(view), saved?.page || 1)
  }, [saved, view, load])

  useEffect(() => {
    if (!loadedFilters) return
    sessionStorage.setItem(
      savedListKey(type),
      JSON.stringify({ view, filters: loadedFilters, quickFilter, page, pageSize }),
    )
  }, [type, view, loadedFilters, quickFilter, page, pageSize])

  const changeMode = (mode) => {
    const next = { ...filters, mode }
    setFilters(next)
    if (mode === 'today' || mode === 'pending') load(next)
  }

  const submit = (event) => {
    event.preventDefault()
    load(filters)
  }

  const shownRows = useMemo(() => {
    const needle = quickFilter.trim().toLowerCase()
    if (!needle) return result.shipments
    return result.shipments.filter((row) =>
      QUICK_FILTER_FIELDS.some((field) => row[field]?.toLowerCase().includes(needle)),
    )
  }, [result.shipments, quickFilter])

  const pageRows = useMemo(() => shownRows.slice((page - 1) * pageSize, page * pageSize), [shownRows, page, pageSize])

  const reload = useCallback(() => load(filters), [load, filters])
  const recordType = config.recordType

  // Expense Filling ("Filling" link) steps through the jobs of this page (previous / next)
  useEffect(() => {
    if (loadedFilters)
      saveJobNav(
        recordType,
        pageRows.map((row) => ({ recordType, shipmentId: row.id, beNo: row.beNo })),
      )
  }, [recordType, pageRows, loadedFilters])

  // kept rows were fetched again in the background and changed: swap them in without a spinner
  const refreshQuietly = useCallback(async () => {
    if (!loadedFilters) return
    try {
      setResult(await fetchShipments(recordType, requestParams(loadedFilters, config.hasBoeType)))
    } catch {
      // the next search shows the error
    }
  }, [recordType, loadedFilters, config.hasBoeType])
  useApiRefresh(`/operations/${recordType}`, refreshQuietly)

  // a console prefilled from an import job; the job's file adds the chargeable WT and containers
  const makeConsole = useCallback(async (row) => {
    let shipment = {}
    try {
      shipment = (await fetchExpenseFile('import', row.id)).shipment
    } catch {
      // the row alone is enough to start from
    }
    setAction({
      kind: 'consoleFromJob',
      row: {
        ...row,
        clientId: shipment.clientId ?? row.clientId,
        clientName: shipment.clientName || row.clientName,
        docketNo: shipment.docketNo || row.docketNo,
        chargableWT: shipment.chargableWT,
        containerType: shipment.containerType,
        containerSize: shipment.containerSize,
        nosOfContainer: shipment.nosOfContainer,
        containerNo: shipment.containerNo || row.containerNo,
      },
    })
  }, [])
  const canMakeConsole = recordType === 'import' && hasConsole

  const columns = useMemo(
    () => [
      { key: 'sn', header: 'SN.', align: 'right', cell: (row, index) => (page - 1) * pageSize + index + 1 },
      {
        key: 'info',
        header: 'Info',
        cell: (row) => (
          <InfoCell
            row={row}
            recordType={recordType}
            canDelete={canDelete}
            canMakeConsole={canMakeConsole}
            onAction={(kind) => (kind === 'makeConsole' ? makeConsole(row) : setAction({ kind, row }))}
          />
        ),
      },
      { key: 'docs', header: 'Docs', align: 'center', cell: (row) => <DocsCell row={row} recordType={recordType} /> },
      {
        key: 'upload',
        header: 'Upload',
        cell: (row) => <UploadCell row={row} recordType={recordType} onChanged={reload} />,
      },
      {
        key: 'docket',
        header: 'Docket',
        align: 'center',
        cell: (row) => <DocketCell row={row} recordType={recordType} onChanged={reload} />,
      },
      {
        key: 'boe',
        header: config.docLabel,
        cell: (row) => <BoeLinksCell row={row} recordType={recordType} />,
      },
      { key: 'expense', header: 'Expense', cell: (row) => <ExpenseCell row={row} recordType={recordType} /> },
      ...config.columns,
    ],
    [config, recordType, canDelete, canMakeConsole, makeConsole, reload, page, pageSize],
  )

  const selection = {
    keys: ticked,
    onToggle: (key) =>
      setTicked((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key])),
    onToggleAll: () =>
      setTicked((current) => (current.length === pageRows.length ? [] : pageRows.map((row) => row.id))),
  }

  const downloadTicked = async () => {
    const rows = result.shipments.filter((row) => ticked.includes(row.id))
    setDownloading(true)
    let saved = 0
    for (const row of rows) {
      const kind = BEST_DOCUMENT.find((item) => row.documents.includes(item))
      if (!kind) continue
      try {
        saveBlob(await fetchDocument(recordType, row.id, kind), `${row.beNo || row.id}_${kind}.pdf`)
        saved += 1
      } catch (error) {
        notify.error(`${config.numberLabel} ${row.beNo} not downloaded`, { description: await blobErrorMessage(error) })
      }
    }
    setDownloading(false)
    if (saved) notify.success(`${saved} file(s) downloaded`, { description: `${rows.length - saved} skipped` })
    else
      notify.warning('Nothing downloaded', {
        description: 'The ticked rows have no BOE / gatepass file',
      })
  }

  const downloadExcel = () =>
    exportCsv(
      `${config.fileName}-${today()}.csv`,
      config.columns.map((column) => ({
        header: column.header,
        value: (row) => row[column.key],
      })),
      shownRows,
    )

  const usesDates = ['date', 'gatepass', 'released'].includes(filters.mode)
  const modeLabel = config.modes.find((mode) => mode.value === filters.mode)?.listTitle

  const modeTabs = (
    <Tabs value={filters.mode} onValueChange={changeMode}>
      <TabsList>
        {config.modes.map(({ value, label, icon: Icon, hint }) => (
          // the tooltip sits inside the trigger: on the trigger itself its data-state would hide the active tab
          <TabsTrigger key={value} value={value} aria-label={label}>
            <Hint text={hint} side="bottom">
              <span className="tw:inline-flex tw:items-center tw:gap-1.5">
                <Icon />
                <span className="tw:hidden tw:sm:inline">{label}</span>
              </span>
            </Hint>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
  const strip = (
    <SectionStrip icon={config.icon} title={config.title} info={`${config.subtitle} · ${modeLabel}`}>
      {hasJobs && <Counters items={config.counters} />}
    </SectionStrip>
  )

  if (filters.mode === 'console') {
    return (
      <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
        {strip}
        <ConsoleList modeTabs={modeTabs} />
      </div>
    )
  }

  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      {strip}
      <form onSubmit={submit} className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
        {modeTabs}

        {usesDates && (
          <>
            <Hint text="From date">
              <div className="tw:w-28">
                <DateInput value={filters.from} onValueChange={setFilter('from')} maxDate={filters.to} required />
              </div>
            </Hint>
            <Hint text="To date">
              <div className="tw:w-28">
                <DateInput value={filters.to} onValueChange={setFilter('to')} minDate={filters.from} required />
              </div>
            </Hint>
            <Hint text="Shipment type">
              <div>
                <SelectBox
                  className="tw:w-24"
                  options={SHIPMENT_TYPE_OPTIONS}
                  value={filters.shipmentType}
                  onValueChange={setFilter('shipmentType')}
                />
              </div>
            </Hint>
            {config.hasBoeType && (
              <Hint text="BOE type">
                <div>
                  <SelectBox
                    className="tw:w-36"
                    options={BOE_TYPE_OPTIONS}
                    value={filters.boeType}
                    onValueChange={(value) => setFilter('boeType')(value || '')}
                    placeholder="All BOE types"
                    clearable
                    clearLabel="All BOE types"
                  />
                </div>
              </Hint>
            )}
          </>
        )}

        {filters.mode === 'param' && (
          <Hint text="Search in">
            <div>
              <SelectBox
                className="tw:w-40"
                options={PARAM_FIELD_OPTIONS}
                value={filters.paramField}
                onValueChange={setFilter('paramField')}
              />
            </div>
          </Hint>
        )}

        {!['today', 'pending'].includes(filters.mode) && (
          <>
            <div className="tw:w-52 tw:max-w-full">
              <Input
                leftIcon={Search}
                placeholder={
                  filters.mode === 'param' ? 'Type at least 3 characters' : 'Party, job, number... (optional)'
                }
                value={filters.search}
                onChange={(event) => setFilter('search')(event.target.value)}
              />
            </div>
            <Button type="submit" variant="default" disabled={loading}>
              {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />}
              Search
            </Button>
          </>
        )}

        <div className="tw:ml-auto tw:flex tw:items-center tw:gap-1">
          <IconButton
            icon={RefreshCw}
            label="Reload"
            variant="outline"
            iconClassName={loading ? 'tw:animate-spin' : ''}
            disabled={loading}
            onClick={() => {
              clearApiCache()
              load(filters)
            }}
          />
          <Hint
            text={
              ticked.length
                ? `Download the BOE file of ${ticked.length} ticked row(s)`
                : 'Tick rows to download their BOE files'
            }
          >
            <span className="tw:inline-flex">
              <Button type="button" variant="outline" onClick={downloadTicked} disabled={!ticked.length || downloading}>
                {downloading ? <LoaderCircle className="tw:animate-spin" /> : <Download />} {config.docLabel}s
                {ticked.length > 0 && <Badge variant="info">{ticked.length}</Badge>}
              </Button>
            </span>
          </Hint>
          <Hint text={`Add a ${config.docLabel} by hand or many from Excel`}>
            <Button variant="outline" asChild>
              <Link to={`/manual-entry?type=${recordType}`}>
                <FilePlus2 /> Manual form
              </Link>
            </Button>
          </Hint>
          {canBulkClose && (
            <IconButton
              icon={LockKeyhole}
              label="Open / close expenses"
              variant="outline"
              onClick={() => setBulkCloseOpen(true)}
              onMouseEnter={() => prefetchExpenseClosePreview(recordType, defaultExpenseCloseForm())}
              onFocus={() => prefetchExpenseClosePreview(recordType, defaultExpenseCloseForm())}
            />
          )}
          <IconButton
            icon={RotateCcw}
            label="Reset filters"
            variant="outline"
            onClick={() => {
              const fresh = filtersFromView(null)
              setFilters(fresh)
              setQuickFilter('')
              load(fresh)
            }}
          />
          <Button type="button" variant="success" onClick={downloadExcel} disabled={!shownRows.length}>
            <FileSpreadsheet /> Excel
          </Button>
        </div>
      </form>

      <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
          <div className="tw:w-56 tw:max-w-full">
            <Input
              leftIcon={ListFilter}
              placeholder="Filter these rows"
              value={quickFilter}
              onChange={(event) => {
                setQuickFilter(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <Badge variant="info">
            {shownRows.length.toLocaleString('en-IN')} {shownRows.length === 1 ? 'shipment' : 'shipments'}
          </Badge>
          {result.truncated && (
            <Hint text="Only the first 5000 rows are shown. Pick a shorter date range.">
              <Badge variant="warning">5000+</Badge>
            </Hint>
          )}
        </div>

        <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
          {loading && !pageRows.length ? (
            <TableSkeleton />
          ) : (
            <DataTable
              columns={columns}
              rows={pageRows}
              selection={selection}
              rowClassName={rowTone}
              emptyText="No shipments for these filters"
              className="tw:whitespace-nowrap"
              containerClassName="tw:h-full"
            />
          )}
        </div>

        <div className="tw:border-t tw:border-border tw:px-2 tw:py-1.5">
          <Pagination
            page={page}
            pageSize={pageSize}
            total={shownRows.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(1)
            }}
            disabled={loading}
          />
        </div>
      </div>
      <RowDialogs
        action={action}
        recordType={recordType}
        numberLabel={config.numberLabel}
        onClose={closeDialog}
        onSaved={reload}
      />
      {canBulkClose && (
        <ExpenseCloseDialog
          key={bulkCloseOpen ? 'open' : 'closed'}
          open={bulkCloseOpen}
          onClose={() => setBulkCloseOpen(false)}
          onDone={reload}
          recordType={recordType}
          docLabel={config.docLabel}
        />
      )}
    </div>
  )
}
