import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpDown,
  ArrowUpFromLine,
  CalendarRange,
  ChartColumn,
  ChartLine,
  ChartPie,
  FileSpreadsheet,
  Globe,
  Hourglass,
  IndianRupee,
  Receipt,
  Wallet,
  ListFilter,
  Package,
  RefreshCw,
  SlidersHorizontal,
  X,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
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
  SearchSelect,
  Segmented,
  SelectBox,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { daysAgo, toDate, today } from '@/utils/dates'
import { exportCsv } from '@/utils/fileDownload'
import { usePagedRows } from '@/pages/Masters/shared'
import { fetchAnalyticsSummary, fetchPendingAgeing, fetchYearlyVolume } from './dashboardApi'

// Dashboard > Analytics (old Reports: Charts, Yearly Volume, Client Volume). Each section loads on its own, in parallel.

// fixed order: Import is always the theme colour, Export always orange (checked for colour-blind separation)
const SERIES = ['var(--primary)', '#f47230', '#257de0', '#f2a600', '#6a4ce2', '#ee7fac']
const OTHER = '#94a3b8'
const TYPE_COLOR = { Import: SERIES[0], Export: SERIES[1] }
const TYPES = ['Both', 'Import', 'Export']
const PRESETS = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MAX_DAYS = 366

const numberFormat = new Intl.NumberFormat('en-IN')
const compactFormat = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
const fmt = (value) => numberFormat.format(Math.round(value || 0))
const shortDate = (ymd) => `${ymd.slice(8, 10)} ${MONTHS[+ymd.slice(5, 7) - 1]}`
const shortName = (name, size = 26) => (name.length > size ? `${name.slice(0, size - 1)}…` : name)

const AXIS = { fontSize: 11, fill: 'var(--muted-foreground)' }
// agent = the first box: an agent (client) or an importer / exporter of its own
const NO_FILTER = { agent: '', client: '', party: '', port: '' }
const FILTER_KEYS = [
  ['client', 'Agent'],
  ['party', 'Importer / exporter'],
  ['port', 'Port'],
]
const THIS_YEAR = new Date().getFullYear()
// the year picker: 1 Jan to today's date of that year (this year: to today)
const YEARS = Array.from({ length: 6 }, (_, back) => String(THIS_YEAR - back))
const yearRange = (year) => {
  const now = today()
  return { from: `${year}-01-01`, to: `${year}${now.slice(4)}` }
}
const yearOf = (range) =>
  YEARS.find((year) => range.from === yearRange(year).from && range.to === yearRange(year).to) || ''

// the names of both lists (Import and Export) once each, busiest first, as search options
function namesOf(split) {
  const counts = new Map()
  for (const row of [...(split?.Import || []), ...(split?.Export || [])])
    counts.set(row.name, (counts.get(row.name) || 0) + row.count)
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ value: name, label: name, hint: `${fmt(count)} jobs` }))
}

/**
 * Client, importer and port filter: a popup in the middle, as every other one on the web. Client is the agent on the job (one forwarder can bring
 * many importers); picking one lists only its importers / exporters in the next box (one alone is picked for you).
 */
function FilterDialog({ open, onOpenChange, value, onApply, options, range }) {
  const [draft, setDraft] = useState(value)
  const [wasOpen, setWasOpen] = useState(open)
  // each opening starts from the filter in use
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setDraft(value)
  }
  // the chosen client's own importers / exporters (the server keeps it, so going back to it is instant)
  const ofClient = useSection(open && draft.client ? `${range.from}|${range.to}|client|${draft.client}` : 'none', () =>
    open && draft.client ? fetchAnalyticsSummary({ ...range, client: draft.client }) : null,
  )
  const clientParties = useMemo(() => namesOf(ofClient.data?.parties), [ofClient.data])
  // the first box: every agent, then every importer / exporter that is not an agent itself
  const agentOptions = useMemo(() => {
    const agents = new Set(options.clients.map((option) => option.value))
    return [
      ...options.clients.map((option) => ({ ...option, hint: `Agent · ${option.hint}` })),
      ...options.parties.filter((option) => !agents.has(option.value)),
    ]
  }, [options])
  // the second box: the agent's importers; an importer of its own (or an agent with none) is itself
  const agentAlone = Boolean(draft.agent) && !draft.client
  const noneUnder = Boolean(draft.client) && !ofClient.loading && !clientParties.length
  const sameName = agentAlone || noneUnder
  const partyOptions = sameName
    ? [{ value: draft.agent, label: draft.agent }]
    : draft.client
      ? clientParties
      : options.parties
  const pickAgent = (agent) => {
    const isAgent = options.clients.some((option) => option.value === agent)
    setDraft((current) => ({
      ...current,
      agent: agent || '',
      client: isAgent ? agent : '',
      party: isAgent ? '' : agent || '',
    }))
  }
  // a client with one importer (a direct client): that one is the importer
  const only = draft.client && !ofClient.loading && clientParties.length === 1 ? clientParties[0].value : ''
  if (only && draft.party !== only) setDraft((current) => ({ ...current, party: only }))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agent, importer and port</DialogTitle>
          <DialogDescription>Every chart shows only these shipments</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="tw:flex tw:flex-col tw:gap-3">
            <FormField label="Agent">
              <SearchSelect
                options={agentOptions}
                value={draft.agent}
                onValueChange={pickAgent}
                placeholder="All · search an agent, importer or exporter"
              />
            </FormField>
            <FormField
              label={
                draft.client && !noneUnder
                  ? `Importer / exporter under this agent${ofClient.loading ? '' : ` (${fmt(clientParties.length)})`}`
                  : 'Importer / exporter'
              }
            >
              <SearchSelect
                options={partyOptions}
                // an importer of its own, or an agent with none under it: the same name
                value={sameName ? draft.agent : draft.party}
                disabled={sameName || (Boolean(draft.client) && ofClient.loading)}
                onValueChange={(party) =>
                  setDraft((current) => ({
                    ...current,
                    party: party || '',
                    // an importer picked with no agent: the agent box shows it too
                    ...(!current.client && { agent: party || '' }),
                  }))
                }
                placeholder={
                  draft.client && ofClient.loading ? 'Loading this agent’s names…' : 'All of them · search a name'
                }
              />
            </FormField>
            <FormField label="Port code">
              <SearchSelect
                options={options.ports}
                value={draft.port}
                allowCustom
                onValueChange={(port) => setDraft((current) => ({ ...current, port: port || '' }))}
                placeholder="All ports · type e.g. INDEL4"
              />
            </FormField>
            <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
              An agent shows all its importers / exporters together; pick one of them to see only that one. An importer
              of its own is picked in both boxes. A port alone lists each party that came there.
            </p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDraft(NO_FILTER)}>
            Reset
          </Button>
          <Button
            variant="default"
            onClick={() => {
              onApply({ ...draft, port: draft.port.trim().toUpperCase() })
              onOpenChange(false)
            }}
          >
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
const GRID = { stroke: 'var(--border)', strokeOpacity: 0.5, strokeDasharray: '3 3' }

function ChartTooltip({ active, payload, label, labelFormat = (value) => value }) {
  if (!active || !payload?.length) return null
  return (
    <div className="tw:rounded-md tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5 tw:text-[12px]">
      {label != null && <div className="tw:mb-0.5 tw:font-semibold tw:text-foreground">{labelFormat(label)}</div>}
      {payload.map((item) => (
        <div key={item.dataKey ?? item.name} className="tw:flex tw:items-center tw:gap-1.5 tw:text-foreground">
          <span className="tw:size-2 tw:rounded-full" style={{ background: item.color || item.payload?.fill }} />
          <span className="tw:text-muted-foreground">{item.name}</span>
          <span className="tw:ml-auto tw:pl-3 tw:font-mono tw:tabular-nums">{fmt(item.value)}</span>
        </div>
      ))}
    </div>
  )
}

// one line per name (recharts wraps long tick text), the full name on hover
function NameTick({ x, y, payload, size }) {
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fontSize={11} fill="var(--foreground)">
      <title>{payload.value}</title>
      {shortName(String(payload.value), size)}
    </text>
  )
}

// the width of a name in the charts' label font, in pixels
let ruler
function textWidth(text) {
  if (!ruler) {
    ruler = document.createElement('canvas').getContext('2d')
    ruler.font = `11px ${getComputedStyle(document.body).fontFamily}`
  }
  return ruler.measureText(text).width
}

/** A party's whole name beside its bar; cut only when the screen is too narrow for it (a phone). */
function PartyTick({ x, y, payload, room }) {
  const name = String(payload.value)
  const width = textWidth(name)
  const size = width > room ? Math.floor((name.length * room) / width) - 1 : name.length
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fontSize={11} fill="var(--foreground)">
      <title>{name}</title>
      {shortName(name, size)}
    </text>
  )
}

const legendText = (value) => <span className="tw:text-[11px] tw:text-muted-foreground">{value}</span>

function ChartCard({ icon: Icon, title, hint, tools, className, children }) {
  return (
    <section
      className={cn('tw:flex tw:min-w-0 tw:flex-col tw:rounded-lg tw:border tw:border-border tw:bg-card', className)}
    >
      <header className="tw:flex tw:min-h-9 tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2.5 tw:py-1">
        <span className="tw:flex tw:size-6 tw:items-center tw:justify-center tw:rounded-md tw:bg-primary/10 tw:text-primary">
          <Icon className="tw:size-3.5" />
        </span>
        <Hint text={hint}>
          <h3 className="tw:text-[13px] tw:font-semibold tw:text-foreground">{title}</h3>
        </Hint>
        <div className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">{tools}</div>
      </header>
      <div className="tw:min-h-0 tw:flex-1 tw:p-2">{children}</div>
    </section>
  )
}

const ChartSkeleton = ({ height }) => <Skeleton className="tw:w-full" style={{ height }} />
const Empty = ({ height, text = 'No shipments in this range' }) => (
  <div className="tw:flex tw:items-center tw:justify-center tw:text-[12px] tw:text-muted-foreground" style={{ height }}>
    {text}
  </div>
)

function Sparkline({ data, dataKey, color }) {
  return (
    <ResponsiveContainer width="100%" height={28}>
      <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={`spark-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={1.5}
          fill={`url(#spark-${dataKey})`}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/** wrap: the value is a name; it is shown whole, on as many lines as it needs. */
function KpiTile({ icon: Icon, label, value, sub, spark, loading, wrap }) {
  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-1 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2.5 tw:pt-2 tw:pb-1">
      <div className="tw:flex tw:items-center tw:gap-1.5 tw:text-[11px] tw:font-semibold tw:text-muted-foreground tw:uppercase">
        <Icon className="tw:size-3.5 tw:text-primary" /> {label}
      </div>
      {loading ? (
        <Skeleton className="tw:h-[22px] tw:w-20" />
      ) : wrap ? (
        <div className="tw:text-[14px] tw:leading-[18px] tw:font-bold tw:break-words tw:text-foreground">{value}</div>
      ) : (
        <Hint text={typeof value === 'string' && value.length > 18 ? value : null}>
          <div className="tw:truncate tw:font-mono tw:text-[20px] tw:leading-6 tw:font-bold tw:text-foreground tw:tabular-nums">
            {value}
          </div>
        </Hint>
      )}
      <div className="tw:truncate tw:text-[11px] tw:text-muted-foreground">{loading ? ' ' : sub}</div>
      {spark || (!wrap && <div className="tw:h-[28px]" />)}
    </div>
  )
}

const rupees = (value) => `₹${compactFormat.format(Math.round(value || 0))}`
const MONEY_KEYS = ['jobs', 'billedJobs', 'billed', 'expenses', 'billedExpenses', 'margin']

// the chosen type's money; "Both" adds Import and Export
function moneyOf(split, type) {
  const total = Object.fromEntries(MONEY_KEYS.map((key) => [key, 0]))
  for (const name of type === 'Both' ? ['Import', 'Export'] : [type])
    for (const key of MONEY_KEYS) total[key] += split?.[name]?.[key] || 0
  return total
}

/** Change against last year: "▲ 12% vs 2025" in green when it went up (red for expenses going up). */
function Change({ now, before, year, upIsGood = true }) {
  if (!before) return <span>{now ? `New vs ${year}` : `Nothing in ${year} either`}</span>
  const change = Math.round(((now - before) / Math.abs(before)) * 100)
  const good = change === 0 ? null : change > 0 === upIsGood
  return (
    <span
      className={cn('tw:font-semibold', good === true && 'tw:text-emerald-600', good === false && 'tw:text-red-600')}
    >
      {change > 0 ? '▲' : change < 0 ? '▼' : '='} {Math.abs(change)}% vs {year}
    </span>
  )
}

/** Business of the chosen jobs: bills, expenses, margin, jobs billed; each against the same days last year. */
function BusinessRow({ data, type, loading }) {
  const now = moneyOf(data?.money, type)
  const before = moneyOf(data?.lastYear, type)
  const year = data?.lastYear?.from?.slice(0, 4) || ''
  const tiles = [
    {
      icon: IndianRupee,
      label: 'Business (billed)',
      value: rupees(now.billed),
      full: now.billed,
      sub: <Change now={now.billed} before={before.billed} year={year} />,
    },
    {
      icon: Wallet,
      label: 'Expenses',
      value: rupees(now.expenses),
      full: now.expenses,
      sub: <Change now={now.expenses} before={before.expenses} year={year} upIsGood={false} />,
    },
    {
      icon: TrendingUp,
      label: now.margin < 0 ? 'Loss on billed jobs' : 'Profit on billed jobs',
      value: rupees(Math.abs(now.margin)),
      full: now.margin,
      tone: now.margin < 0 ? 'tw:text-red-600' : now.margin > 0 ? 'tw:text-emerald-600' : '',
      sub: (
        <span>
          Bill − their expenses · {year}: {before.margin < 0 ? '−' : ''}
          {rupees(Math.abs(before.margin))}
        </span>
      ),
    },
    {
      icon: Receipt,
      label: 'Jobs billed',
      value: `${fmt(now.billedJobs)} / ${fmt(now.jobs)}`,
      sub: <Change now={now.billedJobs} before={before.billedJobs} year={year} />,
    },
  ]
  return (
    <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-4">
      {tiles.map((tile) => (
        <div
          key={tile.label}
          className="tw:flex tw:min-w-0 tw:flex-col tw:gap-0.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2.5 tw:py-2"
        >
          <div className="tw:flex tw:items-center tw:gap-1.5 tw:text-[11px] tw:font-semibold tw:text-muted-foreground tw:uppercase">
            <tile.icon className="tw:size-3.5 tw:text-primary" /> {tile.label}
          </div>
          {loading ? (
            <Skeleton className="tw:h-[22px] tw:w-24" />
          ) : (
            <div
              className={cn(
                'tw:truncate tw:font-mono tw:text-[20px] tw:leading-6 tw:font-bold tw:tabular-nums',
                tile.tone,
              )}
              title={tile.full == null ? undefined : `₹${numberFormat.format(tile.full)}`}
            >
              {tile.value}
            </div>
          )}
          <div className="tw:truncate tw:text-[11px] tw:text-muted-foreground">{loading ? ' ' : tile.sub}</div>
        </div>
      ))}
    </div>
  )
}

// the chosen type's rows; "Both" adds Import and Export of the same name
function pick(split, type) {
  if (!split) return []
  if (type !== 'Both') return split[type]
  const merged = new Map()
  for (const item of [...split.Import, ...split.Export])
    merged.set(item.name, (merged.get(item.name) || 0) + item.count)
  return [...merged].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
}

// the biggest slices, the rest as "Other"
function slices(items, size = 5) {
  const top = items.slice(0, size)
  const rest = items.slice(size).reduce((sum, item) => sum + item.count, 0)
  return rest ? [...top, { name: 'Other', count: rest }] : top
}

function DonutChart({ data, height = 190 }) {
  const total = data.reduce((sum, item) => sum + item.count, 0)
  return (
    <div className="tw:relative">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie
            data={data}
            dataKey="count"
            nameKey="name"
            innerRadius="58%"
            outerRadius="88%"
            paddingAngle={2}
            stroke="var(--card)"
            strokeWidth={2}
            cornerRadius={4}
            cy="45%"
          >
            {data.map((item, index) => (
              <Cell
                key={item.name}
                fill={item.color || (item.name === 'Other' ? OTHER : SERIES[index % SERIES.length])}
              />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
          <Legend iconType="circle" iconSize={8} formatter={legendText} wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
      <div
        className="tw:pointer-events-none tw:absolute tw:inset-x-0 tw:flex tw:flex-col tw:items-center"
        style={{ top: height * 0.45 - 16 }}
      >
        <span className="tw:font-mono tw:text-[16px] tw:leading-5 tw:font-bold tw:text-foreground">
          {compactFormat.format(total)}
        </span>
        <span className="tw:text-[10px] tw:text-muted-foreground">total</span>
      </div>
    </div>
  )
}

// key: a text that changes when the section must load again
function useSection(key, load) {
  const [state, setState] = useState({ data: null, loading: true })
  useEffect(() => {
    let alive = true
    setState((current) => ({ ...current, loading: true }))
    ;(async () => {
      try {
        const data = await load()
        if (alive) setState({ data: data ?? null, loading: false })
      } catch (error) {
        if (!alive) return
        setState({ data: null, loading: false })
        notify.error('Analytics not loaded', { description: errorMessage(error) })
      }
    })()
    return () => {
      alive = false
    }
    // load is a new function each render; key says when it asks for something else
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state
}

function YearlyCard() {
  const [type, setType] = useState('Import')
  const [via, setVia] = useState('Both')
  const [measure, setMeasure] = useState('count')
  const { data, loading } = useSection(`${type}|${via}`, () => fetchYearlyVolume({ type, via }))

  const years = useMemo(
    () =>
      [...new Set((data?.rows || []).map((row) => row.year))]
        .sort((a, b) => b - a)
        .slice(0, 3)
        .reverse(),
    [data],
  )
  const chartRows = useMemo(
    () =>
      MONTHS.map((month, index) => {
        const row = { month }
        for (const year of years) {
          const found = data?.rows.find((item) => item.year === year && item.month === index + 1)
          row[year] = found ? found[measure] : 0
        }
        return row
      }),
    [data, years, measure],
  )
  const measures = [
    { value: 'count', label: 'Shipments' },
    { value: 'packages', label: 'Packages' },
    { value: 'weight', label: 'Weight' },
  ]
  const download = () =>
    exportCsv(
      `yearly-volume-${type}-${via}-${today()}.csv`,
      [
        { header: 'Year', value: (row) => row.year },
        { header: 'Month', value: (row) => MONTHS[row.month - 1] },
        { header: 'Shipments', value: (row) => row.count },
        { header: 'Packages', value: (row) => row.packages },
        { header: 'Weight', value: (row) => row.weight },
        { header: 'Assessable value', value: (row) => row.assessableValue },
        { header: 'Duty', value: (row) => row.duty },
        { header: 'FOB value', value: (row) => row.fobValue },
      ],
      data?.rows || [],
    )

  return (
    <ChartCard
      icon={ChartColumn}
      title="Yearly volume"
      hint="Month by month, last three years (by BE / SB date)"
      className="tw:lg:col-span-2"
      tools={
        <>
          <Segmented options={['Import', 'Export']} value={type} onValueChange={setType} className="tw:w-auto" />
          <Segmented options={['Both', 'Air', 'Sea']} value={via} onValueChange={setVia} className="tw:w-auto" />
          <Segmented options={measures} value={measure} onValueChange={setMeasure} className="tw:w-auto" />
          <IconButton
            icon={FileSpreadsheet}
            label="Excel (every year)"
            variant="outline"
            size="icon-sm"
            disabled={!data?.rows.length}
            onClick={download}
          />
        </>
      }
    >
      {loading && !data ? (
        <ChartSkeleton height={240} />
      ) : !years.length ? (
        <Empty height={240} text="No figures" />
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={chartRows} margin={{ top: 6, right: 6, bottom: 0, left: -8 }} barGap={2}>
            <CartesianGrid vertical={false} {...GRID} />
            <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value) => compactFormat.format(value)}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--primary)', fillOpacity: 0.06 }} />
            <Legend iconType="circle" iconSize={8} formatter={legendText} />
            {years.map((year, index) => (
              <Bar
                key={year}
                dataKey={year}
                name={String(year)}
                fill={[SERIES[2], SERIES[3], SERIES[0]][index + 3 - years.length]}
                radius={[4, 4, 0, 0]}
                maxBarSize={18}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

function PendingCard() {
  const { data, loading } = useSection('pending', fetchPendingAgeing)
  const rows = useMemo(
    () =>
      (data?.igm.buckets || []).map((bucket, index) => ({
        label: bucket.label,
        igm: bucket.count,
        release: data.release.buckets[index]?.count || 0,
      })),
    [data],
  )
  return (
    <ChartCard
      icon={Hourglass}
      title="Pending by age"
      hint="Imports without IGM (filed since Oct 2025) and planning still pending (last 6 months), by days since the BE date"
      tools={
        data && (
          <>
            <Badge variant="info">IGM {fmt(data.igm.total)}</Badge>
            <Badge variant="neutral">Release {fmt(data.release.total)}</Badge>
          </>
        )
      }
    >
      {loading && !data ? (
        <ChartSkeleton height={240} />
      ) : !data ? (
        <Empty height={240} text="Not loaded" />
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={rows} margin={{ top: 6, right: 6, bottom: 0, left: -12 }} barGap={2}>
            <CartesianGrid vertical={false} {...GRID} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={0} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--primary)', fillOpacity: 0.06 }} />
            <Legend iconType="circle" iconSize={8} formatter={legendText} />
            <Bar dataKey="igm" name="IGM pending" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="release" name="Release pending" fill={SERIES[4]} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

function ClientVolumeCard({ parties, totalShipments, loading, range, type }) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ key: 'count', desc: true })
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const rows = parties
      .map((item, index) => ({ ...item, rank: index + 1 }))
      .filter((item) => !needle || item.name.toLowerCase().includes(needle))
    const direction = sort.desc ? -1 : 1
    return rows.sort((a, b) =>
      sort.key === 'name' ? direction * a.name.localeCompare(b.name) : direction * (a.count - b.count),
    )
  }, [parties, query, sort])
  const { pageRows, offset, pager, resetPage } = usePagedRows(shown)
  const share = (row) => (totalShipments ? `${((row.count / totalShipments) * 100).toFixed(1)}%` : '')
  const sortHeader = (key, label) => (
    <button
      type="button"
      className="tw:inline-flex tw:cursor-pointer tw:items-center tw:gap-1"
      onClick={() => setSort((current) => ({ key, desc: current.key === key ? !current.desc : key === 'count' }))}
    >
      {label} <ArrowUpDown className={cn('tw:size-3', sort.key === key ? 'tw:opacity-100' : 'tw:opacity-40')} />
    </button>
  )
  const columns = [
    { key: 'sn', header: 'S.No', cell: (row, index) => offset + index + 1 },
    { key: 'name', header: sortHeader('name', 'Party'), maxWidth: 420 },
    { key: 'count', header: sortHeader('count', 'Shipments'), align: 'right', cell: (row) => fmt(row.count) },
    { key: 'share', header: 'Share', align: 'right', cell: share },
    { key: 'rank', header: 'Rank', align: 'right' },
  ]
  const download = () =>
    exportCsv(
      `client-volume-${type}-${range.from}-to-${range.to}.csv`,
      [
        { header: 'Rank', value: (row) => row.rank },
        { header: 'Party', value: (row) => row.name },
        { header: 'Shipments', value: (row) => row.count },
        { header: 'Share', value: share },
      ],
      shown,
    )
  return (
    <ChartCard
      icon={Users}
      title="Client volume"
      hint="Shipments per party (importer / exporter) in the chosen range"
      className="tw:lg:col-span-3"
      tools={
        <>
          <div className="tw:w-52">
            <Input
              leftIcon={ListFilter}
              placeholder="Filter this page"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                resetPage()
              }}
            />
          </div>
          <Badge variant="info">{fmt(shown.length)} parties</Badge>
          <Button variant="success" onClick={download} disabled={!shown.length}>
            <FileSpreadsheet /> Excel
          </Button>
        </>
      }
    >
      {loading ? (
        <ChartSkeleton height={200} />
      ) : (
        <div className="tw:flex tw:max-h-[420px] tw:flex-col tw:overflow-hidden tw:rounded-md tw:border tw:border-border">
          <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
            <DataTable
              columns={columns}
              rows={pageRows}
              emptyText="No shipments in this range"
              className="tw:whitespace-nowrap"
              containerClassName="tw:h-full tw:max-h-[370px]"
            />
          </div>
          {pager}
        </div>
      )}
    </ChartCard>
  )
}

export default function Analytics() {
  const [range, setRange] = useState(() => ({ from: daysAgo(29), to: today() }))
  const [draft, setDraft] = useState(range)
  const [type, setType] = useState('Both')
  const [reloadKey, setReloadKey] = useState(0)
  const [filter, setFilter] = useState(NO_FILTER)
  const [filterOpen, setFilterOpen] = useState(false)
  const filtered = Boolean(filter.client || filter.party || filter.port)
  const filterCount = FILTER_KEYS.filter(([key]) => filter[key]).length
  const { data, loading } = useSection(
    `${range.from}|${range.to}|${filter.client}|${filter.party}|${filter.port}|${reloadKey}`,
    () => fetchAnalyticsSummary({ ...range, ...filter, refresh: reloadKey > 0 }),
  )
  // the drawer offers every client and port of the range, not only of the chosen one
  const whole = useSection(`${range.from}|${range.to}|all`, () => fetchAnalyticsSummary(range))
  const filterOptions = useMemo(
    () => ({
      clients: namesOf(whole.data?.clients),
      parties: namesOf(whole.data?.parties),
      ports: namesOf(whole.data?.ports),
    }),
    [whole.data],
  )

  const apply = (next) => {
    if (!next.from || !next.to) return notify.warning('Pick both dates')
    if (next.from > next.to) return notify.warning('The "from" date is after the "to" date')
    if ((toDate(next.to) - toDate(next.from)) / 86400000 >= MAX_DAYS) return notify.warning('Pick at most one year')
    setDraft(next)
    setRange(next)
    setReloadKey(0)
  }

  const perDay = useMemo(() => data?.perDay || [], [data])
  // a filter whose jobs are all of the other type (an exporter while on Import): move to that type, once per answer
  const [seen, setSeen] = useState(null)
  if (filtered && data && data !== seen && type !== 'Both') {
    setSeen(data)
    const count = (name) => perDay.reduce((sum, day) => sum + day[name], 0)
    const other = type === 'Import' ? 'Export' : 'Import'
    if (!count(type) && count(other)) setType(other)
  }
  const importTotal = perDay.reduce((sum, day) => sum + day.Import, 0)
  const exportTotal = perDay.reduce((sum, day) => sum + day.Export, 0)
  const total = type === 'Import' ? importTotal : type === 'Export' ? exportTotal : importTotal + exportTotal
  const parties = useMemo(() => pick(data?.parties, type), [data, type])
  // the names' column of the top 25 chart: as wide as the longest name, up to 60% of the chart
  const [partyChartWidth, setPartyChartWidth] = useState(0)
  const longestParty = useMemo(
    () => Math.ceil(Math.max(60, ...parties.slice(0, 25).map((party) => textWidth(party.name)))),
    [parties],
  )
  const nameRoom = partyChartWidth ? Math.min(longestParty, Math.floor(partyChartWidth * 0.6)) : longestParty
  const ports = useMemo(() => pick(data?.ports, type), [data, type])
  const origins = useMemo(() => pick(data?.origins, type).filter((item) => item.name !== 'Not known'), [data, type])
  const shownTypes = type === 'Both' ? ['Import', 'Export'] : [type]
  const dayRows = useMemo(() => perDay.map((day) => ({ ...day, All: day.Import + day.Export })), [perDay])
  const busiest = perDay.length ? Math.max(...dayRows.map((day) => (type === 'Both' ? day.All : day[type]))) : 0
  const sparkKey = type === 'Both' ? 'All' : type
  const busy = loading && !data

  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5">
        <CalendarRange className="tw:size-4 tw:text-primary" />
        <div className="tw:w-32">
          <DateInput value={draft.from} onValueChange={(value) => setDraft((d) => ({ ...d, from: value || '' }))} />
        </div>
        <span className="tw:text-[12px] tw:text-muted-foreground">to</span>
        <div className="tw:w-32">
          <DateInput value={draft.to} onValueChange={(value) => setDraft((d) => ({ ...d, to: value || '' }))} />
        </div>
        <Button variant="default" onClick={() => apply(draft)} disabled={loading}>
          Show
        </Button>
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-1">
          {PRESETS.map((preset) => (
            <Button
              key={preset.days}
              variant={range.from === daysAgo(preset.days - 1) && range.to === today() ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => apply({ from: daysAgo(preset.days - 1), to: today() })}
            >
              {preset.label}
            </Button>
          ))}
          <SelectBox
            options={YEARS.map((year) => ({ value: year, label: `Year ${year}` }))}
            value={yearOf(range)}
            onValueChange={(year) => year && apply(yearRange(year))}
            placeholder="Year"
            size="sm"
            className="tw:w-28"
          />
        </div>
        <div className="tw:ml-auto tw:flex tw:items-center tw:gap-1.5">
          <Button variant={filtered ? 'default' : 'outline'} onClick={() => setFilterOpen(true)}>
            <SlidersHorizontal /> Agent / importer / port
            {filtered && <span className="tw:rounded-full tw:bg-white/25 tw:px-1.5 tw:text-[10px]">{filterCount}</span>}
          </Button>
          <Segmented options={TYPES} value={type} onValueChange={setType} className="tw:w-auto" />
          <IconButton
            icon={RefreshCw}
            label="Read the figures again"
            variant="outline"
            iconClassName={loading ? 'tw:animate-spin' : ''}
            disabled={loading}
            onClick={() => {
              clearApiCache()
              setReloadKey((key) => key + 1)
            }}
          />
        </div>
      </div>

      {filtered && (
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5 tw:text-[12px]">
          <span className="tw:text-muted-foreground">Showing only</span>
          {FILTER_KEYS.filter(([key]) => filter[key]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              // the importer belongs to the client: taking the client off takes it off too
              onClick={() =>
                setFilter((current) => ({
                  ...current,
                  [key]: '',
                  ...(key === 'client' && { party: '', agent: '' }),
                  ...(key === 'party' && !current.client && { agent: '' }),
                }))
              }
              className="tw:inline-flex tw:max-w-full tw:cursor-pointer tw:items-center tw:gap-1 tw:rounded-full tw:border tw:border-primary/40 tw:bg-primary/10 tw:px-2 tw:py-0.5 tw:hover:bg-primary/20"
              title={`Remove the ${label.toLowerCase()} filter`}
            >
              <span className="tw:text-muted-foreground">{label}:</span>
              <span className="tw:truncate tw:font-semibold">{filter[key]}</span>
              <X className="tw:size-3" />
            </button>
          ))}
          <Button variant="ghost" size="sm" onClick={() => setFilter(NO_FILTER)}>
            Clear
          </Button>
        </div>
      )}
      <FilterDialog
        open={filterOpen}
        onOpenChange={setFilterOpen}
        value={filter}
        onApply={setFilter}
        options={filterOptions}
        range={range}
      />

      <BusinessRow data={data} type={type} loading={busy} />

      <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-3 tw:xl:grid-cols-5">
        <KpiTile
          icon={Package}
          label="Shipments"
          value={fmt(total)}
          sub={`${shortDate(range.from)} - ${shortDate(range.to)}`}
          loading={busy}
          spark={data && <Sparkline data={dayRows} dataKey={sparkKey} color={SERIES[0]} />}
        />
        <KpiTile
          icon={ArrowDownToLine}
          label="Import"
          value={fmt(importTotal)}
          sub={total ? `${Math.round((importTotal / (importTotal + exportTotal || 1)) * 100)}% of all` : ''}
          loading={busy}
          spark={data && <Sparkline data={dayRows} dataKey="Import" color={TYPE_COLOR.Import} />}
        />
        <KpiTile
          icon={ArrowUpFromLine}
          label="Export"
          value={fmt(exportTotal)}
          sub={total ? `${Math.round((exportTotal / (importTotal + exportTotal || 1)) * 100)}% of all` : ''}
          loading={busy}
          spark={data && <Sparkline data={dayRows} dataKey="Export" color={TYPE_COLOR.Export} />}
        />
        <KpiTile
          icon={TrendingUp}
          label="Average a day"
          value={perDay.length ? fmt(total / perDay.length) : '0'}
          sub={`Busiest day ${fmt(busiest)}`}
          loading={busy}
        />
        <KpiTile
          icon={Trophy}
          label="Top party"
          value={parties[0]?.name || '-'}
          wrap
          sub={parties[0] ? `${fmt(parties[0].count)} shipments · ${fmt(parties.length)} parties` : ''}
          loading={busy}
        />
      </div>

      <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:lg:grid-cols-3">
        <ChartCard icon={ChartLine} title="Shipments per day" hint="By BE / SB date" className="tw:lg:col-span-2">
          {busy ? (
            <ChartSkeleton height={230} />
          ) : !total ? (
            <Empty height={230} />
          ) : (
            <ResponsiveContainer width="100%" height={230}>
              <AreaChart data={dayRows} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
                <defs>
                  {shownTypes.map((name) => (
                    <linearGradient key={name} id={`area-${name}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={TYPE_COLOR[name]} stopOpacity={0.3} />
                      <stop offset="100%" stopColor={TYPE_COLOR[name]} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid vertical={false} {...GRID} />
                <XAxis
                  dataKey="date"
                  tick={AXIS}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={shortDate}
                  minTickGap={24}
                />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  content={<ChartTooltip labelFormat={shortDate} />}
                  cursor={{ stroke: 'var(--muted-foreground)', strokeDasharray: '3 3' }}
                />
                {shownTypes.length > 1 && <Legend iconType="circle" iconSize={8} formatter={legendText} />}
                {shownTypes.map((name) => (
                  <Area
                    key={name}
                    type="monotone"
                    dataKey={name}
                    name={name}
                    stroke={TYPE_COLOR[name]}
                    strokeWidth={2}
                    fill={`url(#area-${name})`}
                    activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard icon={ChartPie} title="Import and export" hint="Share of shipments in the range">
          {busy ? (
            <ChartSkeleton height={230} />
          ) : !importTotal && !exportTotal ? (
            <Empty height={230} />
          ) : (
            <DonutChart
              height={230}
              data={[
                { name: 'Import', count: importTotal, color: TYPE_COLOR.Import },
                { name: 'Export', count: exportTotal, color: TYPE_COLOR.Export },
              ]}
            />
          )}
        </ChartCard>

        <ChartCard
          icon={Trophy}
          title={filter.port && !filter.party ? `Clients at ${filter.port} (top 25)` : 'Top 25 parties'}
          hint={
            filter.port && !filter.party
              ? `How many times each client came to ${filter.port} in the range`
              : 'Parties with the most shipments in the range'
          }
          className="tw:lg:col-span-2 tw:lg:row-span-2"
        >
          {busy ? (
            <ChartSkeleton height={480} />
          ) : !parties.length ? (
            <Empty height={480} />
          ) : (
            <ResponsiveContainer
              width="100%"
              onResize={(width) => setPartyChartWidth(width)}
              height={Math.max(160, Math.min(25, parties.length) * 19 + 20)}
            >
              <BarChart
                data={parties.slice(0, 25)}
                layout="vertical"
                margin={{ top: 0, right: 36, bottom: 0, left: 0 }}
                barCategoryGap={3}
              >
                <defs>
                  <linearGradient id="party-bar" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.95} />
                  </linearGradient>
                </defs>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={nameRoom + 12}
                  tick={<PartyTick room={nameRoom} />}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--primary)', fillOpacity: 0.06 }} />
                <Bar
                  dataKey="count"
                  name="Shipments"
                  fill="url(#party-bar)"
                  radius={[0, 4, 4, 0]}
                  label={{ position: 'right', fontSize: 11, fill: 'var(--muted-foreground)' }}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          icon={ChartPie}
          title={filter.party ? 'Ports this client used' : 'Ports'}
          hint="Share of shipments by port (location / branch)"
        >
          {busy ? (
            <ChartSkeleton height={220} />
          ) : !ports.length ? (
            <Empty height={220} />
          ) : (
            <DonutChart data={slices(ports)} height={220} />
          )}
        </ChartCard>

        <ChartCard icon={Globe} title="Countries of origin" hint="Top 8 countries the goods came from">
          {busy ? (
            <ChartSkeleton height={220} />
          ) : !origins.length ? (
            <Empty height={220} text="No country in this range" />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={origins.slice(0, 8)}
                layout="vertical"
                margin={{ top: 0, right: 34, bottom: 0, left: 0 }}
                barCategoryGap={4}
              >
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={112}
                  tick={<NameTick size={15} />}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--primary)', fillOpacity: 0.06 }} />
                <Bar
                  dataKey="count"
                  name="Shipments"
                  fill={SERIES[2]}
                  radius={[0, 4, 4, 0]}
                  label={{ position: 'right', fontSize: 11, fill: 'var(--muted-foreground)' }}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* these two are for the whole office: the client / port filter does not reach them */}
        {!filtered && <YearlyCard />}
        {!filtered && <PendingCard />}

        <ClientVolumeCard parties={parties} totalShipments={total} loading={busy} range={range} type={type} />
      </div>
    </div>
  )
}
