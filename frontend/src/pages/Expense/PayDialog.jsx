import { useState } from 'react'
import { Banknote, LoaderCircle, Paperclip } from 'lucide-react'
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
  Input,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { payExpenseLines } from '@/pages/Approvals/approvalsApi'
import { errorMessage } from '@/utils/axiosInstance'

// Accounts pay one or more lines of a job: one transaction no and one receipt file for all of them (old "Send To Bill"
// of Account > Expense Shipment, which took a file per line).

const MAX_FILE_MB = 25
const FILE_TYPES = /\.(pdf|jpe?g|png)$/i
const money = (value) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const totalOf = (lines) => lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0)

/** lines: the expense lines to pay (Expense Filling rows); onPaid({ total }) after a payment, onPaid() when the lines
 * changed meanwhile (reload the page) */
export default function PayDialog({ open, lines, subtitle, recordType, id, onPaid, onClose }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="tw:sm:max-w-lg">
        {open && (
          <PayForm
            lines={lines}
            subtitle={subtitle}
            recordType={recordType}
            id={id}
            onPaid={onPaid}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PayForm({ lines, subtitle, recordType, id, onPaid, onClose }) {
  const [transactionNo, setTransactionNo] = useState('')
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const total = totalOf(lines)

  const pickFile = (files) => {
    const picked = files[0]
    if (!picked) return
    if (!FILE_TYPES.test(picked.name)) return notify.warning('Pick a PDF, JPG or PNG file')
    if (picked.size > MAX_FILE_MB * 1024 * 1024) return notify.warning(`The file is larger than ${MAX_FILE_MB} MB`)
    setFile(picked)
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!transactionNo.trim()) return notify.warning('Write the transaction no')
    if (!file) return notify.warning('Attach the payment receipt')
    setBusy(true)
    try {
      const result = await payExpenseLines(recordType, id, {
        ids: lines.map((line) => line.id),
        transactionNo: transactionNo.trim(),
        file,
      })
      notify.success(result.message, { description: `${money(total)} · Transaction ${transactionNo.trim()}` })
      onPaid({ total })
      onClose()
    } catch (error) {
      notify.error('Not paid', { description: errorMessage(error) })
      // a 409 means the lines changed meanwhile: show the page as it is now
      if (error?.response?.status === 409) onPaid()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <DialogHeader>
        <DialogTitle>
          Pay {lines.length} line{lines.length === 1 ? '' : 's'} · {money(total)}
        </DialogTitle>
        <DialogDescription>{subtitle}</DialogDescription>
      </DialogHeader>
      <DialogBody className="tw:flex tw:flex-col tw:gap-2">
        <div className="tw:max-h-48 tw:overflow-auto tw:rounded-md tw:border tw:border-border">
          {lines.map((line) => (
            <div
              key={line.id}
              className="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1 tw:text-[12px] tw:last:border-b-0"
            >
              <span className="tw:min-w-0 tw:flex-1 tw:truncate" title={line.narration || ''}>
                <span className="tw:font-semibold">{line.charge}</span>
                {line.narration && <span className="tw:text-muted-foreground"> · {line.narration}</span>}
              </span>
              <span className="tw:shrink-0 tw:tabular-nums">{money(Number(line.amount) || 0)}</span>
            </div>
          ))}
        </div>
        <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2">
          <FormField label="Transaction no *">
            <Input
              value={transactionNo}
              onChange={(event) => setTransactionNo(event.target.value)}
              maxLength={100}
              placeholder="UTR / cheque / reference no"
              autoFocus
            />
          </FormField>
          <FormField label="Receipt file *">
            <FileButton
              variant="outline"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onFiles={pickFile}
              className="tw:w-full tw:justify-start"
            >
              <Paperclip /> <span className="tw:truncate">{file ? file.name : 'Choose file'}</span>
            </FileButton>
          </FormField>
        </div>
        <p className="tw:text-[11px] tw:text-muted-foreground">
          PDF, JPG or PNG, up to {MAX_FILE_MB} MB. The same transaction no and file go on every line above.
        </p>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" variant="default" disabled={busy || !transactionNo.trim() || !file}>
          {busy ? <LoaderCircle className="tw:animate-spin" /> : <Banknote />} Pay {money(total)}
        </Button>
      </DialogFooter>
    </form>
  )
}
