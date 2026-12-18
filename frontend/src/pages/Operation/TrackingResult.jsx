import { X } from 'lucide-react'
import { IconButton, Skeleton } from '@/components/ui'

/** The answer of one tracking button, as small tables inside the window. */
export default function TrackingResult({ tracking, onClose }) {
  const { label, loading, sections = [], message, error } = tracking
  return (
    <section className="tw:rounded-md tw:border tw:border-border" aria-live="polite">
      <div className="tw:flex tw:items-center tw:justify-between tw:border-b tw:border-border tw:px-2 tw:py-1">
        <p className="tw:m-0 tw:text-[12px] tw:font-semibold">{label}</p>
        <IconButton icon={X} label="Hide" size="icon-sm" onClick={onClose} />
      </div>
      <div className="tw:flex tw:max-h-64 tw:flex-col tw:gap-2 tw:overflow-auto tw:p-2">
        {loading && <Skeleton className="tw:h-14" />}
        {(error || message) && (
          <p className={`tw:m-0 tw:text-[12px] ${error ? 'tw:text-destructive' : 'tw:text-muted-foreground'}`}>
            {error || message}
          </p>
        )}
        {sections.map(({ title, columns, rows }) => (
          <div key={title}>
            <p className="tw:m-0 tw:mb-1 tw:text-[11px] tw:font-semibold tw:text-muted-foreground">{title}</p>
            <div className="tw:overflow-x-auto">
              <table className="tw:w-full tw:border-collapse tw:text-[12px]">
                <thead>
                  <tr>
                    {columns.map((column) => (
                      <th
                        key={column}
                        className="tw:bg-table-head tw:px-2 tw:py-1 tw:text-left tw:font-semibold tw:whitespace-nowrap tw:text-table-head-text"
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((cells, index) => (
                    <tr key={index} className="tw:border-b tw:border-table-line">
                      {cells.map((value, column) => (
                        <td key={columns[column]} className="tw:px-2 tw:py-1">
                          {value || '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
