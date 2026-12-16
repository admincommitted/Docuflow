import { useState } from 'react'
import { CalendarClock, LoaderCircle } from 'lucide-react'
import {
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
  Switch,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { today } from '@/utils/dates'
import { renewQuotation } from './quotationApi'
import { addDays, daysBetween, daysUntil, dmy } from './quotationShared'

// Renew: a copy of the card (every line and slab) with new dates; the old card can be switched off at the same time.

function defaultDates(quotation) {
  const expired = daysUntil(quotation.validTo) < 0
  const validFrom = expired ? today() : addDays(quotation.validTo, 1)
  return { validFrom, validTo: addDays(validFrom, daysBetween(quotation.validFrom, quotation.validTo)) }
}

export default function QuotationRenew({ quotation, onClose, onRenewed }) {
  const [form, setForm] = useState(() => ({ ...defaultDates(quotation), disableOld: true }))
  const [busy, setBusy] = useState(false)
  const set = (name) => (value) => setForm((current) => ({ ...current, [name]: value }))

  const missing = !form.validFrom || !form.validTo
  const wrongOrder = !missing && form.validFrom > form.validTo
  const hint = busy
    ? 'Wait: the quotation is being renewed'
    : missing
      ? 'Fill both dates'
      : 'Make "Valid from" on or before "Valid to"'

  const renew = async () => {
    setBusy(true)
    try {
      const answer = await renewQuotation(quotation.id, form)
      notify.success(`Quotation #${quotation.id} renewed as #${answer.data.id}`)
      onRenewed()
    } catch (error) {
      notify.error('Not renewed', { description: errorMessage(error) })
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="tw:sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Renew quotation #{quotation.id}</DialogTitle>
          <DialogDescription>
            {quotation.clientName} · now valid {dmy(quotation.validFrom)} to {dmy(quotation.validTo)}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">
            A new card with every charge line copied, valid for the dates below.
          </p>
          <div className="tw:grid tw:grid-cols-2 tw:gap-2">
            <FormField label="Valid from">
              <DateInput value={form.validFrom} onValueChange={set('validFrom')} />
            </FormField>
            <FormField label="Valid to">
              <DateInput value={form.validTo} onValueChange={set('validTo')} />
            </FormField>
          </div>
          <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-[12px]">
            <Switch size="sm" checked={form.disableOld} onCheckedChange={set('disableOld')} />
            Disable the old card (#{quotation.id})
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="default" onClick={renew} disabled={busy || missing || wrongOrder} disabledHint={hint}>
            {busy ? <LoaderCircle className="tw:animate-spin" /> : <CalendarClock />} Renew
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
