import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'

// what a list shows when it does not say it itself (the phone prop): found by the usual column keys
const ACTION_KEYS = ['action', 'actions', 'info', 'edit']
const TICK_KEYS = ['tick', 'pick']
const TITLE_KEYS = ['name', 'partyName', 'clientName', 'consignee', 'charge', 'chargeName', 'description']
const BADGE_KEYS = ['status', 'active', 'stage', 'state']
// who entered a row and when is rarely needed on a phone: behind "More"
const LATE_KEYS = ['created', 'createdBy', 'updated', 'updatedBy']
const MAIN_COUNT = 4

/**
 * Sorts the columns into the parts of a card. phone: { title, badge, main: [keys], actions: [keys] }; a column in none
 * of them waits behind "More", so nothing is lost. Keys that are not on screen (hidden by the user) are skipped.
 */
function cardParts(columns, phone = {}) {
  const byKey = new Map(columns.map((column) => [column.key, column]))
  const take = (keys) =>
    keys.flatMap((key) => {
      const column = byKey.get(key)
      byKey.delete(key)
      return column ? [column] : []
    })
  const takeFirst = (keys) => take([keys.find((key) => byKey.has(key))])[0]

  const [number] = take(['sn'])
  const tick = takeFirst(TICK_KEYS)
  const actions = take(phone.actions || ACTION_KEYS)
  const badge = takeFirst(phone.badge ? [phone.badge] : BADGE_KEYS)
  const title =
    takeFirst([phone.title, ...TITLE_KEYS].filter((key) => key && byKey.has(key))) ||
    take([...byKey.keys()].slice(0, 1))[0]
  const main = take(phone.main || [...byKey.keys()].filter((key) => !LATE_KEYS.includes(key)).slice(0, MAIN_COUNT))
  return { number, tick, actions, badge, title, main, more: [...byKey.values()] }
}

const contentOf = (column, row, index) => (column.cell ? column.cell(row, index) : row[column.key])
const isEmpty = (content) => content == null || content === false || content === '' || content === '—'

function Fields({ columns, row, index }) {
  const filled = columns
    .map((column) => ({ column, content: contentOf(column, row, index) }))
    .filter(({ content }) => !isEmpty(content))
  if (!filled.length) return null
  return (
    <dl className="tw:m-0 tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-1.5">
      {filled.map(({ column, content }) => (
        <div key={column.key} className="tw:min-w-0">
          <dt className="tw:text-[10.5px] tw:leading-tight tw:font-medium tw:text-muted-foreground">{column.header}</dt>
          <dd className="phone-value tw:m-0 tw:text-[12.5px] tw:leading-snug tw:text-foreground">{content}</dd>
        </div>
      ))}
    </dl>
  )
}

function PhoneCard({ parts, row, index, tick, selected, className, onOpen, onTouch }) {
  const [open, setOpen] = useState(false)
  const { number, actions, badge, title, main, more } = parts
  return (
    <article
      data-slot="phone-card"
      data-state={selected ? 'selected' : undefined}
      onClick={onOpen}
      onTouchStart={onTouch}
      className={cn(
        'tw:flex tw:flex-col tw:gap-2 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:p-2.5 tw:data-[state=selected]:border-primary',
        onOpen && 'tw:cursor-pointer',
        className,
      )}
    >
      <div className="tw:flex tw:items-start tw:gap-2">
        {tick && (
          <span className="tw:pt-0.5" onClick={(event) => event.stopPropagation()}>
            {tick}
          </span>
        )}
        {number && (
          <span className="tw:pt-0.5 tw:text-[11px] tw:text-muted-foreground">{contentOf(number, row, index)}.</span>
        )}
        <div className="phone-value tw:min-w-0 tw:flex-1 tw:text-[13px] tw:leading-snug tw:font-semibold tw:text-foreground">
          {title && contentOf(title, row, index)}
        </div>
        {badge && (
          <div className="phone-value tw:max-w-[50%] tw:shrink-0 tw:text-[12px]">{contentOf(badge, row, index)}</div>
        )}
      </div>
      <Fields columns={main} row={row} index={index} />
      {open && (
        <div className="tw:border-t tw:border-dashed tw:border-border tw:pt-2">
          <Fields columns={more} row={row} index={index} />
        </div>
      )}
      {(actions.length > 0 || more.length > 0) && (
        <div className="phone-actions tw:flex tw:items-center tw:gap-1 tw:border-t tw:border-border tw:pt-1.5">
          <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-wrap tw:items-center tw:gap-1">
            {actions.map((column) => (
              <div key={column.key}>{contentOf(column, row, index)}</div>
            ))}
          </div>
          {more.length > 0 && (
            <button
              type="button"
              aria-expanded={open}
              onClick={(event) => {
                event.stopPropagation()
                setOpen(!open)
              }}
              className="tw:flex tw:h-8 tw:shrink-0 tw:cursor-pointer tw:items-center tw:gap-1 tw:self-end tw:rounded-md tw:border-0 tw:bg-transparent tw:px-2 tw:text-[12px] tw:font-semibold tw:text-primary"
            >
              {open ? 'Less' : 'More'}
              <ChevronDown className={cn('tw:size-3.5 tw:transition-transform', open && 'tw:rotate-180')} />
            </button>
          )}
        </div>
      )}
    </article>
  )
}

/** A DataTable's rows on a phone: short cards that fit the screen, the other columns behind "More". */
export function PhoneCards({
  columns,
  rows,
  keyOf,
  phone,
  selectedKey,
  onRowClick,
  onRowHover,
  rowClassName,
  selection,
  emptyText,
  className,
}) {
  const parts = cardParts(columns, phone)
  const tickAll = selection ? (
    <Checkbox
      aria-label="Tick all"
      checked={rows.length > 0 && selection.keys.length === rows.length}
      onCheckedChange={selection.onToggleAll}
    />
  ) : (
    parts.tick?.header
  )
  return (
    <div data-slot="phone-cards" className={cn('tw:flex tw:flex-col tw:gap-2 tw:p-2', className)}>
      {rows.length > 0 && tickAll && (
        <div className="tw:flex tw:items-center tw:gap-2 tw:px-2.5 tw:text-[12px] tw:text-muted-foreground">
          {tickAll} Tick all on this page
        </div>
      )}
      {rows.map((row, index) => {
        const key = keyOf(row, index)
        return (
          <PhoneCard
            key={key}
            parts={parts}
            row={row}
            index={index}
            selected={key === selectedKey}
            className={rowClassName?.(row)}
            onOpen={onRowClick && ((event) => onRowClick(row, index, event))}
            onTouch={onRowHover && (() => onRowHover(row))}
            tick={
              selection ? (
                <Checkbox
                  aria-label="Tick row"
                  checked={selection.keys.includes(key)}
                  onCheckedChange={() => selection.onToggle(key)}
                />
              ) : (
                parts.tick && contentOf(parts.tick, row, index)
              )
            }
          />
        )
      })}
      {rows.length === 0 && (
        <p className="tw:m-0 tw:py-6 tw:text-center tw:text-[12.5px] tw:text-muted-foreground">{emptyText}</p>
      )}
    </div>
  )
}
