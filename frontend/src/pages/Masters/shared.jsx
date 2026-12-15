import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileSpreadsheet, LoaderCircle, Power, PowerOff, Search } from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import {
  Badge,
  Button,
  DataTable,
  Hint,
  IconButton,
  Input,
  Pagination,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useAuthStore } from '@/store'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import { exportCsv } from '@/utils/fileDownload'
import { today } from '@/utils/dates'

// Shared parts of the master pages: the page shell with its tabs (Master / Report / ...), a list loader,
// the searchable table, the Excel (CSV) export and the enable / disable button.

/**
 * tabs: [{ value, label, page, render: () => node }]: a tab shows only when the user has its page key.
 * actions: buttons on the right of the title strip, by tab: (tab) => node
 */
export function MasterShell({ icon, title, info, tabs, actions }) {
  const pages = useAuthStore((state) => state.pages)
  const allowed = tabs.filter((tab) => pages.includes(tab.page))
  const [tab, setTab] = useState(allowed[0]?.value)
  const current = allowed.find((item) => item.value === tab) || allowed[0]

  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      {/* tabs sit on the right of the header strip, like the DSR page */}
      <SectionStrip icon={icon} title={title} info={info}>
        {current && actions?.(current.value)}
        {allowed.length > 1 && (
          <Tabs value={current.value} onValueChange={setTab}>
            <TabsList>
              {allowed.map((item) => (
                <TabsTrigger key={item.value} value={item.value}>
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
      </SectionStrip>
      {current ? (
        <div key={current.value} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-2">
          {current.render()}
        </div>
      ) : (
        <p className="tw:text-[13px] tw:text-muted-foreground">You do not have access to this master.</p>
      )}
    </div>
  )
}

/** GET url -> rows (null while loading; stays null when url is null). reload() fetches again. */
export function useMasterList(url, label) {
  const [rows, setRows] = useState(null)
  const reload = useCallback(async () => {
    if (!url) return
    try {
      const { data } = await axiosInstance.get(url)
      setRows(data.data)
    } catch (error) {
      notify.error(`${label} not loaded`, { description: errorMessage(error) })
      setRows([])
    }
  }, [url, label])
  useEffect(() => {
    reload()
  }, [reload])
  return [rows, reload]
}

export const activeBadge = (row) =>
  row.active ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge>

const STATUS_FILTERS = [
  ['all', 'All'],
  ['active', 'Active'],
  ['inactive', 'Inactive'],
]

// Every table pages its rows (only the shown page is drawn, so a long list opens fast).
// The pager shows only when there are more rows than the smallest page size.
export const MASTER_PAGE_SIZES = [10, 25, 50, 100, 200]
const DEFAULT_PAGE_SIZE = 25

/** rows -> { pageRows, offset, pager, resetPage }: pager is the bar under the table (null when 10 rows or fewer). */
export function usePagedRows(rows) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const total = rows.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(page, totalPages) // fewer rows after a search never leave an empty page
  const offset = (current - 1) * pageSize
  const pageRows = useMemo(() => rows.slice(offset, offset + pageSize), [rows, offset, pageSize])
  const pager =
    total > MASTER_PAGE_SIZES[0] ? (
      <div className="tw:border-t tw:border-border tw:px-2 tw:py-1.5">
        <Pagination
          page={current}
          pageSize={pageSize}
          total={total}
          pageSizes={MASTER_PAGE_SIZES}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setPage(1)
          }}
        />
      </div>
    ) : null
  return { pageRows, offset, pager, resetPage: () => setPage(1) }
}

/**
 * The list of a master: search box, Active / Inactive filter, count, optional Excel export and extra tools.
 * columns: DataTable columns; export uses each column's exportValue(row) or row[key] (columns with export: false skip).
 * searchKeys: row fields the search box looks in. fileName: Excel file name (no export when missing).
 */
export function MasterTable({
  rows,
  columns,
  searchKeys,
  fileName,
  placeholder = 'Search',
  tools,
  emptyText = 'Nothing here yet',
  statusFilter = true,
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')

  const shown = useMemo(() => {
    if (!rows) return []
    const needle = query.trim().toLowerCase()
    return rows.filter(
      (row) =>
        (status === 'all' || row.active === (status === 'active')) &&
        (!needle ||
          searchKeys.some((key) =>
            String(row[key] ?? '')
              .toLowerCase()
              .includes(needle),
          )),
    )
  }, [rows, query, status, searchKeys])

  const { pageRows, offset, pager, resetPage } = usePagedRows(shown)
  const tableColumns = [
    { key: 'sn', header: 'SN.', cell: (row, index) => offset + index + 1, export: false },
    ...columns,
  ]

  const download = () =>
    exportCsv(
      `${fileName}-${today()}.csv`,
      tableColumns
        .filter((column) => column.export !== false && column.header)
        .map((column) => ({
          header: column.header,
          value: (row) => (column.exportValue ? column.exportValue(row) : row[column.key]),
        })),
      shown,
    )

  return (
    <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
        <div className="tw:w-60 tw:max-w-full">
          <Input
            leftIcon={Search}
            placeholder={placeholder}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              resetPage()
            }}
          />
        </div>
        {statusFilter && (
          <Tabs
            value={status}
            onValueChange={(value) => {
              setStatus(value)
              resetPage()
            }}
          >
            <TabsList>
              {STATUS_FILTERS.map(([value, label]) => (
                <TabsTrigger key={value} value={value}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        <Badge variant="info">{rows ? `${shown.length} of ${rows.length}` : '...'}</Badge>
        <div className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
          {tools}
          {fileName && (
            <Button variant="success" onClick={download} disabled={!shown.length}>
              <FileSpreadsheet /> Excel
            </Button>
          )}
        </div>
      </div>
      {/* the table box itself scrolls (both ways), so its sticky header stays on top */}
      <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
        {!rows ? (
          <div className="tw:flex tw:flex-col tw:gap-1.5 tw:p-2">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="tw:h-6" />
            ))}
          </div>
        ) : (
          <DataTable
            columns={tableColumns}
            rows={pageRows}
            emptyText={emptyText}
            className="tw:whitespace-nowrap"
            containerClassName="tw:h-full"
          />
        )}
      </div>
      {pager}
    </div>
  )
}

/** Enable / disable one row: PATCH `${url}/${row.id}/active` { active }. */
export function ActiveToggle({ row, url, label, onChanged }) {
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try {
      await axiosInstance.patch(`${url}/${row.id}/active`, { active: !row.active })
      notify.success(row.active ? `${label} disabled` : `${label} enabled`, { description: row.name })
      onChanged()
    } catch (error) {
      notify.error('Not changed', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }
  const icon = busy ? LoaderCircle : row.active ? PowerOff : Power
  return (
    <IconButton
      icon={icon}
      iconClassName={busy ? 'tw:animate-spin' : ''}
      label={row.active ? `Disable this ${label.toLowerCase()}` : `Enable this ${label.toLowerCase()}`}
      size="icon-sm"
      className={
        row.active ? 'tw:text-red-600 tw:hover:bg-red-500/10' : 'tw:text-emerald-600 tw:hover:bg-emerald-500/10'
      }
      disabled={busy}
      onClick={toggle}
    />
  )
}

/** Audit columns every report shows (created / updated by and when). */
export const AUDIT_COLUMNS = [
  { key: 'createdBy', header: 'Created by' },
  { key: 'created', header: 'Created on' },
  { key: 'updatedBy', header: 'Updated by' },
  { key: 'updated', header: 'Updated on' },
]

export const STATUS_COLUMN = {
  key: 'active',
  header: 'Status',
  cell: activeBadge,
  exportValue: (row) => (row.active ? 'Active' : 'Inactive'),
}

export { Hint }
