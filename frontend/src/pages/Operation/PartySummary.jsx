import { useEffect, useState } from 'react'
import { AlarmClock, FileWarning } from 'lucide-react'
import {
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Skeleton,
  Table,
} from '@/components/ui'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/utils/axiosInstance'
import { fetchPartySummary, prefetchJobSummary } from './operationApi'
import { rupees } from './insightFormat'

const TYPE_LABEL = { import: 'Import', export: 'Export' }
const COUNT_COLUMNS = [
  ['jobs', 'Jobs'],
  ['open', 'Open'],
  ['closed', 'Closed'],
  ['delayed', 'Delayed'],
  ['docsMissing', 'Docs missing'],
]

/**
 * Party summary: the last 90 days of one importer / exporter (one call). onOpenJob({ recordType, id, beNo }) opens a
 * job of the last 10 in the tracker.
 */
export default function PartySummary({ name, onClose, onOpenJob }) {
  // the answer for one party name; another party's answer shows as loading
  const [answer, setAnswer] = useState({ name: null, data: null, error: '' })
  const data = answer.name === name ? answer.data : null
  const error = answer.name === name ? answer.error : ''

  useEffect(() => {
    if (!name) return undefined
    let live = true
    const load = async () => {
      try {
        const summary = await fetchPartySummary(name)
        if (live) setAnswer({ name, data: summary, error: '' })
      } catch (failure) {
        if (live) setAnswer({ name, data: null, error: errorMessage(failure) })
      }
    }
    load()
    return () => {
      live = false
    }
  }, [name])

  const types = data ? Object.keys(data.counts) : []
  return (
    <Dialog open={Boolean(name)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>Last 90 days{data ? ` (from ${data.from})` : ''}</DialogDescription>
        </DialogHeader>
        <div className="tw:flex tw:flex-col tw:gap-3 tw:overflow-y-auto tw:p-3">
          {error && <p className="tw:m-0 tw:text-[12px] tw:text-destructive">{error}</p>}
          {!data && !error && (
            <>
              <Skeleton className="tw:h-16" />
              <Skeleton className="tw:h-48" />
            </>
          )}
          {data && (
            <>
              <Table containerClassName="tw:shrink-0">
                <thead>
                  <tr className="tw:border-b tw:border-border tw:text-muted-foreground">
                    <th className="tw:py-1 tw:text-left tw:font-medium">Type</th>
                    {COUNT_COLUMNS.map(([key, label]) => (
                      <th key={key} className="tw:py-1 tw:text-right tw:font-medium">
                        {label}
                      </th>
                    ))}
                    {data.money && <th className="tw:py-1 tw:text-right tw:font-medium">Expenses / billed</th>}
                  </tr>
                </thead>
                <tbody>
                  {types.map((type) => (
                    <tr key={type} className="tw:border-b tw:border-border">
                      <td className="tw:py-1 tw:font-semibold">{TYPE_LABEL[type]}</td>
                      {COUNT_COLUMNS.map(([key]) => (
                        <td
                          key={key}
                          className={cn(
                            'tw:py-1 tw:text-right tw:tabular-nums',
                            key === 'delayed' && data.counts[type][key] > 0 && 'tw:text-red-600',
                            key === 'docsMissing' && data.counts[type][key] > 0 && 'tw:text-amber-700',
                          )}
                        >
                          {data.counts[type][key].toLocaleString('en-IN')}
                        </td>
                      ))}
                      {data.money && (
                        <td className="tw:py-1 tw:text-right tw:tabular-nums">
                          {data.money[type]
                            ? `${rupees(data.money[type].expense)} / ${rupees(data.money[type].billed)}`
                            : '—'}
                          {data.money[type]?.noBill > 0 && (
                            <Badge variant="warning" className="tw:ml-1">
                              {data.money[type].noBill} not billed
                            </Badge>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </Table>

              <div>
                <h3 className="tw:m-0 tw:mb-1 tw:text-[11px] tw:font-semibold tw:text-muted-foreground tw:uppercase">
                  Last {data.lastJobs.length} jobs
                </h3>
                {data.lastJobs.length ? (
                  <ul className="tw:m-0 tw:list-none tw:p-0">
                    {data.lastJobs.map((job) => (
                      <li key={`${job.recordType}-${job.id}`}>
                        <button
                          type="button"
                          onClick={() => onOpenJob(job)}
                          onMouseEnter={() => prefetchJobSummary(job.recordType, job.id)}
                          onFocus={() => prefetchJobSummary(job.recordType, job.id)}
                          className="tw:flex tw:h-7 tw:w-full tw:cursor-pointer tw:items-center tw:gap-2 tw:rounded tw:border-0 tw:bg-transparent tw:px-1.5 tw:text-left tw:text-[12px] tw:hover:bg-muted"
                        >
                          <Badge variant={job.recordType === 'import' ? 'info' : 'neutral'}>
                            {TYPE_LABEL[job.recordType]}
                          </Badge>
                          <span className="tw:w-20 tw:font-semibold">{job.beNo || '—'}</span>
                          <span className="tw:w-20 tw:shrink-0 tw:whitespace-nowrap tw:text-muted-foreground">
                            {job.beDate}
                          </span>
                          <span className="tw:w-16 tw:truncate tw:text-muted-foreground tw:max-md:hidden">
                            {job.portCode}
                          </span>
                          <span className="tw:flex tw:flex-1 tw:items-center tw:justify-end tw:gap-1">
                            {job.delay && (
                              <span
                                title={job.delay.text}
                                className="tw:inline-flex tw:items-center tw:gap-0.5 tw:text-red-600"
                              >
                                <AlarmClock className="tw:size-3" /> {job.delay.days}d
                              </span>
                            )}
                            {job.missingDocs?.length > 0 && (
                              <span
                                title={`Missing: ${job.missingDocs.join(', ')}`}
                                className="tw:inline-flex tw:items-center tw:gap-0.5 tw:text-amber-700"
                              >
                                <FileWarning className="tw:size-3" /> {job.missingDocs.length}
                              </span>
                            )}
                            <Badge variant={job.isClosed ? 'success' : 'outline'}>
                              {job.isClosed ? 'Closed' : 'Open'}
                            </Badge>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">No jobs in the last 90 days.</p>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
