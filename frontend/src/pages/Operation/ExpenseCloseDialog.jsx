import { useEffect, useState } from 'react'
import { LoaderCircle, Lock, LockOpen, TriangleAlert } from 'lucide-react'
import {
  Badge,
  Button,
  DateInput,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Segmented,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { applyExpenseClose, defaultExpenseCloseForm, fetchExpenseClosePreview } from './operationApi'

// Old Miscellaneous > Expense Open-Close: lock or unlock expense entry for every job of this type whose BE / SB date
// is in the range. The count is read as soon as the dates are picked; Confirm sends that count back, so nothing
// changes when the jobs changed in between.

const ACTIONS = [
  { value: 'close', label: 'Close' },
  { value: 'open', label: 'Open' },
]
const MAX_DAYS = 366
const DAY_MS = 24 * 60 * 60 * 1000
const PREVIEW_DELAY_MS = 300

const rangeProblem = ({ from, to }) => {
  if (!from || !to) return 'Pick both dates'
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS
  if (days < 0) return 'To date must be after From date'
  if (days > MAX_DAYS) return 'Pick at most one year'
  return ''
}

export default function ExpenseCloseDialog({ open, onClose, onDone, recordType, docLabel }) {
  const [form, setForm] = useState(defaultExpenseCloseForm)
  const [preview, setPreview] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const problem = rangeProblem(form)
  const formKey = `${JSON.stringify(form)}#${attempt}`
  const current = preview?.key === formKey ? preview : null
  const counting = !problem && !current
  const ready = Boolean(current && !current.failed)
  const typeLabel = recordType === 'import' ? 'Import' : 'Export'
  const verb = form.action === 'close' ? 'closed' : 'opened'

  useEffect(() => {
    if (!open || problem) return undefined
    let live = true
    const timer = setTimeout(async () => {
      try {
        const counts = await fetchExpenseClosePreview(recordType, form)
        if (live) setPreview({ ...counts, key: formKey })
      } catch (error) {
        if (live) {
          setPreview({ key: formKey, failed: true })
          notify.error('Count not read', { description: errorMessage(error) })
        }
      }
    }, PREVIEW_DELAY_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [open, recordType, form, formKey, problem])

  const set = (name) => (value) => setForm((values) => ({ ...values, [name]: value || '' }))

  const confirm = async () => {
    setSaving(true)
    try {
      const result = await applyExpenseClose(recordType, { ...form, expected: current.jobs })
      notify.success(`${result.jobs.toLocaleString('en-IN')} jobs ${verb} for expenses`, {
        description: `${result.expenseLines.toLocaleString('en-IN')} expense lines updated`,
      })
      onClose()
      onDone?.()
    } catch (error) {
      notify.error(`Expenses not ${verb}`, { description: errorMessage(error) })
      setAttempt((value) => value + 1)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent className="tw:sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Open / close expenses · {typeLabel}</DialogTitle>
          <DialogDescription>Locks or unlocks expense entry for every {docLabel} dated in the range.</DialogDescription>
        </DialogHeader>
        <DialogBody className="tw:gap-2">
          <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:sm:grid-cols-[1fr_1fr_8rem]">
            <FormField label={`${docLabel} date from`}>
              <DateInput value={form.from} onValueChange={set('from')} maxDate={form.to || undefined} />
            </FormField>
            <FormField label="To">
              <DateInput value={form.to} onValueChange={set('to')} minDate={form.from || undefined} />
            </FormField>
            <FormField label="Action" className="tw:col-span-2 tw:sm:col-span-1">
              <Segmented options={ACTIONS} value={form.action} onValueChange={set('action')} aria-label="Action" />
            </FormField>
          </div>
          <div className="tw:flex tw:min-h-7 tw:items-center tw:gap-2 tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:px-2 tw:py-1 tw:text-[12px]">
            {problem ? (
              <span className="tw:flex tw:items-center tw:gap-1.5 tw:text-warning">
                <TriangleAlert className="tw:size-3.5" /> {problem}
              </span>
            ) : counting ? (
              <span className="tw:flex tw:items-center tw:gap-1.5 tw:text-muted-foreground">
                <LoaderCircle className="tw:size-3.5 tw:animate-spin" /> Counting jobs...
              </span>
            ) : !ready ? (
              <span className="tw:flex tw:items-center tw:gap-1.5 tw:text-destructive">
                <TriangleAlert className="tw:size-3.5" /> Count not read. Change a date to try again.
              </span>
            ) : (
              <span className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
                <Badge variant={current.jobs ? (form.action === 'close' ? 'danger' : 'success') : 'neutral'}>
                  {current.jobs.toLocaleString('en-IN')}
                </Badge>
                {current.jobs
                  ? `jobs will be ${verb} (${current.expenseLines.toLocaleString('en-IN')} expense lines)`
                  : `No job to be ${verb} in this range`}
              </span>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant={form.action === 'close' ? 'danger' : 'default'}
            onClick={confirm}
            disabled={!ready || !current.jobs || saving}
          >
            {saving ? <LoaderCircle className="tw:animate-spin" /> : form.action === 'close' ? <Lock /> : <LockOpen />}
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
