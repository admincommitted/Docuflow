import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Eraser,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Landmark,
  ListFilter,
  ListTree,
  LoaderCircle,
  Plane,
  ReceiptIndianRupee,
  RefreshCw,
  ScrollText,
  Search,
  Upload,
} from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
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
  Segmented,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useApiRefresh } from '@/hooks/useApiRefresh'
import { clearApiCache, errorMessage, prefetchProps } from '@/utils/axiosInstance'
import { daysAgo, today } from '@/utils/dates'
import { blobErrorMessage, openPrintPage, saveBlob } from '@/utils/fileDownload'
import BillDialog from './BillDialog'
import HousesDialog from './HousesDialog'
import UploadDialog from './UploadDialog'
import { fetchManifestReport, fetchManifests, fetchManifestZip, fetchPrintPage, ofMawb } from './manifestApi'

// Manifest (UPS express import console): the old Manifest upload, Manifest Report and Master / House Amendment pages
// as one page. One row per MAWB, paged on the server.

const VIEW_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'tp', label: 'Planned for TP' },
  { value: 'hold', label: 'On hold' },
]
const defaultFilters = () => ({ from: daysAgo(30), to: today(), search: '', view: 'all' })
const DEFAULT_PAGE_SIZE = 50
const PAGER_FROM = 10
const SAVED_KEY = 'docuflow-list-manifest'
const QUICK_KEYS = ['mawbNo', 'flightNo', 'flightDate', 'dest', 'origin', 'uploadedBy', 'uploadedAt']
const PRINTS = {
  'tp-letter': 'TP letter',
  mawb: 'MAWB',
  tr6: 'TR-6 challan',
}

const weight = (value) => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })

function readSaved() {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED_KEY)) || null
  } catch {
    return null
  }
}

const requestParams = (filters) => ({
  view: filters.view,
  ...(filters.from && { from: filters.from }),
  ...(filters.to && { to: filters.to }),
  ...(filters.search.trim() && { search: filters.search.trim() }),
})

function TableSkeleton() {
  return (
    <div className="tw:flex tw:flex-col" aria-label="Loading manifests">
      <Skeleton className="tw:h-7 tw:rounded-none" />
      {Array.from({ length: 10 }, (_, index) => (
        <div key={index} className="tw:flex tw:items-center tw:gap-3 tw:border-b tw:border-border tw:px-2 tw:py-2">
          <Skeleton className="tw:h-3.5 tw:w-10" />
          <Skeleton className="tw:h-3.5 tw:w-32" />
          <Skeleton className="tw:h-3.5 tw:w-24" />
          <Skeleton className="tw:h-3.5 tw:flex-1" />
          <Skeleton className="tw:h-3.5 tw:w-24" />
        </div>
      ))}
    </div>
  )
}

export default function ManifestPage() {
  const [saved] = useState(readSaved)
  const [filters, setFilters] = useState(() => saved?.filters || defaultFilters())
  const [loaded, setLoaded] = useState(() => saved?.filters || defaultFilters())
  const [paging, setPaging] = useState(() => ({
    page: saved?.page || 1,
    pageSize: saved?.pageSize || DEFAULT_PAGE_SIZE,
  }))
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [busyKey, setBusyKey] = useState(null)
  const [quickFilter, setQuickFilter] = useState('')
  const [popup, setPopup] = useState(null)
  const closePopup = useCallback(() => setPopup(null), [])

  const load = useCallback(async (activeFilters, page, pageSize) => {
    if (activeFilters.from && activeFilters.to && activeFilters.from > activeFilters.to) {
      return notify.warning('Check the dates', { description: 'From date must be before To date' })
    }
    setLoading(true)
    try {
      setResult(await fetchManifests({ ...requestParams(activeFilters), page, pageSize }))
      setLoaded(activeFilters)
      setPaging({ page, pageSize })
      sessionStorage.setItem(SAVED_KEY, JSON.stringify({ filters: activeFilters, page, pageSize }))
    } catch (error) {
      notify.error('Manifests not loaded', { description: errorMessage(error) })
      setResult((current) => current || { rows: [], total: 0 })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const start = saved?.filters || defaultFilters()
    load(start, saved?.page || 1, saved?.pageSize || DEFAULT_PAGE_SIZE)
  }, [saved, load])

  const reload = useCallback(() => load(loaded, paging.page, paging.pageSize), [load, loaded, paging])
  useApiRefresh('/manifests', reload)

  const setFilter = (name) => (value) =>
    setFilters((current) => ({ ...current, [name]: value?.target ? value.target.value : (value ?? '') }))
  const submit = (event) => {
    event.preventDefault()
    load(filters, 1, paging.pageSize)
  }
  const clear = () => {
    const fresh = defaultFilters()
    setFilters(fresh)
    setQuickFilter('')
    load(fresh, 1, paging.pageSize)
  }
  const changeView = (view) => {
    const next = { ...filters, view }
    setFilters(next)
    load(next, 1, paging.pageSize)
  }

  const run = async (key, title, task) => {
    setBusyKey(key)
    try {
      await task()
    } catch (error) {
      notify.error(title, { description: await blobErrorMessage(error) })
    } finally {
      setBusyKey(null)
    }
  }
  const downloadZip = (row) =>
    run(`${row.mawbNo}:zip`, 'ZIP not downloaded', async () => {
      const { blob, fileName } = await fetchManifestZip(row.mawbNo)
      saveBlob(blob, fileName)
    })
  const openPrint = (row, kind) =>
    run(`${row.mawbNo}:${kind}`, `${PRINTS[kind]} not opened`, () =>
      openPrintPage(() => fetchPrintPage(row.mawbNo, kind)),
    )
  const downloadReport = async () => {
    setExporting(true)
    try {
      saveBlob(await fetchManifestReport(requestParams(loaded)), `ManifestRpt-${today()}.xlsx`)
    } catch (error) {
      notify.error('Report not downloaded', { description: await blobErrorMessage(error) })
    } finally {
      setExporting(false)
    }
  }

  const rows = useMemo(() => result?.rows || [], [result])
  const shown = useMemo(() => {
    const needle = quickFilter.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((row) =>
      QUICK_KEYS.some((key) =>
        String(row[key] ?? '')
          .toLowerCase()
          .includes(needle),
      ),
    )
  }, [rows, quickFilter])

  const actionButton = (row, kind, icon, label, onClick, prefetch) => {
    const busy = busyKey === `${row.mawbNo}:${kind}`
    return (
      <IconButton
        icon={busy ? LoaderCircle : icon}
        iconClassName={busy ? 'tw:animate-spin' : ''}
        label={label}
        size="icon-sm"
        className="tw:size-6 tw:rounded-md tw:text-primary"
        disabled={busy}
        onClick={onClick}
        {...(prefetch ? prefetchProps(prefetch) : {})}
      />
    )
  }

  const columns = [
    {
      key: 'sn',
      header: 'S.No',
      align: 'right',
      cell: (row, index) => (paging.page - 1) * paging.pageSize + index + 1,
    },
    {
      key: 'action',
      header: 'Action',
      cell: (row) => (
        <div className="tw:flex tw:items-center tw:gap-0.5">
          {actionButton(
            row,
            'houses',
            ListTree,
            'Houses and hold',
            () => setPopup({ kind: 'houses', row }),
            ofMawb(row.mawbNo, 'houses'),
          )}
          {actionButton(row, 'zip', FileArchive, 'Download manifest ZIP', () => downloadZip(row))}
          {actionButton(row, 'tp-letter', FileText, 'TP letter', () => openPrint(row, 'tp-letter'))}
          {actionButton(row, 'mawb', Plane, 'MAWB print', () => openPrint(row, 'mawb'))}
          {actionButton(row, 'tr6', Landmark, 'TR-6 challan', () => openPrint(row, 'tr6'))}
          {actionButton(
            row,
            'bill',
            ReceiptIndianRupee,
            'Handling bill',
            () => setPopup({ kind: 'bill', row }),
            ofMawb(row.mawbNo, 'bill'),
          )}
        </div>
      ),
    },
    {
      key: 'mawbNo',
      header: 'MAWB No',
      cell: (row) => (
        <span className="tw:inline-flex tw:items-center tw:gap-1">
          <span className="tw:font-semibold">{row.mawbNo}</span>
          {row.masterHold && <Badge variant="danger">MAWB on hold</Badge>}
        </span>
      ),
    },
    { key: 'flightDate', header: 'Flight date' },
    { key: 'flightNo', header: 'Flight No' },
    { key: 'dest', header: 'Dest' },
    { key: 'origin', header: 'Origin' },
    {
      key: 'houses',
      header: 'Houses',
      align: 'right',
      cell: (row) => <Badge variant="info">{row.houses}</Badge>,
    },
    {
      key: 'onHold',
      header: 'On hold',
      align: 'right',
      cell: (row) => <Badge variant={row.onHold ? 'warning' : 'neutral'}>{row.onHold}</Badge>,
    },
    {
      key: 'tpHouses',
      header: 'TP',
      title: 'Houses planned for trans-shipment (type TP, not on hold)',
      align: 'right',
      cell: (row) => <Badge variant={row.tpHouses ? 'success' : 'neutral'}>{row.tpHouses}</Badge>,
    },
    { key: 'pkgs', header: 'Pkgs', align: 'right' },
    { key: 'actWt', header: 'Act Wt', align: 'right', cell: (row) => weight(row.actWt) },
    { key: 'chrgWt', header: 'Chrg Wt', align: 'right', cell: (row) => weight(row.chrgWt) },
    {
      key: 'uploaded',
      header: 'Uploaded by / at',
      cell: (row) => [row.uploadedBy, row.uploadedAt].filter(Boolean).join(' · '),
    },
  ]

  const total = result?.total ?? 0

  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      <SectionStrip icon={ScrollText} title="Manifest" info="Import · UPS console manifests, holds, TP and prints">
        <Button variant="default" onClick={() => setPopup({ kind: 'upload' })}>
          <Upload /> Upload
        </Button>
        <Hint text="Houses of the MAWBs in this filter: sheets Manifest, Planned for TP and On hold">
          <span className="tw:inline-flex">
            <Button variant="success" onClick={downloadReport} disabled={!total || exporting}>
              {exporting ? <LoaderCircle className="tw:animate-spin" /> : <FileSpreadsheet />} Excel report
            </Button>
          </span>
        </Hint>
      </SectionStrip>

      <FilterForm
        summary={datesText(filters.from, filters.to)}
        onSubmit={submit}
        className="tw:flex tw:flex-wrap tw:items-end tw:gap-x-2 tw:gap-y-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5"
      >
        <FormField label="Uploaded from" className="tw:w-28">
          <DateInput value={filters.from} onValueChange={setFilter('from')} maxDate={filters.to || undefined} />
        </FormField>
        <FormField label="To" className="tw:w-28">
          <DateInput value={filters.to} onValueChange={setFilter('to')} minDate={filters.from || undefined} />
        </FormField>
        <FormField label="Search" className="phone-search tw:w-64 tw:max-w-full">
          <Input
            leftIcon={Search}
            placeholder="MAWB, house no, AWB, consignee, shipper"
            value={filters.search}
            maxLength={100}
            onChange={setFilter('search')}
          />
        </FormField>
        <FormField label="Show" className="tw:w-72 tw:max-w-full">
          <Segmented options={VIEW_OPTIONS} value={filters.view} onValueChange={changeView} aria-label="Show" />
        </FormField>
        <div className="tw:flex tw:items-center tw:gap-1.5">
          <Button type="submit" variant="default" disabled={loading}>
            {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
          </Button>
          <Button type="button" variant="outline" onClick={clear} disabled={loading}>
            <Eraser /> Clear
          </Button>
        </div>
      </FilterForm>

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
            {result
              ? `${quickFilter.trim() ? `${shown.length} of ` : ''}${total.toLocaleString('en-IN')} ${total === 1 ? 'MAWB' : 'MAWBs'}`
              : '...'}
          </Badge>
          <div className="tw:ml-auto">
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
        </div>
        <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
          {!result ? (
            <TableSkeleton />
          ) : (
            <DataTable
              phone={{ title: 'mawbNo', badge: 'houses', main: ['flightNo', 'flightDate', 'pkgs', 'onHold'] }}
              columns={columns}
              rows={shown}
              rowKey="mawbNo"
              rowClassName={(row) => (row.masterHold ? 'tw:bg-destructive/5' : undefined)}
              emptyText="No manifest for these filters"
              className={loading ? 'tw:whitespace-nowrap tw:opacity-60' : 'tw:whitespace-nowrap'}
              containerClassName="tw:h-full"
            />
          )}
        </div>
        {total > PAGER_FROM && (
          <div className="tw:border-t tw:border-border tw:px-2 tw:py-1.5">
            <Pagination
              page={paging.page}
              pageSize={paging.pageSize}
              total={total}
              onPageChange={(page) => load(loaded, page, paging.pageSize)}
              onPageSizeChange={(size) => load(loaded, 1, size)}
              pageSizes={[25, 50, 100, 200]}
              disabled={loading}
            />
          </div>
        )}
      </div>

      {popup?.kind === 'upload' && (
        <UploadDialog
          onClose={closePopup}
          onUploaded={() => {
            setPopup(null)
            reload()
          }}
        />
      )}
      {popup?.kind === 'houses' && <HousesDialog mawbNo={popup.row.mawbNo} onClose={closePopup} onChanged={reload} />}
      {popup?.kind === 'bill' && <BillDialog mawbNo={popup.row.mawbNo} onClose={closePopup} />}
    </div>
  )
}
