import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarClock,
  CopyPlus,
  Eraser,
  Eye,
  FileSpreadsheet,
  ListFilter,
  LoaderCircle,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  TriangleAlert,
} from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import FilterForm from '@/components/common/FilterForm'
import {
  Badge,
  Button,
  DataTable,
  DateInput,
  FormField,
  IconButton,
  Input,
  SearchSelect,
  SelectBox,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useOptions } from '@/hooks/useOptions'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import { clearApiCache, errorMessage, prefetchProps } from '@/utils/axiosInstance'
import { blobErrorMessage, exportCsv, openPrintPage } from '@/utils/fileDownload'
import { today } from '@/utils/dates'
import { fetchQuotations, prefetchRateCardProps, takeRateCard } from './quotationApi'
import { daysUntil, dmy, EXPIRING_DAYS, MODE_OPTIONS, RENEW_WITHIN_DAYS, TYPE_OPTIONS } from './quotationShared'
import QuotationRenew from './QuotationRenew'
import QuotationForm from './QuotationForm'
import QuotationView from './QuotationView'
import {
  ActiveToggle,
  AUDIT_COMPACT_COLUMNS,
  csvColumnsOf,
  STATUS_COLUMN,
  useAuditFilter,
  useBulkActive,
  usePagedRows,
} from './shared'

// Quotations (old Quotation Master + Quotation View): the rate card agreed with each client, read by billing.
// Edit users add / edit / copy / switch cards on or off; view-only users see the list, View and Print.

const URL = '/masters/quotations'
const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'all', label: 'All' },
]
const EXPIRY_OPTIONS = [
  { value: 'expiring', label: 'Expiring soon' },
  { value: 'expired', label: 'Expired' },
]
const DEFAULT_FILTERS = { clientId: '', type: '', mode: '', status: 'active', validOn: '', expiry: '', search: '' }
const EXPIRING_FILTERS = { ...DEFAULT_FILTERS, expiry: 'expiring' }
const DISABLE_NOTE = 'Billing will stop using its rates. You can enable it again later.'

/** Expired (red) / Expires in N days (amber, within EXPIRING_DAYS) next to the validity. */
function ExpiryBadge({ row }) {
  const days = daysUntil(row.validTo)
  if (days == null) return null
  if (days < 0) return <Badge variant="danger">Expired</Badge>
  if (days > EXPIRING_DAYS) return null
  return (
    <Badge variant="warning">{days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}`}</Badge>
  )
}

const canRenew = (row) => daysUntil(row.validTo) <= RENEW_WITHIN_DAYS
const QUICK_KEYS = ['id', 'clientName', 'subClientName', 'type', 'mode', 'cargoTypeName', 'portText', 'updatedBy']

const portText = (row) => (row.ports.length ? row.ports.join(', ') : 'Any')

function FilterCard({ filters, setFilters, onSearch, onClear, loading }) {
  const clients = useOptions('clients')
  const set = (name) => (value) => setFilters((current) => ({ ...current, [name]: value ?? '' }))
  return (
    <FilterForm
      onSubmit={(event) => {
        event.preventDefault()
        onSearch(filters)
      }}
      className="tw:flex tw:flex-wrap tw:items-end tw:gap-x-2 tw:gap-y-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5"
    >
      <FormField label="Client" className="tw:w-60 tw:max-w-full">
        <SearchSelect options={clients} value={filters.clientId} onValueChange={set('clientId')} placeholder="All" />
      </FormField>
      <FormField label="Import / Export" className="tw:w-28">
        <SelectBox
          options={TYPE_OPTIONS}
          value={filters.type}
          onValueChange={set('type')}
          placeholder="All"
          clearable
          clearLabel="All"
        />
      </FormField>
      <FormField label="Air / Sea" className="tw:w-24">
        <SelectBox
          options={MODE_OPTIONS}
          value={filters.mode}
          onValueChange={set('mode')}
          placeholder="All"
          clearable
          clearLabel="All"
        />
      </FormField>
      <FormField label="Status" className="tw:w-24">
        <SelectBox options={STATUS_OPTIONS} value={filters.status} onValueChange={set('status')} />
      </FormField>
      <FormField label="Valid on" className="tw:w-28">
        <DateInput value={filters.validOn} onValueChange={set('validOn')} />
      </FormField>
      <FormField label="Expiry" className="tw:w-32">
        <SelectBox
          options={EXPIRY_OPTIONS}
          value={filters.expiry}
          onValueChange={set('expiry')}
          placeholder="All"
          clearable
          clearLabel="All"
        />
      </FormField>
      <FormField label="Search" className="phone-search tw:w-52 tw:max-w-full">
        <Input
          leftIcon={Search}
          placeholder="Client, port, cargo, #no"
          value={filters.search}
          maxLength={100}
          onChange={(event) => set('search')(event.target.value)}
        />
      </FormField>
      <div className="tw:flex tw:items-center tw:gap-1.5">
        <Button type="submit" variant="default" disabled={loading}>
          {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
        </Button>
        <Button type="button" variant="outline" onClick={onClear}>
          <Eraser /> Clear
        </Button>
      </div>
    </FilterForm>
  )
}

function useQuotationList() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [applied, setApplied] = useState(DEFAULT_FILTERS)
  const [rows, setRows] = useState(null)
  const [loading, setLoading] = useState(true)
  const [version, setVersion] = useState(0)
  const [expiringCount, setExpiringCount] = useState(0)

  useEffect(() => {
    let live = true
    const count = async () => {
      try {
        const answer = await fetchQuotations({ status: 'active', expiry: 'expiring' })
        if (live) setExpiringCount(answer.length)
      } catch {
        if (live) setExpiringCount(0)
      }
    }
    count()
    return () => {
      live = false
    }
  }, [version])

  useEffect(() => {
    let live = true
    const load = async () => {
      setLoading(true)
      try {
        const answer = await fetchQuotations({ ...applied, search: applied.search.trim() })
        if (live) setRows(answer.map((row) => ({ ...row, portText: portText(row) })))
      } catch (error) {
        if (live) {
          notify.error('Quotations not loaded', { description: errorMessage(error) })
          setRows([])
        }
      } finally {
        if (live) setLoading(false)
      }
    }
    load()
    return () => {
      live = false
    }
  }, [applied, version])

  return {
    filters,
    setFilters,
    rows,
    loading,
    expiringCount,
    search: (next) => setApplied({ ...next }),
    showExpiring: () => {
      setFilters(EXPIRING_FILTERS)
      setApplied(EXPIRING_FILTERS)
    },
    clear: () => {
      setFilters(DEFAULT_FILTERS)
      setApplied(DEFAULT_FILTERS)
    },
    reload: () => setVersion((value) => value + 1),
  }
}

export default function QuotationMaster() {
  const canEdit = useAuthStore((state) => state.pages.includes(PAGES.masterQuotation))
  const list = useQuotationList()
  const [quickFilter, setQuickFilter] = useState('')
  const [popup, setPopup] = useState(null)
  const [printingId, setPrintingId] = useState(null)
  const close = useCallback(() => setPopup(null), [])

  const [auditRows, auditFilter] = useAuditFilter(list.rows)
  const shown = useMemo(() => {
    const rows = auditRows || []
    const needle = quickFilter.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((row) =>
      QUICK_KEYS.some((key) =>
        String(row[key] ?? '')
          .toLowerCase()
          .includes(needle),
      ),
    )
  }, [auditRows, quickFilter])
  const { pageRows, offset, pager, resetPage } = usePagedRows(shown)
  const bulk = useBulkActive(
    shown,
    pageRows,
    canEdit && {
      url: URL,
      label: 'quotations',
      single: 'quotation',
      disableNote: DISABLE_NOTE,
      onChanged: list.reload,
    },
  )

  const print = async (row) => {
    setPrintingId(row.id)
    try {
      await openPrintPage(() => takeRateCard(row.id))
    } catch (error) {
      notify.error('Rate card not opened', { description: await blobErrorMessage(error) })
    } finally {
      setPrintingId(null)
    }
  }

  const columns = [
    { key: 'sn', header: 'S.No', cell: (row, index) => offset + index + 1, export: false },
    ...(bulk.column ? [bulk.column] : []),
    {
      key: 'actions',
      header: 'Action',
      export: false,
      cell: (row) => (
        <div className="tw:flex tw:items-center tw:gap-0.5">
          <IconButton
            icon={Eye}
            label="View all lines"
            size="icon-sm"
            className="tw:text-primary"
            onClick={() => setPopup({ kind: 'view', row })}
            {...prefetchProps(`${URL}/${row.id}`)}
          />
          <IconButton
            icon={printingId === row.id ? LoaderCircle : Printer}
            iconClassName={printingId === row.id ? 'tw:animate-spin' : ''}
            label="Print rate card"
            size="icon-sm"
            className="tw:text-primary"
            disabled={printingId === row.id}
            onClick={() => print(row)}
            {...prefetchRateCardProps(row.id)}
          />
          {canEdit && (
            <>
              <IconButton
                icon={Pencil}
                label="Edit"
                size="icon-sm"
                className="tw:text-primary"
                onClick={() => setPopup({ kind: 'edit', row })}
                {...prefetchProps(`${URL}/${row.id}`, `${URL}/options`)}
              />
              <IconButton
                icon={CopyPlus}
                label="Copy as new"
                size="icon-sm"
                className="tw:text-primary"
                onClick={() => setPopup({ kind: 'copy', row })}
                {...prefetchProps(`${URL}/${row.id}`, `${URL}/options`)}
              />
              {canRenew(row) && (
                <IconButton
                  icon={CalendarClock}
                  label="Renew: copy with new dates"
                  size="icon-sm"
                  className="tw:text-amber-600"
                  onClick={() => setPopup({ kind: 'renew', row })}
                />
              )}
              <ActiveToggle
                row={{ ...row, name: `#${row.id} ${row.clientName}` }}
                url={URL}
                label="Quotation"
                disableNote={DISABLE_NOTE}
                onChanged={list.reload}
              />
            </>
          )}
        </div>
      ),
    },
    { key: 'clientName', header: 'Client', maxWidth: 260 },
    { key: 'subClientName', header: 'Sub-agent', maxWidth: 200 },
    { key: 'type', header: 'Import/Export' },
    { key: 'mode', header: 'Air/Sea' },
    { key: 'cargoTypeName', header: 'Cargo type' },
    { key: 'portText', header: 'Ports', maxWidth: 200 },
    {
      key: 'valid',
      header: 'Valid from - to',
      cell: (row) => (
        <span className="tw:flex tw:items-center tw:gap-1.5">
          {dmy(row.validFrom)} to {dmy(row.validTo)}
          <ExpiryBadge row={row} />
        </span>
      ),
      exportValue: (row) => `${dmy(row.validFrom)} to ${dmy(row.validTo)}`,
    },
    {
      key: 'lineCount',
      header: 'Lines',
      align: 'right',
      cell: (row) => <Badge variant={row.lineCount ? 'info' : 'neutral'}>{row.lineCount}</Badge>,
    },
    STATUS_COLUMN,
    ...AUDIT_COMPACT_COLUMNS,
  ]

  const download = () => exportCsv(`quotations-${today()}.csv`, csvColumnsOf(columns), shown)

  const saved = () => {
    setPopup(null)
    list.reload()
  }

  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      <SectionStrip icon={ReceiptText} title="Quotation" info="Client rate cards: rates, validity, estimate and print">
        {canEdit && (
          <Button variant="default" onClick={() => setPopup({ kind: 'new' })} {...prefetchProps(`${URL}/options`)}>
            <Plus /> New quotation
          </Button>
        )}
      </SectionStrip>
      <FilterCard
        filters={list.filters}
        setFilters={list.setFilters}
        onSearch={(next) => {
          list.search(next)
          resetPage()
        }}
        onClear={() => {
          list.clear()
          resetPage()
        }}
        loading={list.loading}
      />
      <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
          <div className="phone-fill tw:w-56 tw:max-w-full">
            <Input
              leftIcon={ListFilter}
              placeholder="Filter this page"
              value={quickFilter}
              onChange={(event) => {
                setQuickFilter(event.target.value)
                resetPage()
              }}
            />
          </div>
          {auditFilter}
          <Badge variant="info">
            {list.rows ? `${quickFilter.trim() ? `${shown.length} of ` : ''}${list.rows.length} quotations` : '...'}
          </Badge>
          {list.expiringCount > 0 && (
            <Button
              variant="outline"
              className="tw:h-6 tw:gap-1 tw:rounded-full tw:border-amber-500/40 tw:bg-amber-500/10 tw:px-2 tw:text-[12px] tw:text-amber-700 tw:dark:text-amber-400"
              onClick={() => {
                list.showExpiring()
                resetPage()
              }}
            >
              <TriangleAlert /> {list.expiringCount} expiring soon
            </Button>
          )}
          <div className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:gap-1">
            {bulk.tools}
            <IconButton
              icon={RefreshCw}
              label="Reload"
              variant="outline"
              iconClassName={list.loading ? 'tw:animate-spin' : ''}
              disabled={list.loading}
              onClick={() => {
                clearApiCache()
                list.reload()
              }}
            />
            <Button variant="success" onClick={download} disabled={!shown.length}>
              <FileSpreadsheet /> Excel
            </Button>
          </div>
        </div>
        <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
          {!list.rows ? (
            <div className="tw:flex tw:flex-col tw:gap-1.5 tw:p-2">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="tw:h-6" />
              ))}
            </div>
          ) : (
            <DataTable
              phone={{ title: 'clientName', main: ['type', 'mode', 'portText', 'valid'] }}
              columns={columns}
              rows={pageRows}
              emptyText="No quotation for these filters"
              className={list.loading ? 'tw:whitespace-nowrap tw:opacity-60' : 'tw:whitespace-nowrap'}
              containerClassName="tw:h-full"
            />
          )}
        </div>
        {pager}
      </div>
      {popup?.kind === 'view' && (
        <QuotationView quotation={popup.row} onClose={close} onPrint={print} printing={printingId === popup.row.id} />
      )}
      {popup?.kind === 'renew' && <QuotationRenew quotation={popup.row} onClose={close} onRenewed={saved} />}
      {['new', 'edit', 'copy'].includes(popup?.kind) && (
        <QuotationForm
          key={`${popup.kind}-${popup.row?.id ?? 'new'}`}
          mode={popup.kind}
          quotation={popup.row ?? null}
          onClose={close}
          onSaved={saved}
        />
      )}
    </div>
  )
}
