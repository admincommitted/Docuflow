import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileSpreadsheet, LoaderCircle, Power, PowerOff, Search, X } from 'lucide-react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import SectionStrip from '@/components/common/SectionStrip'
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Hint,
  IconButton,
  Input,
  Pagination,
  SelectBox,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import { exportCsv } from '@/utils/fileDownload'
import { daysAgo, today } from '@/utils/dates'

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
  bulkActive,
  phone,
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [auditRows, auditFilter] = useAuditFilter(rows)

  const shown = useMemo(() => {
    if (!auditRows) return []
    const needle = query.trim().toLowerCase()
    return auditRows.filter(
      (row) =>
        (status === 'all' || row.active === (status === 'active')) &&
        (!needle ||
          searchKeys.some((key) =>
            String(row[key] ?? '')
              .toLowerCase()
              .includes(needle),
          )),
    )
  }, [auditRows, query, status, searchKeys])

  const { pageRows, offset, pager, resetPage } = usePagedRows(shown)
  const bulk = useBulkActive(shown, pageRows, bulkActive)
  const tableColumns = [
    { key: 'sn', header: 'SN.', cell: (row, index) => offset + index + 1, export: false },
    ...(bulk.column ? [bulk.column] : []),
    ...columns,
  ]

  const download = () => exportCsv(`${fileName}-${today()}.csv`, csvColumnsOf(tableColumns), shown)

  return (
    <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
        <div className="phone-fill tw:w-60 tw:max-w-full">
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
        {auditFilter}
        <Badge variant="info">{rows ? `${shown.length} of ${rows.length}` : '...'}</Badge>
        <div className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
          {bulk.tools}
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
            phone={phone}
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

export const DISABLE_NOTE = 'It will no longer show in lists for new entries. You can enable it again later.'

/**
 * Enable / disable one row: PATCH `${url}/${row.id}/active` { active }. Disabling asks first;
 * disableNote: what disabling means for this master (default DISABLE_NOTE).
 */
export function ActiveToggle({ row, url, label, onChanged, disableNote = DISABLE_NOTE }) {
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try {
      await axiosInstance.patch(`${url}/${row.id}/active`, { active: !row.active })
      notify.success(row.active ? `${label} disabled` : `${label} enabled`, { description: row.name })
      setAsking(false)
      onChanged()
    } catch (error) {
      notify.error('Not changed', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }
  const icon = busy ? LoaderCircle : row.active ? PowerOff : Power
  return (
    <>
      <ConfirmDialog
        open={asking}
        title={`Disable this ${label.toLowerCase()}?`}
        description={row.name}
        message={disableNote}
        danger
        confirmLabel="Disable"
        confirmIcon={PowerOff}
        busy={busy}
        onConfirm={toggle}
        onClose={() => setAsking(false)}
      />
      <IconButton
        icon={icon}
        iconClassName={busy ? 'tw:animate-spin' : ''}
        label={row.active ? `Disable this ${label.toLowerCase()}` : `Enable this ${label.toLowerCase()}`}
        size="icon-sm"
        className={
          row.active ? 'tw:text-red-600 tw:hover:bg-red-500/10' : 'tw:text-emerald-600 tw:hover:bg-emerald-500/10'
        }
        disabled={busy}
        onClick={() => (row.active ? setAsking(true) : toggle())}
      />
    </>
  )
}

/** Table columns -> exportCsv columns: exportValue(row) or row[key]; a column with `exports` gives several. */
export const csvColumnsOf = (columns) =>
  columns
    .filter((column) => column.export !== false && column.header)
    .flatMap(
      (column) =>
        column.exports || [
          { header: column.header, value: (row) => (column.exportValue ? column.exportValue(row) : row[column.key]) },
        ],
    )

/** 'yyyy-mm-dd hh:mm' (as the server sends it) -> 'dd-mm-yyyy hh:mm' */
export const auditDate = (value) =>
  value ? `${value.slice(8, 10)}-${value.slice(5, 7)}-${value.slice(0, 4)}${value.slice(10)}` : ''

const auditText = (by, at) => [by, auditDate(at)].filter(Boolean).join(' · ')
const auditCell = (text) => <span className="tw:text-[12px] tw:text-muted-foreground">{text}</span>
const createdOn = (row) => auditDate(row.created)
const updatedOn = (row) => auditDate(row.updated)

/** Audit columns every report shows (created / updated by and when). */
export const AUDIT_COLUMNS = [
  { key: 'createdBy', header: 'Created by' },
  { key: 'created', header: 'Created on', cell: createdOn, exportValue: createdOn },
  { key: 'updatedBy', header: 'Updated by' },
  { key: 'updated', header: 'Updated on', cell: updatedOn, exportValue: updatedOn },
]

/** The same audit as two short columns ("NAME · dd-mm-yyyy hh:mm"); the Excel file still gets the 4 values. */
export const AUDIT_COMPACT_COLUMNS = [
  {
    key: 'created',
    header: 'Created',
    cell: (row) => auditCell(auditText(row.createdBy, row.created)),
    exports: [
      { header: 'Created by', value: (row) => row.createdBy },
      { header: 'Created on', value: createdOn },
    ],
  },
  {
    key: 'updated',
    header: 'Last updated',
    cell: (row) => auditCell(auditText(row.updatedBy, row.updated)),
    exports: [
      { header: 'Updated by', value: (row) => row.updatedBy },
      { header: 'Updated on', value: updatedOn },
    ],
  },
]

const AUDIT_FILTERS = [
  { value: 'any', label: 'Changed: any time' },
  { value: 'today', label: 'Changed today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'mine', label: 'Changed by me' },
]
export const sameText = (left, right) =>
  String(left ?? '')
    .trim()
    .toLowerCase() ===
  String(right ?? '')
    .trim()
    .toLowerCase()
const lastChange = (row) => [row.created, row.updated].filter(Boolean).sort().at(-1) || ''

/**
 * Quick "changed today / last 7 days / by me" filter (later of created / updated; by me = created or updated by
 * the signed-in user). Returns [filteredRows, control]; control is null when the rows carry no audit (e-mail).
 */
export function useAuditFilter(rows) {
  const me = useAuthStore((state) => state.user?.name)
  const [when, setWhen] = useState('any')
  const hasAudit = Boolean(rows?.some((row) => 'createdBy' in row || 'updatedBy' in row))
  const filtered = useMemo(() => {
    if (!rows || !hasAudit || when === 'any') return rows
    if (when === 'mine') return rows.filter((row) => me && (sameText(row.createdBy, me) || sameText(row.updatedBy, me)))
    const from = when === 'today' ? today() : daysAgo(6)
    return rows.filter((row) => lastChange(row) >= from)
  }, [rows, hasAudit, when, me])
  const control = hasAudit ? (
    <div className="tw:w-40">
      <SelectBox options={AUDIT_FILTERS} value={when} onValueChange={(value) => setWhen(value || 'any')} />
    </div>
  ) : null
  return [filtered, control]
}

const BULK_LIMIT = 200
const BULK_WORKERS = 4

/**
 * Tick rows and enable / disable them together through the per-row PATCH `${url}/${id}/active` { active }.
 * bulkActive: { url, label (plural: "branches"), single ("branch"), disableNote, onChanged, canTick(row) } or nothing.
 * Deactivate asks first.
 * Returns { column: the tick column (put after S.No), tools: Activate / Deactivate while something is ticked }.
 */
export function useBulkActive(shown, pageRows, bulkActive) {
  const [ticked, setTicked] = useState(() => new Set())
  const [running, setRunning] = useState(null) // true while enabling, false while disabling
  const [asking, setAsking] = useState(false)
  if (!bulkActive) return { column: null, tools: null }

  const canTick = bulkActive.canTick || (() => true)
  const tickable = pageRows.filter(canTick)
  const picked = shown.filter((row) => ticked.has(row.id) && canTick(row))
  const allOnPage = tickable.length > 0 && tickable.every((row) => ticked.has(row.id))
  const someOnPage = tickable.some((row) => ticked.has(row.id))

  const toggle = (id) =>
    setTicked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () =>
    setTicked((current) => {
      const next = new Set(current)
      tickable.forEach((row) => (allOnPage ? next.delete(row.id) : next.add(row.id)))
      return next
    })

  const run = async (active) => {
    const done = active ? 'enabled' : 'disabled'
    const todo = picked.filter((row) => row.active !== active)
    if (!todo.length) return notify.info('Nothing to change', { description: `The ticked rows are already ${done}.` })
    setRunning(active)
    let next = 0
    let failed = 0
    let firstError = ''
    const worker = async () => {
      while (next < todo.length) {
        const row = todo[next++]
        try {
          await axiosInstance.patch(`${bulkActive.url}/${row.id}/active`, { active })
        } catch (error) {
          failed += 1
          firstError ||= errorMessage(error)
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(BULK_WORKERS, todo.length) }, worker))
    const changed = todo.length - failed
    if (changed) notify.success(`${changed} ${bulkActive.label} ${done}`)
    if (failed) notify.error(`${failed} not changed`, { description: firstError })
    setRunning(null)
    setAsking(false)
    setTicked(new Set())
    bulkActive.onChanged()
  }
  const toDisable = picked.filter((row) => row.active).length

  const column = {
    key: 'tick',
    header: (
      <Checkbox
        aria-label="Tick all rows on this page"
        checked={allOnPage ? true : someOnPage ? 'indeterminate' : false}
        onCheckedChange={toggleAll}
        disabled={!tickable.length}
        className="tw:border-primary/50"
      />
    ),
    width: 30,
    export: false,
    cell: (row) =>
      canTick(row) && (
        <Checkbox aria-label="Tick row" checked={ticked.has(row.id)} onCheckedChange={() => toggle(row.id)} />
      ),
  }

  const busy = running !== null
  const blocked = busy || picked.length > BULK_LIMIT
  const hint = busy ? 'Wait: the ticked rows are being changed' : `Tick at most ${BULK_LIMIT} rows at a time`
  const tools = picked.length ? (
    <>
      <Button className="tw:text-emerald-600" disabled={blocked} disabledHint={hint} onClick={() => run(true)}>
        {running === true ? <LoaderCircle className="tw:animate-spin" /> : <Power />} Activate ({picked.length})
      </Button>
      <Button
        className="tw:text-red-600"
        disabled={blocked}
        disabledHint={hint}
        onClick={() => (toDisable ? setAsking(true) : run(false))}
      >
        {running === false ? <LoaderCircle className="tw:animate-spin" /> : <PowerOff />} Deactivate ({picked.length})
      </Button>
      <IconButton icon={X} label="Clear ticks" variant="outline" disabled={busy} onClick={() => setTicked(new Set())} />
      <ConfirmDialog
        open={asking}
        title={`Disable ${toDisable} ${toDisable === 1 ? bulkActive.single || bulkActive.label : bulkActive.label}?`}
        message={bulkActive.disableNote || DISABLE_NOTE}
        danger
        confirmLabel="Disable"
        confirmIcon={PowerOff}
        busy={running === false}
        onConfirm={() => run(false)}
        onClose={() => setAsking(false)}
      />
    </>
  ) : null
  return { column, tools }
}

/**
 * Warning text when another loaded row already has this value (trimmed, any case), '' when none.
 * key: row field (default 'name'); exceptId: the row being edited; label: "branch"; field: "name";
 * sameAs(row): an extra match (department: same branch).
 */
export function duplicateText(rows, value, { key = 'name', exceptId, label, field = 'name', sameAs } = {}) {
  if (!rows || !String(value ?? '').trim()) return ''
  const twin = rows.find((row) => row.id !== exceptId && sameText(row[key], value) && (!sameAs || sameAs(row)))
  if (!twin) return ''
  const start = `${/^[aeiou]/i.test(label) ? 'An' : 'A'} ${label} with this ${field} already exists`
  return twin.active === false ? `${start} (Inactive) — enable it instead of adding a new one.` : `${start} (Active).`
}

export const useDuplicateHint = (rows, value, options) => duplicateText(rows, value, options)

/** The amber line under a field for useDuplicateHint's text. */
export const DuplicateNote = ({ text, className }) =>
  text ? <p className={cn('tw:text-[11px] tw:leading-tight tw:text-amber-600', className)}>{text}</p> : null

export const STATUS_COLUMN = {
  key: 'active',
  header: 'Status',
  cell: activeBadge,
  exportValue: (row) => (row.active ? 'Active' : 'Inactive'),
}

export { Hint }
