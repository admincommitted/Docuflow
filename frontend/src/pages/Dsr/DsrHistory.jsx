import { useEffect, useRef, useState } from 'react'
import { Timer } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import { dmy } from './dsrList'

/** GET /dsr/:id/history (null while loading; onFail when it cannot be read). */
export function useDsrHistory(id, onFail) {
  const [data, setData] = useState(null)
  useEffect(() => {
    if (!id) return undefined
    let live = true
    const load = async () => {
      setData(null)
      try {
        const { data: answer } = await axiosInstance.get(`/dsr/${id}/history`)
        if (live) setData(answer.data)
      } catch (error) {
        notify.error('DSR history not loaded', { description: errorMessage(error) })
        if (live) onFail?.()
      }
    }
    load()
    return () => {
      live = false
    }
  }, [id, onFail])
  return data
}

/** Job / importer / BE (or SB) facts above the history; the labels follow the record type. */
export function DsrFacts({ data }) {
  const exporting = data?.recordType === 'Export'
  const facts = [
    ['Job Id', data?.jobId],
    [exporting ? 'Exporter' : 'Importer', data?.importer],
    [exporting ? 'SB No' : 'BE No', data?.boeNo],
    [exporting ? 'SB date' : 'BE date', dmy(data?.boeDate)],
    ['Record type', data?.recordType],
  ]
  return (
    <div className="tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-1 tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:px-2 tw:py-1.5 tw:sm:grid-cols-5">
      {facts.map(([label, value]) => (
        <div key={label} className="tw:min-w-0">
          <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">{label}</p>
          <p className="tw:m-0 tw:truncate tw:text-[12px] tw:font-semibold" title={value || ''}>
            {value || '-'}
          </p>
        </div>
      ))}
    </div>
  )
}

/** The status history as numbered steps, oldest first; it scrolls to the newest (bottom). */
export function DsrHistory({ data, className }) {
  const boxRef = useRef(null)
  const entries = data?.entries
  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }, [entries])

  return (
    <div className={className}>
      <div
        ref={boxRef}
        className="tw:max-h-[50vh] tw:min-h-24 tw:overflow-y-auto tw:rounded-md tw:border tw:border-border"
      >
        {!data && (
          <div className="tw:flex tw:flex-col tw:gap-1.5 tw:p-2">
            <Skeleton className="tw:h-8" />
            <Skeleton className="tw:h-8" />
            <Skeleton className="tw:h-8" />
          </div>
        )}
        {data && !entries.length && (
          <p className="tw:m-0 tw:p-2 tw:text-[12px] tw:text-muted-foreground">No status saved yet</p>
        )}
        {entries?.length > 0 && (
          <ol className="tw:m-0 tw:list-none tw:p-0">
            {entries.map((entry, index) => (
              <li
                key={index}
                className="tw:flex tw:gap-2 tw:border-b tw:border-table-line tw:px-2 tw:py-1.5 tw:last:border-b-0"
              >
                <span className="tw:flex tw:size-5 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-full tw:bg-primary/10 tw:text-[10px] tw:font-bold tw:text-primary">
                  {index + 1}
                </span>
                <span className="tw:min-w-0 tw:flex-1">
                  <span className="tw:block tw:text-[12px] tw:leading-snug tw:[overflow-wrap:anywhere]">
                    {entry.text}
                  </span>
                  {(entry.by || entry.at) && (
                    <span className="tw:block tw:text-[11px] tw:text-muted-foreground">
                      {[entry.by, entry.at].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
      {data?.durationText && (
        <p className="tw:m-0 tw:mt-1.5 tw:flex tw:items-center tw:gap-1.5 tw:rounded-md tw:border tw:border-warning/30 tw:bg-warning/10 tw:px-2 tw:py-1 tw:text-[12px] tw:font-semibold tw:text-warning">
          <Timer className="tw:size-3.5 tw:shrink-0" />
          {data.durationText}
        </p>
      )}
    </div>
  )
}

/** Read-only history popup (Close DSR tab). */
export function DsrHistoryDialog({ id, onClose }) {
  const data = useDsrHistory(id, onClose)
  return (
    <Dialog open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Status history{data?.jobId ? ` · Job ${data.jobId}` : ''}</DialogTitle>
          <DialogDescription>{data ? (data.isOpen ? 'Open DSR' : 'Closed DSR') : 'Loading...'}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <DsrFacts data={data} />
          <DsrHistory data={data} />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
