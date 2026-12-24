import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlarmClock,
  Download,
  FileArchive,
  FileWarning,
  FilePlus2,
  FileSpreadsheet,
  ListFilter,
  LoaderCircle,
  LockKeyhole,
  Mail,
  RefreshCw,
  RotateCcw,
  Printer,
  Search,
  Tags,
  X,
} from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import FilterForm, { datesText } from '@/components/common/FilterForm'
import {
  Badge,
  Button,
  Checkbox,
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
import { blobErrorMessage, exportCsv, openBlobInNewTab, openPrintPage, saveBlob } from '@/utils/fileDownload'
import { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { useApiRefresh } from '@/hooks/useApiRefresh'
import { fetchExpenseFile } from '@/pages/Expense/expenseApi'
import { saveJobNav } from '@/pages/Expense/jobNav'
import { fetchDashboardCounts } from '@/pages/Dashboard/dashboardApi'
import { useAuthStore } from '@/store'
import { PAGES } from '@/routes/pages'
import { cn } from '@/lib/utils'
import {
  defaultExpenseCloseForm,
  fetchBulkChallan,
  fetchBulkDocsZip,
  fetchBulkLabels,
  fetchDocument,
  fetchListMoney,
  fetchShipments,
  mailDocsForWeek,
  prefetchExpenseClosePreview,
  prefetchJobSummary,
  prefetchMailDocuments,
  prefetchShipments,
} from './operationApi'
import JobDrawer from './JobDrawer'
import PartySummary from './PartySummary'
import { ColumnChooser, SavedViews } from './ListTools'
import { useColumnPrefs, useSavedViews } from './listPrefs'
import { DelayBadge, DocsCheckCell, MoneyCell, PartyCell, StageBadge } from './insightCells'
import ConsoleList from './ConsoleList'
import ExpenseCloseDialog from './ExpenseCloseDialog'
import MailDocsDialog from './MailDocsDialog'
import RowDialogs from './RowDialogs'
import { BoeLinksCell, DocketCell, DocsCell, ExpenseCell, InfoCell, UploadCell } from './rowCells'
import {
  BOE_TYPE_OPTIONS,
  OPERATION_TYPES,
  PARAM_FIELD_OPTIONS,
  QUICK_FILTER_FIELDS,
  SHIPMENT_TYPE_OPTIONS,
  stageOf,
} from './operationConfig'

// a shipment on a phone; every other column waits behind "More"
const PHONE_CARD = {
  title: 'partyName',
  badge: 'status',
  main: ['beNo', 'beDate', 'jobId', 'packages', 'boe', 'expense', 'currentLocation'],
}
const DEFAULT_PAGE_SIZE = 50
const EMPTY_RESULT = { shipments: [], total: 0, truncated: false }
const MIN_SEARCH_LENGTH = 3
const DATE_MODES = ['date', 'gatepass', 'released']

/** The filters a link (?view=today | yesterday | gatepass | pending | console) opens with. */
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
  if (view === 'console' || view === 'pending') return { ...base, mode: view }
  return base
}

/** A tab always opens with its own default dates and no other filter. */
const filtersOfTab = (mode) => ({ ...filtersFromView(mode === 'gatepass' ? 'gatepass' : null), mode })

/** A job opened from the global search / party summary (?job=<id>&q=<BE / SB no>): that number searched. */
const filtersForJob = (beNo) => ({ ...filtersFromView(null), mode: 'param', paramField: 'besb', search: beNo })

// Chips over the list: only the rows that break a delay rule / miss a required document
const CHIPS = {
  delayed: { label: 'Delayed', icon: AlarmClock, test: (row) => row.delay, hint: 'Jobs waiting longer than usual' },
  docsMissing: {
    label: 'Docs missing',
    icon: FileWarning,
    test: (row) => row.missingDocs?.length,
    hint: 'Jobs without all required documents',
  },
}

const MONEY_ROLES = ['ADMIN', 'DIRECTOR']
const MONEY_PAGES = [PAGES.billing, PAGES.accountPay, PAGES.approvalBill]
// the server checks the same rule and never sends the figures to anyone else
const canSeeMoneyOf = (state) =>
  (state.user?.roles || []).some((role) => MONEY_ROLES.includes(role)) ||
  state.pages.some((page) => MONEY_PAGES.includes(page))

// how many ticked jobs one call takes (the server's limits)
const BULK_LIMIT = { docsZip: 50, labels: 50, challan: 100 }

// a click on these inside a row does its own thing and does not open the tracker
const OWN_CLICK = 'button, a, input, label, [role="checkbox"], [role="menuitem"]'

/** Only what the chosen mode uses goes to the server. */
function requestParams(filters, hasBoeType) {
  if (filters.mode === 'param')
    return {
      mode: 'param',
      search: filters.search.trim(),
      paramField: filters.paramField,
    }
  return {
    mode: filters.mode,
    ...(DATE_MODES.includes(filters.mode) && { from: filters.from, to: filters.to }),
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
  const jobId = hasJobs ? Number(searchParams.get('job')) || null : null
  const jobNo = searchParams.get('q') || ''
  return (
    <OperationList
      key={`${type}-${view}-${jobId}-${jobNo}`}
      type={type}
      view={view}
      hasJobs={hasJobs}
      focusJob={jobId && { id: jobId, beNo: jobNo }}
    />
  )
}

function OperationList({ type, view, hasJobs, focusJob }) {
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
    if (focusJob?.beNo) return { filters: filtersForJob(focusJob.beNo), page: 1 }
    const kept = view === 'console' ? null : readSavedList(type, view)
    return kept && config.modes.some((mode) => mode.value === kept.filters?.mode) ? kept : null
  })
  const [filters, setFilters] = useState(() => saved?.filters || filtersFromView(view))
  const [loadedFilters, setLoadedFilters] = useState(null)
  const [result, setResult] = useState(EMPTY_RESULT)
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
  const [mailRequest, setMailRequest] = useState(null) // { beNo? } while the mailbox window is open
  const closeDialog = useCallback(() => setAction(null), [])
  const navigate = useNavigate()
  const userId = useAuthStore((state) => state.user?.id)
  const canSeeMoney = useAuthStore(canSeeMoneyOf)
  // the job tracker on the right: { recordType, id, row } or null
  const [drawer, setDrawer] = useState(() => focusJob && { recordType: type, id: focusJob.id, row: null })
  const [party, setParty] = useState(null)
  const [chip, setChip] = useState(saved?.chip || '')
  const [money, setMoney] = useState({})
  const [bulkBusy, setBulkBusy] = useState('')
  const savedViews = useSavedViews(userId, type)

  const setFilter = (name) => (value) => setFilters((current) => ({ ...current, [name]: value }))
  // only the newest search counts: a slow earlier one (today) is cancelled and can no longer end the loading
  const running = useRef(null)

  // the rows of another tab / search never stay on screen: the skeleton shows until the new ones are here
  const clearList = useCallback(() => {
    running.current?.abort()
    running.current = null
    setLoading(false)
    setResult(EMPTY_RESULT)
    setLoadedFilters(null)
    setTicked([])
    setMoney({})
    setPage(1)
  }, [])

  const load = useCallback(
    async (activeFilters, startPage = 1, { keepRows = false } = {}) => {
      // the Console tab loads its own list
      if (activeFilters.mode === 'console') return
      if (activeFilters.mode === 'param' && activeFilters.search.trim().length < MIN_SEARCH_LENGTH) {
        notify.warning('Search text too short', {
          description: `Type at least ${MIN_SEARCH_LENGTH} characters to search`,
        })
        return
      }
      if (keepRows) running.current?.abort()
      else clearList()
      const request = new AbortController()
      running.current = request
      setLoading(true)
      try {
        const fresh = await fetchShipments(
          config.recordType,
          requestParams(activeFilters, config.hasBoeType),
          request.signal,
        )
        if (running.current !== request) return
        setResult(fresh)
        setLoadedFilters(activeFilters)
        setPage(startPage)
        setTicked([])
        setMoney({})
        if (activeFilters.mode === 'param' && !fresh.total) {
          notify.info('Nothing found', { description: `No shipment matches "${activeFilters.search.trim()}"` })
        }
        if (fresh.truncated) {
          notify.warning('Showing the first 5,000 rows', {
            description: `${fresh.total.toLocaleString('en-IN')} rows match. Narrow the dates to see all.`,
          })
        }
      } catch (error) {
        if (running.current !== request) return // replaced by a newer search
        notify.error('Shipments not loaded', { description: errorMessage(error) })
      } finally {
        if (running.current === request) {
          running.current = null
          setLoading(false)
        }
      }
    },
    [config, clearList],
  )

  // loads once when the page opens (with the saved search, if any); a new ?view= remounts the page
  useEffect(() => {
    load(saved?.filters || filtersFromView(view), saved?.page || 1)
  }, [saved, view, load])

  useEffect(() => {
    if (!loadedFilters) return
    sessionStorage.setItem(
      savedListKey(type),
      JSON.stringify({ view, filters: loadedFilters, quickFilter, chip, page, pageSize }),
    )
  }, [type, view, loadedFilters, quickFilter, chip, page, pageSize])

  // a new tab starts clean (dates, type, search, row filter, chip) and loads at once; Search waits for its text
  const changeMode = (mode) => {
    const next = filtersOfTab(mode)
    setFilters(next)
    setQuickFilter('')
    setChip('')
    if (mode === 'param' || mode === 'console') clearList()
    else load(next)
  }
  const prefetchMode = (mode) => {
    if (mode === filters.mode || mode === 'param' || mode === 'console') return
    prefetchShipments(config.recordType, requestParams(filtersOfTab(mode), config.hasBoeType))
  }

  const submit = (event) => {
    event.preventDefault()
    load(filters)
  }

  const chipCounts = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(CHIPS).map(([key, { test }]) => [key, result.shipments.filter((row) => test(row)).length]),
      ),
    [result.shipments],
  )

  const shownRows = useMemo(() => {
    const needle = quickFilter.trim().toLowerCase()
    const test = CHIPS[chip]?.test
    if (!needle && !test) return result.shipments
    return result.shipments.filter(
      (row) =>
        (!test || test(row)) &&
        (!needle || QUICK_FILTER_FIELDS.some((field) => row[field]?.toLowerCase().includes(needle))),
    )
  }, [result.shipments, quickFilter, chip])

  const pageRows = useMemo(() => shownRows.slice((page - 1) * pageSize, page * pageSize), [shownRows, page, pageSize])

  // after an upload / edit: the same list again, its rows stay on screen meanwhile
  const reload = useCallback(
    () => load(loadedFilters || filters, 1, { keepRows: true }),
    [load, loadedFilters, filters],
  )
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
  const shownFilters = useRef(null)
  useEffect(() => {
    shownFilters.current = loadedFilters
  }, [loadedFilters])
  const refreshQuietly = useCallback(async () => {
    if (!loadedFilters) return
    try {
      const fresh = await fetchShipments(recordType, requestParams(loadedFilters, config.hasBoeType))
      // the user may have changed the tab meanwhile
      if (shownFilters.current === loadedFilters) setResult(fresh)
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

  const openParty = useCallback((name) => setParty(name), [])

  // the columns the user may hide / move ("Columns"); S.No, tick and Info stay first
  const movableColumns = useMemo(
    () => [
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
        cell: (row) => (
          <BoeLinksCell row={row} recordType={recordType} onMail={({ beNo }) => setMailRequest({ beNo })} />
        ),
      },
      {
        key: 'stage',
        header: 'Status',
        excel: (row) =>
          [...new Set([stageOf(row).label, row.status, row.isClosed && 'Expense closed', row.delay?.text])]
            .filter(Boolean)
            .join(' · '),
        cell: (row) => (
          <span className="tw:inline-flex tw:items-center tw:gap-1">
            <StageBadge row={row} />
            <DelayBadge delay={row.delay} />
          </span>
        ),
      },
      { key: 'expense', header: 'Expense', cell: (row) => <ExpenseCell row={row} recordType={recordType} /> },
      {
        key: 'checks',
        header: 'Doc check',
        excel: (row) => (row.missingDocs?.length ? `Missing: ${row.missingDocs.join(', ')}` : 'Complete'),
        cell: (row) => <DocsCheckCell row={row} />,
      },
      ...(canSeeMoney
        ? [
            {
              key: 'money',
              header: 'Expense / Bill',
              hiddenByDefault: true,
              excel: (row) => {
                const value = money[row.id]
                return value ? `${value.expense} / ${value.billed ?? ''} ${value.noBill ? '(no bill)' : ''}`.trim() : ''
              },
              cell: (row) => <MoneyCell money={money[row.id]} />,
            },
          ]
        : []),
      ...config.columns.map((column) => {
        if (column.key === 'partyName')
          return { ...column, cell: (row) => <PartyCell name={row.partyName} onOpen={openParty} /> }
        return column
      }),
    ],
    [config, recordType, reload, canSeeMoney, money, openParty],
  )
  // only the keys and headers matter to the chooser, not the cells (which change with the money figures)
  const columnSignature = movableColumns.map((column) => `${column.key}:${column.header}`).join('|')
  const columnMeta = useMemo(
    () =>
      columnSignature.split('|').map((item) => {
        const [key, label] = item.split(/:(.*)/)
        return { key, label, hiddenByDefault: key === 'money' }
      }),
    [columnSignature],
  )
  const columnPrefs = useColumnPrefs(userId, type, columnMeta)
  const visibleColumns = useMemo(() => {
    const byKey = new Map(movableColumns.map((column) => [column.key, column]))
    return columnPrefs.visibleKeys.map((key) => byKey.get(key)).filter(Boolean)
  }, [movableColumns, columnPrefs.visibleKeys])
  const showsMoney = canSeeMoney && columnPrefs.visibleKeys.includes('money')

  // expense / bill only for the rows on screen, only while that column shows (never slows the list itself)
  useEffect(() => {
    if (!showsMoney) return undefined
    const ids = pageRows.map((row) => row.id).filter((id) => !(id in money))
    if (!ids.length) return undefined
    let live = true
    const load = async () => {
      try {
        const figures = await fetchListMoney(recordType, ids)
        if (live)
          setMoney((current) => ({ ...current, ...Object.fromEntries(ids.map((id) => [id, figures[id] ?? null])) }))
      } catch (error) {
        if (live) {
          setMoney((current) => ({ ...current, ...Object.fromEntries(ids.map((id) => [id, null])) }))
          notify.error('Expense and bill figures not loaded', { description: errorMessage(error) })
        }
      }
    }
    load()
    return () => {
      live = false
    }
  }, [showsMoney, pageRows, money, recordType])

  const pageIds = pageRows.map((row) => row.id)
  const tickedOnPage = pageIds.filter((id) => ticked.includes(id)).length
  const toggleTick = (id) =>
    setTicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  const togglePage = () =>
    setTicked((current) =>
      tickedOnPage === pageIds.length
        ? current.filter((id) => !pageIds.includes(id))
        : [...new Set([...current, ...pageIds])],
    )

  const columns = [
    { key: 'sn', header: 'SN.', align: 'right', cell: (row, index) => (page - 1) * pageSize + index + 1 },
    {
      key: 'tick',
      header: (
        <Checkbox
          aria-label="Tick all rows of this page"
          checked={tickedOnPage === 0 ? false : tickedOnPage === pageIds.length ? true : 'indeterminate'}
          onCheckedChange={togglePage}
          disabled={!pageIds.length}
          className="tw:border-primary/50"
        />
      ),
      className: 'tw:w-[30px]',
      cell: (row) => (
        <Checkbox
          aria-label={`Tick ${config.numberLabel} ${row.beNo || row.id}`}
          checked={ticked.includes(row.id)}
          onCheckedChange={() => toggleTick(row.id)}
        />
      ),
    },
    {
      key: 'info',
      header: 'Action',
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
    ...visibleColumns,
  ]

  // ---- job tracker: a row click opens it, ↑ / ↓ step through the filtered rows (and pages) ----
  const openRow = (row, index, event) => {
    if (event?.target.closest?.(OWN_CLICK)) return
    setDrawer({ recordType, id: row.id, row })
  }
  const drawerIndex = drawer ? shownRows.findIndex((row) => row.id === drawer.id) : -1
  const canStep = useCallback(
    (delta) => drawerIndex >= 0 && drawerIndex + delta >= 0 && drawerIndex + delta < shownRows.length,
    [drawerIndex, shownRows.length],
  )
  const step = useCallback(
    (delta) => {
      if (!canStep(delta)) return
      const next = shownRows[drawerIndex + delta]
      prefetchJobSummary(recordType, next.id)
      setDrawer({ recordType, id: next.id, row: next })
      setPage(Math.floor((drawerIndex + delta) / pageSize) + 1)
    },
    [canStep, shownRows, drawerIndex, recordType, pageSize],
  )
  const closeDrawer = useCallback(() => setDrawer(null), [])
  // the job of ?job= (or one opened from the party summary) takes its row from the list once it is there
  const drawerTarget = drawer && {
    ...drawer,
    row: drawer.row || result.shipments.find((item) => item.id === drawer.id) || null,
  }
  const openJob = (job) => {
    setParty(null)
    if (job.recordType === recordType) {
      const row = result.shipments.find((item) => item.id === job.id) || null
      setDrawer({ recordType, id: job.id, row })
    } else navigate(`/${job.recordType}-operation?job=${job.id}&q=${encodeURIComponent(job.beNo || '')}`)
  }

  // ---- ticked rows ----
  const tickedRows = result.shipments.filter((row) => ticked.includes(row.id))
  const runBulk = async (kind, work) => {
    setBulkBusy(kind)
    try {
      await work()
    } finally {
      setBulkBusy('')
    }
  }
  const bulkDocsZip = () =>
    runBulk('docsZip', async () => {
      try {
        const { blob, fileName, jobs } = await fetchBulkDocsZip(recordType, ticked)
        saveBlob(blob, fileName)
        notify.success('Download started', { description: `${fileName} · ${jobs} job folder(s)` })
      } catch (error) {
        notify.error('Documents not downloaded', { description: await blobErrorMessage(error) })
      }
    })
  const bulkChallan = () =>
    runBulk('challan', async () => {
      try {
        await openPrintPage(() => fetchBulkChallan(recordType, ticked))
      } catch (error) {
        notify.error('Challans not opened', { description: await blobErrorMessage(error) })
      }
    })
  const bulkLabels = () =>
    runBulk('labels', async () => {
      try {
        const { blob, printed, skipped } = await fetchBulkLabels(recordType, ticked)
        await openBlobInNewTab(async () => blob, `Labels_${printed}_jobs.pdf`)
        if (skipped.length)
          notify.warning(`Labels for ${printed} job(s)`, {
            description: `Skipped (no valid MAWB): ${skipped.join(', ')}`,
          })
      } catch (error) {
        notify.error('Labels not made', { description: await blobErrorMessage(error) })
      }
    })
  const bulkHint = (limit, what) =>
    !ticked.length
      ? `Tick rows to ${what}`
      : ticked.length > limit
        ? `At most ${limit} jobs at a time: untick ${ticked.length - limit} row(s)`
        : bulkBusy
          ? 'Please wait for the current download'
          : ''

  const downloadTicked = async () => {
    setDownloading(true)
    let saved = 0
    for (const row of tickedRows) {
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
    if (saved) notify.success(`${saved} file(s) downloaded`, { description: `${tickedRows.length - saved} skipped` })
    else
      notify.warning('Nothing downloaded', {
        description: 'The ticked rows have no BOE / gatepass file',
      })
  }

  // Excel: the ticked rows (else every filtered row), with the columns shown on screen
  const downloadExcel = () =>
    exportCsv(
      `${config.fileName}-${today()}.csv`,
      visibleColumns
        .filter((column) => column.excel || config.columns.some((item) => item.key === column.key))
        .map((column) => ({
          header: column.header,
          value: column.excel || ((row) => row[column.key]),
        })),
      tickedRows.length ? tickedRows : shownRows,
    )

  const applyView = (saved) => {
    setFilters(saved.filters)
    setQuickFilter(saved.quickFilter || '')
    setChip(saved.chip || '')
    if (saved.columns) columnPrefs.setPrefs(saved.columns)
    load(saved.filters)
  }
  const saveView = (name) => savedViews.save({ name, filters, quickFilter, chip, columns: columnPrefs.prefs })

  const usesDates = DATE_MODES.includes(filters.mode)
  const modeLabel = config.modes.find((mode) => mode.value === filters.mode)?.listTitle

  const modeTabs = (
    <Tabs value={filters.mode} onValueChange={changeMode} className="phone-keep">
      <TabsList className="phone-modes">
        {config.modes.map(({ value, label, icon: Icon, hint }) => (
          // the tooltip sits inside the trigger: on the trigger itself its data-state would hide the active tab
          <TabsTrigger
            key={value}
            value={value}
            aria-label={label}
            onMouseEnter={() => prefetchMode(value)}
            onFocus={() => prefetchMode(value)}
          >
            <Hint text={hint} side="bottom">
              <span className="tw:inline-flex tw:items-center tw:gap-1.5">
                <Icon />
                <span className={cn('tw:sm:inline', value !== filters.mode && 'tw:hidden')}>{label}</span>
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
      <FilterForm
        summary={usesDates && datesText(filters.from, filters.to)}
        onSubmit={submit}
        className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5"
      >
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
          </>
        )}
        {filters.mode !== 'param' && (
          <>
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

        <div className="phone-search tw:w-52 tw:max-w-full">
          <Input
            leftIcon={Search}
            placeholder={filters.mode === 'param' ? 'Type at least 3 characters' : 'Party, job, number... (optional)'}
            value={filters.search}
            onChange={(event) => setFilter('search')(event.target.value)}
          />
        </div>
        <Button type="submit" variant="default" disabled={loading}>
          {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />}
          Search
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
          <IconButton
            icon={Mail}
            label="Mail documents"
            variant="outline"
            onClick={() => setMailRequest({})}
            onMouseEnter={() => prefetchMailDocuments(mailDocsForWeek())}
            onFocus={() => prefetchMailDocuments(mailDocsForWeek())}
          />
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
              setChip('')
              load(fresh)
            }}
          />
          <Hint
            text={
              ticked.length
                ? `The ${ticked.length} ticked row(s), with the columns on screen`
                : 'Every filtered row, with the columns on screen (tick rows for only those)'
            }
          >
            <span className="tw:inline-flex">
              <Button
                type="button"
                variant="success"
                onClick={downloadExcel}
                disabled={!shownRows.length}
                disabledHint="No rows to export: change the filters"
              >
                <FileSpreadsheet /> Excel{ticked.length > 0 && ` (${ticked.length})`}
              </Button>
            </span>
          </Hint>
        </div>
      </FilterForm>

      <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
          <div className="phone-fill tw:w-56 tw:max-w-full">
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
            {loading && !loadedFilters
              ? 'Loading…'
              : `${shownRows.length.toLocaleString('en-IN')} ${shownRows.length === 1 ? 'shipment' : 'shipments'}`}
          </Badge>
          {result.truncated && (
            <Hint text="Only the first 5000 rows are shown. Pick a shorter date range.">
              <Badge variant="warning">5000+</Badge>
            </Hint>
          )}
          {result.handedOver > 0 && (
            <Hint text="These gatepasses are already handed over: see the Released tab (by BE date).">
              <Badge variant="success">+{result.handedOver.toLocaleString('en-IN')} handed over</Badge>
            </Hint>
          )}
          {Object.entries(CHIPS).map(([key, { label, icon: Icon, hint }]) => (
            <Hint key={key} text={chip === key ? 'Show every row again' : hint}>
              <button
                type="button"
                aria-pressed={chip === key}
                onClick={() => {
                  setChip((current) => (current === key ? '' : key))
                  setPage(1)
                }}
                className={cn(
                  'tw:inline-flex tw:h-6 tw:cursor-pointer tw:items-center tw:gap-1 tw:rounded-full tw:border tw:px-2 tw:text-[11.5px] tw:font-medium tw:transition-colors',
                  key === 'delayed'
                    ? 'tw:border-red-500/40 tw:text-red-700 tw:dark:text-red-400'
                    : 'tw:border-amber-500/40 tw:text-amber-700 tw:dark:text-amber-300',
                  chip === key
                    ? key === 'delayed'
                      ? 'tw:bg-red-500/15'
                      : 'tw:bg-amber-500/15'
                    : 'tw:bg-transparent tw:hover:bg-muted',
                )}
              >
                <Icon className="tw:size-3" /> {label} ({chipCounts[key].toLocaleString('en-IN')})
                {chip === key && <X className="tw:size-3" />}
              </button>
            </Hint>
          ))}

          {ticked.length > 0 && (
            <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-1 tw:rounded-md tw:border tw:border-primary/30 tw:bg-primary/5 tw:px-1.5 tw:py-0.5">
              <span className="tw:text-[12px] tw:font-semibold">{ticked.length} ticked</span>
              <Button
                size="sm"
                onClick={bulkDocsZip}
                disabled={Boolean(bulkHint(BULK_LIMIT.docsZip, 'download their documents'))}
                disabledHint={bulkHint(BULK_LIMIT.docsZip, 'download their documents')}
              >
                {bulkBusy === 'docsZip' ? <LoaderCircle className="tw:animate-spin" /> : <FileArchive />} Docs zip (
                {ticked.length})
              </Button>
              <Button
                size="sm"
                onClick={bulkLabels}
                disabled={Boolean(bulkHint(BULK_LIMIT.labels, 'print their airport labels'))}
                disabledHint={bulkHint(BULK_LIMIT.labels, 'print their airport labels')}
              >
                {bulkBusy === 'labels' ? <LoaderCircle className="tw:animate-spin" /> : <Tags />} Labels (
                {ticked.length})
              </Button>
              <Button
                size="sm"
                onClick={bulkChallan}
                disabled={Boolean(bulkHint(BULK_LIMIT.challan, 'print their delivery challans'))}
                disabledHint={bulkHint(BULK_LIMIT.challan, 'print their delivery challans')}
              >
                {bulkBusy === 'challan' ? <LoaderCircle className="tw:animate-spin" /> : <Printer />} Challan (
                {ticked.length})
              </Button>
              <IconButton icon={X} label="Untick all" size="icon-sm" onClick={() => setTicked([])} />
            </div>
          )}

          <div className="tw:ml-auto tw:flex tw:items-center tw:gap-1">
            <SavedViews views={savedViews.views} onSave={saveView} onApply={applyView} onRemove={savedViews.remove} />
            <ColumnChooser prefs={columnPrefs} />
          </div>
        </div>

        <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
          {loading && !pageRows.length ? (
            <TableSkeleton />
          ) : (
            <DataTable
              phone={PHONE_CARD}
              columns={columns}
              rows={pageRows}
              selectedKey={drawer?.id}
              onRowClick={openRow}
              onRowHover={(row) => prefetchJobSummary(recordType, row.id)}
              rowClassName={rowTone}
              emptyText={
                filters.mode === 'param' && !loadedFilters
                  ? `Type at least ${MIN_SEARCH_LENGTH} characters above and press Search`
                  : 'No shipments for these filters'
              }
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
      <JobDrawer
        target={drawerTarget}
        numberLabel={config.numberLabel}
        onClose={closeDrawer}
        onAction={(kind, row) => setAction({ kind, row })}
        onStep={step}
        canStep={canStep}
        onParty={openParty}
      />
      <PartySummary name={party} onClose={() => setParty(null)} onOpenJob={openJob} />
      <MailDocsDialog request={mailRequest} recordType={recordType} onClose={() => setMailRequest(null)} />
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
