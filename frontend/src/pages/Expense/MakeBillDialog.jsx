import { useState } from 'react'
import { LoaderCircle, Paperclip, ReceiptText } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FileButton,
  FormField,
  Hint,
  Input,
  NumberInput,
  Switch,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { makeBill, makeBulkBill } from '@/pages/Approvals/approvalsApi'
import { errorMessage } from '@/utils/axiosInstance'

// Make bill (old Billing > Make Bill "Save For Approval"): bill no, amount and the bill PDF of one job, or one receipt
// for many jobs of a party (old Bulk Unbilled Docket: the amount is copied to every job, as the old app did).

const MAX_FILE_MB = 25
const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/**
 * job: { recordType, id } for one job; bulk: { items, from, to } for a bulk bill. canSend: the expense filling is closed
 * (every job's, for bulk), so the bill may go for approval at once; canClose: it is open but the user may close it,
 * which the switch then does first (only when ticked). onDone({ sent }) after the bill was made.
 */
export default function MakeBillDialog({
  open,
  job,
  bulk,
  subtitle,
  defaultAmount,
  canSend,
  canClose,
  onDone,
  onClose,
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="tw:sm:max-w-md">
        {open && (
          <BillForm
            job={job}
            bulk={bulk}
            subtitle={subtitle}
            defaultAmount={defaultAmount}
            canSend={canSend}
            canClose={canClose}
            onDone={onDone}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function BillForm({ job, bulk, subtitle, defaultAmount, canSend, canClose, onDone, onClose }) {
  const [billNo, setBillNo] = useState('')
  const [amount, setAmount] = useState(defaultAmount ? String(defaultAmount) : '')
  const [file, setFile] = useState(null)
  const [sendNow, setSendNow] = useState(Boolean(canSend))
  const [busy, setBusy] = useState(false)
  // open filling: the switch closes it first; never on by itself
  const closesFirst = !canSend && Boolean(canClose)
  const canSwitch = Boolean(canSend) || closesFirst
  const sending = sendNow && canSwitch
  const ready = billNo.trim() && Number(amount) > 0 && file
  const missing = `Fill ${[!billNo.trim() && 'the bill no', !(Number(amount) > 0) && 'the amount', !file && 'the bill PDF'].filter(Boolean).join(', ')} first`

  const pickFile = (files) => {
    const picked = files[0]
    if (!picked) return
    if (!/\.pdf$/i.test(picked.name)) return notify.warning('Pick the bill as a PDF file')
    if (picked.size > MAX_FILE_MB * 1024 * 1024) return notify.warning(`The file is larger than ${MAX_FILE_MB} MB`)
    setFile(picked)
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!ready) return notify.warning('Fill the bill no, amount and PDF')
    setBusy(true)
    try {
      const values = { billNo: billNo.trim(), amount, sendNow: sending, closeExpense: sending && closesFirst, file }
      const result = bulk
        ? await makeBulkBill(bulk.items, { ...values, from: bulk.from, to: bulk.to })
        : await makeBill(job.recordType, job.id, values)
      notify.success(result.message, { description: `Bill ${values.billNo} · ${money(amount)}` })
      onClose()
      onDone({ sent: values.sendNow })
    } catch (error) {
      notify.error('Bill not made', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <DialogHeader>
        <DialogTitle>{bulk ? `Bulk bill · ${bulk.items.length} jobs` : 'Make bill'}</DialogTitle>
        <DialogDescription>{subtitle}</DialogDescription>
      </DialogHeader>
      <DialogBody className="tw:flex tw:flex-col tw:gap-2">
        <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2">
          <FormField label={bulk ? 'Receipt no *' : 'Bill no *'}>
            <Input value={billNo} onChange={(event) => setBillNo(event.target.value)} maxLength={100} autoFocus />
          </FormField>
          <FormField label={bulk ? 'Amount per job *' : 'Amount *'}>
            <NumberInput value={amount} onValueChange={setAmount} decimals={2} placeholder="0.00" />
          </FormField>
        </div>
        <FormField label="Bill PDF *">
          <FileButton
            variant="outline"
            accept=".pdf,application/pdf"
            onFiles={pickFile}
            className="tw:w-full tw:justify-start"
          >
            <Paperclip /> <span className="tw:truncate">{file ? file.name : 'Choose PDF'}</span>
          </FileButton>
        </FormField>
        <Hint
          text={
            canSend
              ? 'The director sees the bill at once'
              : closesFirst
                ? bulk
                  ? 'Closes the open expense fillings, then the director sees the bill'
                  : 'Closes the expense filling, then the director sees the bill'
                : bulk
                  ? 'Some jobs still have their expense filling open'
                  : 'The expense filling is not closed yet'
          }
        >
          <label className="tw:flex tw:w-fit tw:items-center tw:gap-2 tw:text-[12px]">
            <Switch checked={sending} onCheckedChange={setSendNow} disabled={!canSwitch} />
            {closesFirst ? 'Close expense and send for approval' : 'Send for approval at once'}
          </label>
        </Hint>
        {bulk && (
          <p className="tw:text-[11px] tw:text-muted-foreground">
            The same receipt no, amount and PDF go on every ticked job.
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" variant="default" disabled={busy || !ready} disabledHint={busy ? '' : missing}>
          {busy ? <LoaderCircle className="tw:animate-spin" /> : <ReceiptText />}
          {sending ? (closesFirst ? 'Make bill, close and send' : 'Make bill and send') : 'Make bill'}
        </Button>
      </DialogFooter>
    </form>
  )
}
