import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlarmClock,
  AlignLeft,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleDashed,
  FileWarning,
  History,
  MessagesSquare,
  Receipt,
  Settings,
  X,
} from 'lucide-react'
import { Badge, Button, Hint, IconButton, Skeleton } from '@/components/ui'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/utils/axiosInstance'
import { preloadFilling } from '@/pages/Expense/preloadFilling'
import { fetchJobSummary, prefetchPartySummary } from './operationApi'
import { DocsCell } from './rowCells'
import { BILL_STATE_LABEL, rupees } from './insightFormat'

const Section = ({ title, children, right }) => (
  <section className="tw:border-b tw:border-border tw:px-3 tw:py-2">
    <div className="tw:mb-1.5 tw:flex tw:items-center tw:justify-between">
      <h3 className="tw:m-0 tw:text-[11px] tw:font-semibold tw:tracking-wide tw:text-muted-foreground tw:uppercase">
        {title}
      </h3>
      {right}
    </div>
    {children}
  </section>
)

function Timeline({ steps }) {
  return (
    <ol className="tw:m-0 tw:list-none tw:p-0">
      {steps.map((step, index) => {
        const next = steps[index + 1]
        return (
          <li key={step.key} className="tw:relative tw:flex tw:gap-2 tw:pb-2 tw:last:pb-0">
            {next && (
              <span
                className={cn(
                  'tw:absolute tw:top-4 tw:bottom-0 tw:left-[7px] tw:w-px',
                  next.done ? 'tw:bg-emerald-500/60' : 'tw:bg-border',
                )}
              />
            )}
            {step.done ? (
              <CircleCheck className="tw:relative tw:size-4 tw:shrink-0 tw:bg-card tw:text-emerald-600" />
            ) : (
              <CircleDashed className="tw:relative tw:size-4 tw:shrink-0 tw:bg-card tw:text-muted-foreground" />
            )}
            <div className="tw:flex tw:min-w-0 tw:flex-1 tw:items-baseline tw:justify-between tw:gap-2">
              <span className={cn('tw:text-[12.5px]', step.done ? 'tw:font-medium' : 'tw:text-muted-foreground')}>
                {step.label}
              </span>
              <span className="tw:shrink-0 tw:text-[12px] tw:tabular-nums">
                {step.gapDays != null && (
                  <span className="tw:mr-1.5 tw:text-[11px] tw:text-muted-foreground">
                    +{step.gapDays} {step.gapDays === 1 ? 'day' : 'days'}
                  </span>
                )}
                {step.date || (step.done ? 'Done' : '—')}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

const Fact = ({ label, children }) => (
  <div className="tw:flex tw:justify-between tw:gap-2 tw:text-[12px]">
    <span className="tw:text-muted-foreground">{label}</span>
    <span className="tw:text-right tw:font-medium">{children}</span>
  </div>
)

/**
 * The job tracker: a panel on the right (the list stays usable). target: { recordType, id, row? }; the row of the list
 * shows the header at once while the summary loads. ↑ / ↓ move to the previous / next row, Esc or a click outside closes.
 */
export default function JobDrawer({ target, numberLabel, onClose, onAction, onStep, canStep, onParty }) {
  // the answer for one job: { key, summary, error }; while another job's answer is kept, this one shows as loading
  const [answer, setAnswer] = useState({ key: null, summary: null, error: '' })
  const panelRef = useRef(null)
  const recordType = target?.recordType
  const id = target?.id
  const key = id ? `${recordType}-${id}` : null
  const summary = answer.key === key ? answer.summary : null
  const error = answer.key === key ? answer.error : ''

  useEffect(() => {
    if (!id) return undefined
    let live = true
    const load = async () => {
      try {
        const data = await fetchJobSummary(recordType, id)
        if (live) setAnswer({ key: `${recordType}-${id}`, summary: data, error: '' })
      } catch (failure) {
        if (live) setAnswer({ key: `${recordType}-${id}`, summary: null, error: errorMessage(failure) })
      }
    }
    load()
    return () => {
      live = false
    }
  }, [recordType, id])

  // Esc closes, ↑ / ↓ step through the list; not while a popup is open or the user types
  useEffect(() => {
    if (!id) return undefined
    const dialogOpen = () => document.querySelector('[role="dialog"][data-state="open"]')
    const onKey = (event) => {
      if (dialogOpen()) return
      const typing = event.target.closest?.('input, textarea, select, [contenteditable="true"]')
      if (event.key === 'Escape') onClose()
      else if (!typing && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault()
        onStep(event.key === 'ArrowDown' ? 1 : -1)
      }
    }
    const onPointer = (event) => {
      if (dialogOpen()) return
      const inside =
        panelRef.current?.contains(event.target) ||
        event.target.closest?.('tbody tr, [data-radix-popper-content-wrapper], [role="dialog"], [data-sonner-toaster]')
      if (!inside) onClose()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
    }
  }, [id, onClose, onStep])

  if (!target) return null
  const job = summary?.job || target.row
  const row = summary?.job ? { ...target.row, ...summary.job } : target.row

  return (
    <aside
      ref={panelRef}
      aria-label="Job tracker"
      className="tw:fixed tw:inset-y-0 tw:right-0 tw:z-[2000] tw:flex tw:w-full tw:flex-col tw:border-l tw:border-border tw:bg-card tw:sm:w-[420px] tw:animate-in tw:slide-in-from-right-4 tw:fade-in-0 tw:duration-150"
    >
      <header className="tw:flex tw:items-start tw:gap-2 tw:border-b tw:border-border tw:px-3 tw:py-2">
        <div className="tw:min-w-0 tw:flex-1">
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
            <span className="tw:text-[14px] tw:font-bold">
              {numberLabel} {job?.beNo || '—'}
            </span>
            <span className="tw:text-[12px] tw:text-muted-foreground">{job?.beDate || ''}</span>
            {summary?.job.mode && <Badge variant="info">{summary.job.mode}</Badge>}
            {job?.isClosed && <Badge variant="success">Closed</Badge>}
          </div>
          <div className="tw:truncate tw:text-[12px] tw:text-muted-foreground">
            Job {job?.jobId || '—'} · Docket {job?.docketNo || '—'} · Port {job?.portCode || '—'}
          </div>
          {job?.partyName && (
            <Hint text="Party summary: last 90 days">
              <button
                type="button"
                onClick={() => onParty(job.partyName)}
                onMouseEnter={() => prefetchPartySummary(job.partyName)}
                onFocus={() => prefetchPartySummary(job.partyName)}
                className="tw:max-w-full tw:cursor-pointer tw:truncate tw:border-0 tw:bg-transparent tw:p-0 tw:text-left tw:text-[12.5px] tw:font-semibold tw:text-primary tw:hover:underline"
              >
                {job.partyName}
              </button>
            </Hint>
          )}
        </div>
        <div className="tw:flex tw:shrink-0 tw:items-center">
          <IconButton
            icon={ChevronUp}
            label={canStep(-1) ? 'Previous row (↑)' : 'This is the first row'}
            size="icon-sm"
            disabled={!canStep(-1)}
            onClick={() => onStep(-1)}
          />
          <IconButton
            icon={ChevronDown}
            label={canStep(1) ? 'Next row (↓)' : 'This is the last row'}
            size="icon-sm"
            disabled={!canStep(1)}
            onClick={() => onStep(1)}
          />
          <IconButton icon={X} label="Close (Esc)" size="icon-sm" onClick={onClose} />
        </div>
      </header>

      <div className="tw:flex tw:flex-wrap tw:gap-1 tw:border-b tw:border-border tw:px-3 tw:py-1.5">
        {row && (
          <>
            <DocsCell row={row} recordType={recordType} />
            <Button size="sm" onClick={() => onAction('status', row)}>
              <History /> Status history
            </Button>
            <Button size="sm" onClick={() => onAction('details', row)}>
              <Settings /> Details
            </Button>
            <Button size="sm" onClick={() => onAction('conversation', row)}>
              <MessagesSquare /> Conversation
            </Button>
            <Button size="sm" asChild>
              <Link
                to={`/expense-filling?type=${recordType}&id=${row.id}`}
                onMouseEnter={() => preloadFilling(recordType, row.id)}
                onFocus={() => preloadFilling(recordType, row.id)}
              >
                <Receipt /> Expense
              </Link>
            </Button>
          </>
        )}
      </div>

      <div className="tw:min-h-0 tw:flex-1 tw:overflow-y-auto">
        {error && <p className="tw:m-3 tw:text-[12px] tw:text-destructive">{error}</p>}
        {!summary && !error && (
          <div className="tw:flex tw:flex-col tw:gap-2 tw:p-3">
            <Skeleton className="tw:h-32" />
            <Skeleton className="tw:h-16" />
            <Skeleton className="tw:h-20" />
          </div>
        )}
        {summary && (
          <>
            {summary.delay && (
              <div className="tw:m-3 tw:mb-0 tw:flex tw:items-center tw:gap-1.5 tw:rounded-md tw:border tw:border-destructive/30 tw:bg-destructive/10 tw:px-2 tw:py-1.5 tw:text-[12px] tw:text-destructive">
                <AlarmClock className="tw:size-4 tw:shrink-0" /> {summary.delay.text}
              </div>
            )}
            <Section title="Milestones">
              <Timeline steps={summary.timeline} />
            </Section>
            <Section title="Daily status (DSR)">
              {summary.dsr ? (
                <div className="tw:flex tw:flex-col tw:gap-0.5">
                  <p className="tw:m-0 tw:text-[12.5px] tw:font-medium">{summary.dsr.status || 'No status yet'}</p>
                  {summary.dsr.lastUpdate && (
                    <p className="tw:m-0 tw:text-[11.5px] tw:text-muted-foreground">{summary.dsr.lastUpdate}</p>
                  )}
                  <Fact label="Planning">{summary.dsr.planningStatus || '—'}</Fact>
                  <Fact label="DSR user">{summary.dsr.by || '—'}</Fact>
                </div>
              ) : (
                <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">No DSR entry for this job yet.</p>
              )}
            </Section>
            <Section
              title="Documents"
              right={
                summary.documents.missing.length ? (
                  <Badge variant="warning">{summary.documents.missing.length} missing</Badge>
                ) : (
                  <Badge variant="success">Complete</Badge>
                )
              }
            >
              <ul className="tw:m-0 tw:grid tw:list-none tw:grid-cols-2 tw:gap-x-3 tw:gap-y-0.5 tw:p-0">
                {summary.documents.items.map(({ key, label, state, hint }) => (
                  <li key={key} title={hint || undefined} className="tw:flex tw:items-center tw:gap-1 tw:text-[12px]">
                    {state === 'missing' ? (
                      <FileWarning className="tw:size-3.5 tw:text-amber-600" />
                    ) : state === 'later' ? (
                      <CircleDashed className="tw:size-3.5 tw:text-muted-foreground" />
                    ) : (
                      <CircleCheck className="tw:size-3.5 tw:text-emerald-600" />
                    )}
                    <span
                      className={
                        state === 'missing'
                          ? 'tw:text-amber-700 tw:dark:text-amber-400'
                          : state === 'later'
                            ? 'tw:text-muted-foreground'
                            : ''
                      }
                    >
                      {label}
                      {state === 'later' && <span className="tw:text-[10px]"> · not yet</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {summary.documents.uploaded.length > 0 && (
                <div className="tw:mt-1.5 tw:flex tw:flex-wrap tw:gap-1">
                  {summary.documents.uploaded.map((type) => (
                    <Badge key={type.key} variant={type.count ? 'info' : 'neutral'}>
                      {type.label}: {type.count}
                    </Badge>
                  ))}
                </div>
              )}
              <p className="tw:m-0 tw:mt-1 tw:text-[11px] tw:text-muted-foreground">
                {summary.documents.uploadedTotal} uploaded file(s); the type is read from the file name.
              </p>
            </Section>
            {summary.money !== undefined && (
              <Section title="Expense and bill">
                {summary.money ? (
                  <div className="tw:flex tw:flex-col tw:gap-0.5">
                    <Fact label={`Expenses (${summary.money.lines} lines)`}>{rupees(summary.money.expense)}</Fact>
                    <Fact label={`Billed${summary.money.billNo ? ` (${summary.money.billNo})` : ''}`}>
                      {summary.money.billed == null ? '—' : rupees(summary.money.billed)}
                    </Fact>
                    <Fact label="Difference">
                      {summary.money.difference == null ? '—' : rupees(summary.money.difference)}
                    </Fact>
                    <Fact label="Bill">
                      <Badge variant={summary.money.noBill ? 'warning' : 'outline'}>
                        {summary.money.noBill ? 'Expenses, no bill' : BILL_STATE_LABEL[summary.money.state]}
                      </Badge>
                    </Fact>
                  </div>
                ) : (
                  <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">No expenses filled yet.</p>
                )}
              </Section>
            )}
            <Section title="Shipment">
              <div className="tw:flex tw:flex-col tw:gap-0.5">
                <Fact label="MAWB / HAWB">
                  {summary.job.mawbNo || '—'} / {summary.job.hawbNo || '—'}
                </Fact>
                {summary.job.airline && <Fact label="Airline">{summary.job.airline}</Fact>}
                <Fact label="Packages / weight">
                  {summary.job.packages || '—'} / {summary.job.weight || '—'}
                </Fact>
                {summary.job.containerNo && <Fact label="Containers">{summary.job.containerNo}</Fact>}
                <Fact label="Location">{summary.job.currentLocation || '—'}</Fact>
              </div>
            </Section>
            <p className="tw:m-0 tw:flex tw:items-center tw:gap-1 tw:px-3 tw:py-2 tw:text-[11px] tw:text-muted-foreground">
              <AlignLeft className="tw:size-3" /> ↑ / ↓ move to the previous / next row, Esc closes.
            </p>
          </>
        )}
      </div>
    </aside>
  )
}
