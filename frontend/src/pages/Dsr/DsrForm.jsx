import { useMemo, useState } from 'react'
import { ChevronDown, FileText, History } from 'lucide-react'
import { Badge, DateInput, FormField, Hint, Input, SearchSelect, Segmented, SelectBox, Textarea } from '@/components/ui'
import { useOptions } from '@/hooks/useOptions'
import { cn } from '@/lib/utils'
import { DSR_SECTIONS, SPAN_CLASS } from './dsrFields'
import { splitHistory, useDsrStatuses } from './dsrShared'

// The DSR form (Checklist tab and the edit popup of the Review tab): one card per section, a mode switch that hides
// the other transport mode's boxes, PDF-filled boxes tinted, and the status + history at the end.

const GRID = 'tw:grid tw:grid-cols-2 tw:gap-x-2 tw:gap-y-1.5 tw:sm:grid-cols-6 tw:lg:grid-cols-12'
const MODES = [
  { value: 'all', label: 'All' },
  { value: 'air', label: 'Air' },
  { value: 'sea', label: 'Sea' },
]
const PDF_TINT = 'tw:bg-primary/5 tw:border-primary/40'
const TIME_24 = /^\d{2}:\d{2}$/

const filled = (value) => String(value ?? '').trim() !== ''

/** Air when an airway bill is filled, sea when a bill of lading / container is, else all. */
function guessMode(fields) {
  if (filled(fields.mawbNO) || filled(fields.hawbNo)) return 'air'
  if (filled(fields.mbl) || filled(fields.hbl) || filled(fields.containerNo)) return 'sea'
  return 'all'
}

const visibleIn = (mode) => (field) =>
  mode === 'all' || (!(field.air && mode === 'sea') && !(field.sea && mode === 'air'))

function FieldLabel({ field, fromPdf }) {
  return (
    <span className="tw:flex tw:items-center tw:gap-1">
      {field.label}
      {field.required && <span className="tw:text-destructive">*</span>}
      {field.hint && (
        <Hint text={field.hint}>
          <span className="tw:cursor-help tw:text-muted-foreground/70">?</span>
        </Hint>
      )}
      {fromPdf && (
        <Hint text="From checklist PDF">
          <FileText className="tw:size-3 tw:text-primary" aria-label="From checklist PDF" />
        </Hint>
      )}
    </span>
  )
}

function FieldControl({ field, value, onChange, invalid, tinted, clients, disabled }) {
  const id = `dsr-${field.key}`
  const common = {
    id,
    disabled,
    'aria-invalid': invalid || undefined,
    className: cn(tinted && PDF_TINT),
  }
  const text = value ?? ''
  switch (field.type) {
    case 'date':
      return <DateInput {...common} value={text} onValueChange={onChange} required={field.required} />
    case 'time':
      // old rows hold free text ("3.18"); that stays a text box until it is cleared
      return TIME_24.test(text) || !text ? (
        <Input {...common} type="time" value={text} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <Input {...common} value={text} placeholder="hh:mm AM" onChange={(event) => onChange(event.target.value)} />
      )
    case 'datetime':
      return <Input {...common} type="datetime-local" value={text} onChange={(event) => onChange(event.target.value)} />
    case 'textarea':
      return (
        <Textarea
          {...common}
          rows={2}
          value={text}
          maxLength={8000}
          onChange={(event) => onChange(event.target.value)}
        />
      )
    case 'select':
      return (
        <Segmented
          options={field.options}
          value={text}
          onValueChange={onChange}
          disabled={disabled}
          aria-label={field.label}
          className={cn(invalid && 'tw:border-destructive')}
        />
      )
    case 'party':
      return (
        <SearchSelect
          id={id}
          options={clients}
          value={text}
          onValueChange={onChange}
          placeholder="Search party..."
          required={field.required}
          disabled={disabled}
          className={cn(invalid && 'tw:border-destructive')}
        />
      )
    default:
      return (
        <Input
          {...common}
          value={text}
          readOnly={field.readOnly}
          required={field.required}
          placeholder={field.placeholder}
          inputMode={field.type === 'amount' ? 'decimal' : field.type === 'int' ? 'numeric' : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )
  }
}

function SectionCard({ title, hint, count, total, open, onToggle, children }) {
  return (
    <section className="tw:flex tw:min-w-0 tw:flex-col tw:rounded-md tw:border tw:border-border tw:bg-background">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          'tw:flex tw:min-h-8 tw:w-full tw:cursor-pointer tw:items-center tw:gap-2 tw:border-0 tw:bg-(--section-head-bg) tw:px-3 tw:py-1 tw:text-left',
          open ? 'tw:rounded-t-[5px]' : 'tw:rounded-[5px]',
        )}
      >
        <ChevronDown
          className={cn(
            'tw:size-3.5 tw:shrink-0 tw:text-muted-foreground tw:transition-transform',
            !open && 'tw:-rotate-90',
          )}
        />
        <span className="tw:text-[13px] tw:font-semibold tw:text-(--section-title)">{title}</span>
        {hint && (
          <span className="tw:hidden tw:truncate tw:text-[11px] tw:text-muted-foreground tw:sm:inline">{hint}</span>
        )}
        {total > 0 && (
          <Badge variant={count === total ? 'success' : count ? 'info' : 'neutral'} className="tw:ml-auto">
            {count}/{total}
          </Badge>
        )}
      </button>
      {open && <div className="tw:border-t tw:border-border tw:px-3 tw:py-2">{children}</div>}
    </section>
  )
}

function HistoryList({ history }) {
  const entries = splitHistory(history)
  if (!entries.length) return null
  return (
    <ol className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-1 tw:border-l tw:border-border tw:p-0 tw:pl-3">
      {entries.map((entry, index) => (
        <li key={`${index}-${entry.at}`} className="tw:relative tw:text-[12px]">
          <span className="tw:absolute tw:top-1.5 tw:-left-[15.5px] tw:size-1.5 tw:rounded-full tw:bg-primary" />
          <span className="tw:font-medium">{entry.text}</span>
          {(entry.by || entry.at) && (
            <span className="tw:ml-1.5 tw:text-[11px] tw:text-muted-foreground">
              {[entry.by, entry.at].filter(Boolean).join(' · ')}
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

/**
 * fields: { key: value } (keys of dsrFields.js); onChange(key, value).
 * errors: { key: message } (status error under key 'status'). fromPdf: Set of keys filled from the PDF.
 * Status: statusStep + onStatusChange show the status list (Checklist tab); without onStatusChange the current
 * status is shown read-only (edit popup). history: the DSR's history text, shown as a list when there is one.
 */
export default function DsrForm({
  fields,
  onChange,
  errors = {},
  fromPdf,
  statusStep,
  onStatusChange,
  statusRequired,
  currentStatus,
  history,
  disabled,
}) {
  const clients = useOptions('clients')
  const statuses = useDsrStatuses(fields.recordType)
  const [pickedMode, setPickedMode] = useState(null)
  const [closed, setClosed] = useState(() => new Set())
  const mode = pickedMode || guessMode(fields)

  const statusOptions = useMemo(
    () => statuses.map((status) => ({ value: String(status.step), label: `${status.step}. ${status.text}` })),
    [statuses],
  )

  const toggle = (key) =>
    setClosed((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <span className="tw:text-[11px] tw:font-medium tw:text-muted-foreground">Mode</span>
        <Hint text="Hide the boxes the other transport mode uses (picked by itself from MAWB / BL filled)">
          <span className="tw:w-40">
            <Segmented options={MODES} value={mode} onValueChange={setPickedMode} aria-label="Transport mode" />
          </span>
        </Hint>
        {fromPdf?.size > 0 && (
          <span className="tw:flex tw:items-center tw:gap-1 tw:text-[11px] tw:text-muted-foreground">
            <span className={cn('tw:inline-block tw:size-3 tw:rounded-sm tw:border', PDF_TINT)} /> filled from the PDF
          </span>
        )}
      </div>

      {DSR_SECTIONS.map((section) => {
        const shown = section.fields.filter(visibleIn(mode))
        const count = shown.filter((field) => filled(fields[field.key])).length
        const hasError = shown.some((field) => errors[field.key])
        return (
          <SectionCard
            key={section.key}
            title={section.title}
            hint={section.hint}
            count={count}
            total={shown.length}
            open={hasError || !closed.has(section.key)}
            onToggle={() => toggle(section.key)}
          >
            <div className={GRID}>
              {shown.map((field) => (
                <FormField
                  key={field.key}
                  label={<FieldLabel field={field} fromPdf={fromPdf?.has(field.key)} />}
                  className={SPAN_CLASS[field.span] || SPAN_CLASS[2]}
                >
                  <FieldControl
                    field={field}
                    value={fields[field.key]}
                    onChange={(value) => onChange(field.key, value)}
                    invalid={Boolean(errors[field.key])}
                    tinted={fromPdf?.has(field.key)}
                    clients={clients}
                    disabled={disabled}
                  />
                  {errors[field.key] && (
                    <span className="tw:text-[11px] tw:leading-3 tw:text-destructive">{errors[field.key]}</span>
                  )}
                </FormField>
              ))}
            </div>
          </SectionCard>
        )
      })}

      <SectionCard
        title="Status"
        hint="Current step of the shipment"
        open={Boolean(errors.status) || !closed.has('status')}
        onToggle={() => toggle('status')}
      >
        <div className="tw:flex tw:flex-col tw:gap-2">
          <div className={GRID}>
            {onStatusChange ? (
              <FormField
                label={<span>Current status {statusRequired && <span className="tw:text-destructive">*</span>}</span>}
                className="tw:col-span-2 tw:sm:col-span-6 tw:lg:col-span-6"
              >
                <SelectBox
                  id="dsr-status"
                  options={statusOptions}
                  value={statusStep ? String(statusStep) : ''}
                  onValueChange={(value) => onStatusChange(value ? Number(value) : null)}
                  placeholder={fields.recordType ? 'Select status' : 'Pick the record type first'}
                  disabled={disabled || !fields.recordType}
                  clearable={!statusRequired}
                  clearLabel="(no change)"
                />
                {errors.status && <span className="tw:text-[11px] tw:text-destructive">{errors.status}</span>}
              </FormField>
            ) : (
              <FormField label="Current status" className="tw:col-span-2 tw:sm:col-span-6 tw:lg:col-span-6">
                <Input readOnly value={currentStatus || ''} placeholder="No status yet" />
              </FormField>
            )}
          </div>
          {history && (
            <div className="tw:flex tw:flex-col tw:gap-1">
              <span className="tw:flex tw:items-center tw:gap-1 tw:text-[11px] tw:font-medium tw:text-muted-foreground">
                <History className="tw:size-3" /> History
              </span>
              <HistoryList history={history} />
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  )
}

/** The { key: message } of a 400 from the DSR API (details.fields, or zod's errors list). */
export function fieldErrorsOf(error) {
  const data = error?.response?.data
  if (data?.details?.fields) return data.details.fields
  if (Array.isArray(data?.errors)) {
    return Object.fromEntries(data.errors.map((item) => [String(item.field).replace(/^fields\./, ''), item.message]))
  }
  return {}
}

/** First problem as "Label: message" for a toast. */
export function firstFieldError(errors) {
  const [key, message] = Object.entries(errors)[0] || []
  if (!key) return ''
  const label = DSR_SECTIONS.flatMap((section) => section.fields).find((field) => field.key === key)?.label
  return label ? `${label}: ${message}` : message
}
