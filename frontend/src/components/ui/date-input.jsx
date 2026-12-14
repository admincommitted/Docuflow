import { useEffect, useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { toDate, toYmd } from '@/utils/dates'

// What is typed in a date box, shaped as DD-MM-YYYY while typing: only figures, the "-" comes by itself, a day
// above 31 / a month above 12 cannot be typed, the year takes 4 figures. "5" becomes "05-" (no day starts with 5),
// "1/" or "1." closes the part as "01-", and a pasted 2026-05-12 turns round to 12-05-2026.
const SEPARATOR = /[-/. ]/
const PART_SIZE = [2, 2, 4]
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] // a day the month never has (31-04, 30-02) cannot be typed

function shapeTypedDate(raw, deleting) {
  const text = String(raw || '').trim()
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text)
  const source = iso ? `${iso[3].padStart(2, '0')}-${iso[2].padStart(2, '0')}-${iso[1]}` : text
  const parts = ['', '', '']
  let at = 0
  for (const char of source) {
    if (at > 2) break
    if (SEPARATOR.test(char)) {
      if (at < 2 && parts[at].length === 1) parts[at] = `0${parts[at]}`
      if (at < 2 && parts[at].length === 2) at += 1
      continue
    }
    if (!/\d/.test(char)) continue
    const part = parts[at]
    if (at < 2 && part.length === 0 && +char > (at === 0 ? 3 : 1)) {
      parts[at] = `0${char}`
    } else {
      const next = part + char
      if (at === 0 && next.length === 2 && (+next > 31 || next === '00')) continue
      if (at === 1 && next.length === 2 && (+next > 12 || next === '00')) continue
      if (at === 1 && next.length === 2 && +parts[0] > MONTH_DAYS[+next - 1]) continue
      parts[at] = next
    }
    if (parts[at].length === PART_SIZE[at]) at += 1
  }
  let shaped = parts[0]
  if (parts[1] || (parts[0].length === 2 && (!deleting || text.length > 2))) shaped += `-${parts[1]}`
  if (parts[2] || (parts[1].length === 2 && (!deleting || text.length > 5))) shaped += `-${parts[2]}`
  return shaped
}

const toDmy = (ymd) => (toDate(ymd) ? ymd.slice(0, 10).split('-').reverse().join('-') : '')
const THIS_YEAR = new Date().getFullYear()

/**
 * The one date box of the app: type DD-MM-YYYY (shaped while typing) or pick from the shadcn calendar (the icon or a
 * click in the box opens it). value / onValueChange use YYYY-MM-DD; minDate / maxDate (YYYY-MM-DD) grey out the
 * days outside.
 */
function DateInput({
  value,
  onValueChange,
  onChange,
  id,
  name,
  required,
  disabled,
  readOnly,
  placeholder = 'DD-MM-YYYY',
  minDate,
  maxDate,
  className,
  wrapperClassName,
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(toDmy(value))
  const boxRef = useRef(null)
  const min = toDate(minDate)
  const max = toDate(maxDate)
  const picked = toDate(value)

  useEffect(() => setText(toDmy(value)), [value])

  const emit = (ymd) => {
    onValueChange?.(ymd)
    onChange?.({ target: { name, value: ymd } })
  }

  const typed = (event) => {
    const shaped = shapeTypedDate(event.target.value, /^delete/.test(event.nativeEvent?.inputType || ''))
    setText(shaped)
    if (!shaped) return emit('')
    const full = /^(\d{2})-(\d{2})-(\d{4})$/.exec(shaped)
    if (!full) return
    const date = toDate(`${full[3]}-${full[2]}-${full[1]}`)
    if (date && (!min || date >= min) && (!max || date <= max)) emit(toYmd(date))
  }

  // a half-typed or out-of-range date goes back to the last good one
  const leave = () => setText(toDmy(value))

  const pick = (date) => {
    if (!date) return
    emit(toYmd(date))
    setOpen(false)
  }

  const locked = disabled || readOnly
  return (
    <Popover open={open && !locked} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div ref={boxRef} className={cn('tw:relative tw:w-full tw:min-w-0', wrapperClassName)}>
          <input type="hidden" name={name} value={value || ''} />
          <Input
            id={id}
            className={cn('tw:pr-7', className)}
            value={text}
            onChange={typed}
            onBlur={leave}
            onClick={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' && event.altKey) setOpen(true)
              if (event.key === 'Escape') setOpen(false)
            }}
            placeholder={placeholder}
            inputMode="numeric"
            maxLength={10}
            autoComplete="off"
            required={required}
            disabled={disabled}
            readOnly={readOnly}
          />
          <PopoverTrigger asChild>
            <button
              type="button"
              tabIndex={-1}
              disabled={locked}
              aria-label="Open calendar"
              className="tw:absolute tw:top-1/2 tw:right-1 tw:flex tw:size-5 tw:-translate-y-1/2 tw:cursor-pointer tw:items-center tw:justify-center tw:rounded tw:text-muted-foreground tw:hover:text-primary tw:disabled:cursor-not-allowed"
            >
              <CalendarDays className="tw:size-3.5" />
            </button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="tw:w-auto tw:p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (boxRef.current?.contains(event.target)) event.preventDefault()
        }}
      >
        <Calendar
          mode="single"
          selected={picked || undefined}
          defaultMonth={picked || max || undefined}
          onSelect={pick}
          disabled={[min && { before: min }, max && { after: max }].filter(Boolean)}
          startMonth={new Date(Math.min(2000, (min || picked || new Date()).getFullYear()), 0)}
          endMonth={new Date(Math.max(THIS_YEAR + 5, (max || picked || new Date()).getFullYear()), 11)}
        />
      </PopoverContent>
    </Popover>
  )
}

export { DateInput }
