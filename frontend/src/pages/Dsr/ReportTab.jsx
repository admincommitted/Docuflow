import { useMemo, useState } from 'react'
import {
  FileSpreadsheet,
  History,
  LoaderCircle,
  PanelLeft,
  Play,
  Plus,
  Power,
  PowerOff,
  Save,
  Search,
  TableProperties,
} from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  Hint,
  IconButton,
  Input,
  NumberInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SearchSelect,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useOptions } from '@/hooks/useOptions'
import { cn } from '@/lib/utils'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, saveBlob } from '@/utils/fileDownload'
import { useMasterList, usePagedRows } from '../Masters/shared'
import { splitHistory } from './dsrShared'
import ReportDesigner from './ReportDesigner'

// DSR Report (old "DSR Report Designer"): one column layout per agent. Left: saved layouts; right: the columns of
// the open layout and its report (the agent's open shipments and last N closed ones), Excel with both sheets.

const URL = '/dsr/reports'
const MAX_CLOSED = 1000

const closedCount = (value) => Math.min(Math.max(Number.parseInt(value, 10) || 30, 1), MAX_CLOSED)

function HistoryCell({ value }) {
  const entries = splitHistory(value)
  if (!entries.length) return null
  const last = entries.at(-1)
  return (
    <div className="tw:flex tw:items-start tw:gap-1">
      <span>
        {last.text}
        {last.at && <span className="tw:text-muted-foreground"> · {last.at}</span>}
      </span>
      {entries.length > 1 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button size="sm" variant="ghost" className="tw:h-5 tw:shrink-0 tw:px-1 tw:text-[11px]">
              <History className="tw:size-3" />
              {entries.length}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="tw:max-h-80 tw:w-96 tw:max-w-[90vw] tw:overflow-auto tw:p-2">
            <ol className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-1 tw:p-0 tw:text-[12px]">
              {entries.map((entry, index) => (
                <li key={index} className="tw:border-b tw:border-border tw:pb-1 tw:last:border-0">
                  <div>{entry.text}</div>
                  <div className="tw:text-[11px] tw:text-muted-foreground">
                    {[entry.by, entry.at].filter(Boolean).join(' · ')}
                  </div>
                </li>
              ))}
            </ol>
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}

function ResultTable({ report, rows, emptyText, extra }) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((row) =>
      report.columns.some((column) =>
        String(row[column.name] ?? '')
          .toLowerCase()
          .includes(needle),
      ),
    )
  }, [rows, query, report.columns])
  const { pageRows, offset, pager, resetPage } = usePagedRows(shown)
  const columns = [
    { key: 'sn', header: 'SN.', cell: (row, index) => offset + index + 1 },
    ...report.columns.map((column) =>
      column.format === 'history'
        ? {
            key: column.name,
            header: column.label,
            maxWidth: 360,
            cell: (row) => <HistoryCell value={row[column.name]} />,
          }
        : { key: column.name, header: column.label },
    ),
  ]

  return (
    <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
        <div className="tw:w-60 tw:max-w-full">
          <Input
            leftIcon={Search}
            placeholder="Search these rows"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              resetPage()
            }}
          />
        </div>
        <Badge variant="info">{query ? `${shown.length} of ${rows.length}` : rows.length}</Badge>
        {extra}
      </div>
      <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
        <DataTable
          columns={columns}
          rows={pageRows}
          rowKey="__id"
          emptyText={emptyText}
          className="tw:whitespace-nowrap"
          containerClassName="tw:h-full"
        />
      </div>
      {pager}
    </div>
  )
}

function MatchHint({ report }) {
  const parts = (counts) =>
    `${counts.both} by name and agent, ${counts.byName} by name only, ${counts.byClientId} by agent only`
  const text = `Rows whose party name is "${report.match.clientName}"${
    report.match.clientIds.length ? ` or whose agent id is ${report.match.clientIds.join(', ')}` : ''
  }. Open: ${parts(report.match.open)}. Closed: ${parts(report.match.closed)}. Loaded in ${report.ms} ms.`
  return (
    <Hint text={text}>
      <span className="tw:cursor-help tw:text-[11px] tw:text-muted-foreground tw:underline tw:decoration-dotted">
        How rows are matched
      </span>
    </Hint>
  )
}

function LayoutList({ layouts, currentId, onOpen, className }) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (layouts || []).filter((layout) => !needle || layout.name.toLowerCase().includes(needle))
  }, [layouts, query])

  return (
    <aside
      className={cn(
        'tw:flex tw:max-h-72 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card tw:md:max-h-none tw:md:w-[260px] tw:md:shrink-0',
        className,
      )}
    >
      <div className="tw:flex tw:items-center tw:gap-1.5 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
        <Input
          leftIcon={Search}
          placeholder="Find an agent"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Badge variant="info">{layouts ? shown.length : '...'}</Badge>
      </div>
      <div className="tw:min-h-0 tw:flex-1 tw:overflow-auto tw:p-1">
        {!layouts && Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="tw:mb-1 tw:h-6" />)}
        {layouts && !shown.length && (
          <p className="tw:p-2 tw:text-[12px] tw:text-muted-foreground">No saved layout found</p>
        )}
        {shown.map((layout) => (
          <button
            key={layout.id}
            type="button"
            onClick={() => onOpen(layout.id)}
            title={
              layout.updated
                ? `Updated ${layout.updated}${layout.updatedBy ? ` by ${layout.updatedBy}` : ''}`
                : undefined
            }
            className={cn(
              'tw:flex tw:w-full tw:cursor-pointer tw:items-center tw:gap-1.5 tw:rounded-md tw:border-0 tw:bg-transparent tw:px-1.5 tw:py-1 tw:text-left tw:text-[12px] tw:text-foreground tw:hover:bg-muted tw:focus-visible:ring-2 tw:focus-visible:ring-ring/40 tw:focus-visible:outline-none',
              layout.id === currentId && 'tw:bg-primary/10 tw:font-semibold tw:text-head',
              !layout.active && 'tw:opacity-55',
            )}
          >
            <span className="tw:min-w-0 tw:flex-1 tw:truncate">{layout.name}</span>
            {!layout.active && <Badge variant="neutral">off</Badge>}
            <Badge variant={layout.columnCount ? 'info' : 'warning'}>{layout.columnCount}</Badge>
          </button>
        ))}
      </div>
    </aside>
  )
}

export default function ReportTab() {
  const [layouts, reloadLayouts] = useMasterList(URL, 'Report layouts')
  const [catalogue] = useMasterList(`${URL}/columns`, 'Report columns')
  const agents = useOptions('clients')
  const [mode, setMode] = useState('idle') // idle | new | edit
  const [layout, setLayout] = useState(null)
  const [clientId, setClientId] = useState('')
  const [columns, setColumns] = useState([])
  const [closedLimit, setClosedLimit] = useState('30')
  const [report, setReport] = useState(null)
  const [tab, setTab] = useState('columns')
  const [busy, setBusy] = useState('')
  const [listOpen, setListOpen] = useState(false)

  const layoutNames = useMemo(
    () => new Map((layouts || []).map((item) => [item.name.trim().toUpperCase(), item.id])),
    [layouts],
  )
  const agentOptions = useMemo(
    () =>
      agents.map((option) =>
        layoutNames.has(option.label.trim().toUpperCase()) ? { ...option, hint: 'has a layout' } : option,
      ),
    [agents, layoutNames],
  )

  const savedColumns = useMemo(
    () => (layout ? layout.columns.filter((column) => column.available).map((column) => column.name) : []),
    [layout],
  )
  const missing = layout ? layout.columns.filter((column) => !column.available).map((column) => column.name) : []
  const dirty = mode === 'new' ? columns.length > 0 : mode === 'edit' && columns.join() !== savedColumns.join()
  const agentLabel = mode === 'edit' ? layout?.name : agents.find((option) => option.value === clientId)?.label

  const runReport = async (target = layout, picked = columns, useSaved = !dirty) => {
    const limit = closedCount(closedLimit)
    setClosedLimit(String(limit))
    setBusy('run')
    try {
      const { data } =
        target && useSaved
          ? await axiosInstance.get(`${URL}/${target.id}/run`, { params: { closedLimit: limit } })
          : await axiosInstance.get(`${URL}/preview`, {
              params: {
                columns: picked.join(','),
                closedLimit: limit,
                ...(target ? { agentName: target.name } : { clientId }),
              },
            })
      setReport(data.data)
      setTab((current) => (current === 'columns' ? 'open' : current))
    } catch (error) {
      notify.error('Report not run', { description: errorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  // keepColumns: an agent picked under "New layout" that already has one opens with the columns picked so far
  const openLayout = async (id, { keepColumns, run = true } = {}) => {
    setBusy('open')
    setListOpen(false)
    try {
      const { data } = await axiosInstance.get(`${URL}/${id}`)
      const loaded = data.data
      const available = loaded.columns.filter((column) => column.available).map((column) => column.name)
      setLayout(loaded)
      setMode('edit')
      setClientId(loaded.clientId ? String(loaded.clientId) : '')
      setColumns(keepColumns?.length ? keepColumns : available)
      setReport(null)
      setTab('columns')
      setBusy('')
      if (run && !keepColumns?.length && available.length) await runReport(loaded, available, true)
    } catch (error) {
      notify.error('Layout not opened', { description: errorMessage(error) })
      setBusy('')
    }
  }

  const newLayout = () => {
    setMode('new')
    setLayout(null)
    setClientId('')
    setColumns([])
    setReport(null)
    setTab('columns')
  }

  const pickAgent = (value) => {
    setClientId(value)
    const label = agents.find((option) => option.value === value)?.label
    const existing = label && layoutNames.get(label.trim().toUpperCase())
    if (existing) {
      notify.info('This agent already has a layout', { description: 'It is opened with the columns you picked.' })
      openLayout(existing, { keepColumns: columns })
    }
  }

  const save = async () => {
    if (!columns.length) return notify.warning('Pick at least one column')
    setBusy('save')
    try {
      if (mode === 'new') {
        if (!clientId) return notify.warning('Pick the agent first')
        const { data } = await axiosInstance.post(URL, { clientId: Number(clientId), columns })
        notify.success('Layout saved', { description: agentLabel })
        reloadLayouts()
        setBusy('')
        await openLayout(data.data.id)
      } else {
        await axiosInstance.put(`${URL}/${layout.id}`, { columns })
        notify.success('Layout updated', { description: layout.name })
        reloadLayouts()
        const { data } = await axiosInstance.get(`${URL}/${layout.id}`)
        setLayout(data.data)
      }
    } catch (error) {
      const existing = error.response?.status === 409 && error.response.data?.details?.id
      notify.error('Not saved', { description: errorMessage(error) })
      if (existing) await openLayout(existing, { keepColumns: columns })
    } finally {
      setBusy('')
    }
  }

  const toggleActive = async () => {
    setBusy('active')
    try {
      await axiosInstance.put(`${URL}/${layout.id}`, { active: !layout.active })
      notify.success(layout.active ? 'Layout switched off' : 'Layout switched on', { description: layout.name })
      setLayout((current) => ({ ...current, active: !current.active }))
      reloadLayouts()
    } catch (error) {
      notify.error('Not changed', { description: errorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  const downloadExcel = async () => {
    const limit = closedCount(closedLimit)
    setBusy('excel')
    try {
      const { data } = await axiosInstance.get(`${URL}/${layout.id}/excel`, {
        params: { closedLimit: limit },
        responseType: 'blob',
      })
      saveBlob(data, `${layout.name.replace(/[\\/:*?"<>|]+/g, ' ').trim()}_DSR.xlsx`)
    } catch (error) {
      notify.error('Excel not made', { description: await blobErrorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  const spin = (name, Icon) => (busy === name ? <LoaderCircle className="tw:animate-spin" /> : <Icon />)
  const canRun = columns.length > 0 && (mode === 'edit' || (mode === 'new' && clientId))

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-2 tw:md:flex-row">
      <LayoutList
        layouts={layouts}
        currentId={layout?.id}
        onOpen={(id) => openLayout(id)}
        className={listOpen ? '' : 'tw:max-md:hidden'}
      />

      <section className="tw:flex tw:min-h-0 tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-2">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5">
          <Button className="tw:md:hidden" onClick={() => setListOpen((open) => !open)}>
            <PanelLeft /> Layouts
          </Button>
          {mode === 'new' && (
            <div className="tw:w-72 tw:max-w-full">
              <SearchSelect
                options={agentOptions}
                value={clientId}
                onValueChange={pickAgent}
                placeholder="Pick the agent"
                required
              />
            </div>
          )}
          {mode === 'edit' && layout && (
            <div className="tw:flex tw:min-w-0 tw:items-center tw:gap-1.5">
              <span className="tw:truncate tw:text-[13px] tw:font-semibold tw:text-head">{layout.name}</span>
              {!layout.active && <Badge variant="neutral">Switched off</Badge>}
              {dirty && <Badge variant="warning">Not saved</Badge>}
            </div>
          )}
          <Button onClick={newLayout}>
            <Plus /> New layout
          </Button>
          {mode !== 'idle' && (
            <Button variant="default" onClick={save} disabled={!dirty || !!busy}>
              {spin('save', Save)} {mode === 'new' ? 'Save' : 'Update'}
            </Button>
          )}
          {mode === 'edit' && layout && (
            <IconButton
              icon={busy === 'active' ? LoaderCircle : layout.active ? PowerOff : Power}
              iconClassName={busy === 'active' ? 'tw:animate-spin' : ''}
              label={layout.active ? 'Switch this layout off' : 'Switch this layout on'}
              className={layout.active ? 'tw:text-red-600' : 'tw:text-emerald-600'}
              disabled={!!busy}
              onClick={toggleActive}
            />
          )}
          <div className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
            <Hint text={`Closed shipments to show (1 to ${MAX_CLOSED})`}>
              <label className="tw:flex tw:items-center tw:gap-1 tw:text-[12px] tw:text-muted-foreground">
                Last closed
                <NumberInput
                  decimals={0}
                  value={closedLimit}
                  onValueChange={setClosedLimit}
                  className="tw:w-14"
                  aria-label="Closed shipments to show"
                />
              </label>
            </Hint>
            <Hint text={dirty && mode === 'edit' ? 'Runs with the columns on screen (not saved yet)' : undefined}>
              <Button variant="default" onClick={() => runReport()} disabled={!canRun || !!busy}>
                {spin('run', Play)} Run report
              </Button>
            </Hint>
            <Hint
              text={
                dirty && mode === 'edit'
                  ? 'Excel uses the saved columns'
                  : 'Both sheets: current open and latest closed'
              }
            >
              <Button variant="success" onClick={downloadExcel} disabled={mode !== 'edit' || !layout || !!busy}>
                {spin('excel', FileSpreadsheet)} Excel
              </Button>
            </Hint>
          </div>
        </div>

        {mode === 'idle' ? (
          <div className="tw:flex tw:flex-1 tw:flex-col tw:items-center tw:justify-center tw:gap-1 tw:rounded-lg tw:border tw:border-dashed tw:border-border tw:p-6 tw:text-center tw:text-[13px] tw:text-muted-foreground">
            {busy === 'open' ? (
              <LoaderCircle className="tw:size-5 tw:animate-spin" />
            ) : (
              <>
                <TableProperties className="tw:size-6" />
                <p className="tw:m-0">Pick a saved layout on the left, or press New layout to make one for an agent.</p>
                <p className="tw:m-0 tw:text-[12px]">
                  A layout is the list of columns an agent gets in its DSR report (open shipments + last closed ones).
                </p>
              </>
            )}
          </div>
        ) : (
          <>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="columns">Columns ({columns.length})</TabsTrigger>
                <TabsTrigger value="open" disabled={!report}>
                  Current open ({report ? report.open.total : 0})
                </TabsTrigger>
                <TabsTrigger value="closed" disabled={!report}>
                  Last closed ({report ? report.closed.rows.length : 0})
                </TabsTrigger>
              </TabsList>
            </Tabs>
            {tab === 'columns' && (
              <ReportDesigner catalogue={catalogue} selected={columns} onChange={setColumns} missing={missing} />
            )}
            {tab === 'open' && report && (
              <ResultTable
                key={`open-${report.name}`}
                report={report}
                rows={report.open.rows}
                emptyText="No open shipment for this agent"
                extra={
                  <>
                    {report.open.capped && (
                      <Badge variant="warning">
                        Newest {report.open.rows.length} of {report.open.total}
                      </Badge>
                    )}
                    <MatchHint report={report} />
                  </>
                }
              />
            )}
            {tab === 'closed' && report && (
              <ResultTable
                key={`closed-${report.name}`}
                report={report}
                rows={report.closed.rows}
                emptyText="No closed shipment for this agent"
                extra={<MatchHint report={report} />}
              />
            )}
          </>
        )}
      </section>
    </div>
  )
}
