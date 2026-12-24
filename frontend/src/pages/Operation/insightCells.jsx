import { AlarmClock, CircleCheck, FileWarning } from 'lucide-react'
import { Badge, Hint, Skeleton } from '@/components/ui'
import { cn } from '@/lib/utils'
import { prefetchPartySummary } from './operationApi'
import { BILL_STATE_LABEL, rupees } from './insightFormat'
import { stageOf } from './operationConfig'

// List cells of the job checks: delay alert, missing documents, expense vs bill, the party link.

const PILL =
  'tw:inline-flex tw:items-center tw:gap-1 tw:rounded tw:px-1.5 tw:text-[11px] tw:font-semibold tw:whitespace-nowrap'

/** Badge when the job breaks a delay rule; the tooltip says what it waits for. Handed over = only the expense is late. */
export function DelayBadge({ delay }) {
  if (!delay) return null
  const onlyExpense = delay.code === 'close'
  return (
    <Hint text={delay.text}>
      <span
        className={cn(
          PILL,
          onlyExpense
            ? 'tw:bg-amber-500/12 tw:text-amber-700 tw:dark:text-amber-400'
            : 'tw:bg-red-500/12 tw:text-red-700 tw:dark:text-red-400',
        )}
      >
        <AlarmClock className="tw:size-3" /> {onlyExpense ? `Expense open ${delay.days}d` : `${delay.days}d late`}
      </span>
    </Hint>
  )
}

/** The Status column: where the job is now, the DSR's own text on hover. */
export function StageBadge({ row }) {
  const { label, tone } = stageOf(row)
  const details = [row.status ? `DSR: ${row.status}` : 'No DSR status yet', row.isClosed && 'Expense filling closed']
  return (
    <Hint text={details.filter(Boolean).join(' · ')}>
      <Badge variant={tone} className="tw:max-w-36">
        <span className="tw:truncate">{label}</span>
      </Badge>
    </Hint>
  )
}

/** "N docs missing" (amber, the list in the tooltip) or a green tick when the required documents are there. */
export function DocsCheckCell({ row }) {
  const missing = row.missingDocs || []
  if (!missing.length)
    return (
      <Hint text="All required documents are there">
        <span className="tw:inline-flex">
          <CircleCheck className="tw:size-4 tw:text-emerald-600" aria-label="Documents complete" />
        </span>
      </Hint>
    )
  return (
    <Hint text={`Missing: ${missing.join(', ')}`}>
      <span className={cn(PILL, 'tw:bg-amber-500/15 tw:text-amber-700 tw:dark:text-amber-300')}>
        <FileWarning className="tw:size-3" /> {missing.length} {missing.length === 1 ? 'doc' : 'docs'} missing
      </span>
    </Hint>
  )
}

/** Expense / billed / difference of a row (money: undefined = loading, null = no data). */
export function MoneyCell({ money }) {
  if (money === undefined) return <Skeleton className="tw:h-3.5 tw:w-24" />
  if (!money || (!money.lines && money.billed == null)) return <span className="tw:text-muted-foreground">—</span>
  return (
    <Hint
      text={`Expenses ${rupees(money.expense)} · Billed ${money.billed == null ? '—' : rupees(money.billed)} · Difference ${
        money.difference == null ? '—' : rupees(money.difference)
      }`}
    >
      <span
        className={cn(
          'tw:inline-flex tw:items-center tw:gap-1.5 tw:rounded tw:px-1 tw:text-[12px] tw:tabular-nums',
          money.noBill && 'tw:bg-amber-500/15 tw:text-amber-800 tw:dark:text-amber-300',
        )}
      >
        {rupees(money.expense)}
        <span className="tw:text-muted-foreground">/</span>
        {money.billed == null ? '—' : rupees(money.billed)}
        <span className="tw:text-[10.5px] tw:font-semibold">
          {money.noBill ? 'No bill' : BILL_STATE_LABEL[money.state]}
        </span>
      </span>
    </Hint>
  )
}

/** The importer / exporter name as a link to its party summary (loaded on hover). */
export function PartyCell({ name, onOpen }) {
  if (!name) return null
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onOpen(name)
      }}
      onMouseEnter={() => prefetchPartySummary(name)}
      onFocus={() => prefetchPartySummary(name)}
      title="Party summary: last 90 days"
      className="tw:cursor-pointer tw:border-0 tw:bg-transparent tw:p-0 tw:text-left tw:text-primary tw:underline-offset-2 tw:hover:underline"
    >
      {name}
    </button>
  )
}
