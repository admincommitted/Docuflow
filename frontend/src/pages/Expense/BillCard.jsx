import { useState } from 'react'
import { Check, FileText, LoaderCircle, ReceiptText, Undo2 } from 'lucide-react'
import { Badge, Button, Hint } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { approveBill, reviseBill } from '@/pages/Approvals/approvalsApi'
import { BILL_STATES } from '@/pages/Approvals/billStates'
import { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab } from '@/utils/fileDownload'
import { fetchExpenseReceipt } from './expenseApi'
import ReasonDialog from './ReasonDialog'

// The job's bill (the newest BILL RECEIPT / BULK RECEIPT line) on the Expense Filling page; bill approvers approve
// it or send it back to billing here (old billApproveForm).

const money = (value) =>
  value == null || value === '' ? '—' : `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/** 'yyyy-mm-dd hh:mm' -> 'dd-mm-yyyy hh:mm' */
const dmy = (value) => String(value || '').replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3-$2-$1')

function Item({ label, children }) {
  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col">
      <span className="tw:text-[10px] tw:font-medium tw:text-muted-foreground tw:uppercase">{label}</span>
      <span className="tw:truncate tw:text-[12px] tw:font-semibold">{children || '—'}</span>
    </div>
  )
}

/** onDone('bill') after the bill was approved or sent back (the page may move on to the next job) */
export default function BillCard({ data, recordType, id, onChanged, onDone = onChanged }) {
  const { bill, canApproveBill } = data
  const [busy, setBusy] = useState('')
  const [revising, setRevising] = useState(false)
  const state = BILL_STATES[bill.state] || BILL_STATES.billed
  const canAct = canApproveBill && bill.state === 'pending'
  const label = `Bill ${bill.billNo || ''}`.trim()

  const openFile = async () => {
    try {
      await openBlobInNewTab(() => fetchExpenseReceipt(recordType, id, bill.receiptId, 'receipt'))
    } catch (error) {
      notify.error('Bill not opened', { description: await blobErrorMessage(error) })
    }
  }

  const approve = async () => {
    setBusy('approve')
    try {
      const result = await approveBill(recordType, id)
      notify.success(result.message, { description: `${label} · ${money(bill.amount)}` })
      setBusy('')
      onDone('bill')
    } catch (error) {
      notify.error('Bill not approved', { description: errorMessage(error) })
      setBusy('')
      onChanged()
    }
  }

  const revise = async (instruction) => {
    try {
      const result = await reviseBill(recordType, id, instruction)
      notify.success(result.message, { description: label })
      setRevising(false)
      onDone('bill')
    } catch (error) {
      notify.error('Bill not sent back', { description: errorMessage(error) })
    }
  }

  const status =
    bill.state === 'approved'
      ? `Approved${bill.approvedBy ? ` by ${bill.approvedBy}` : ''}${bill.approvedAt ? ` on ${dmy(bill.approvedAt)}` : ''}`
      : bill.state === 'revised'
        ? `Sent back: ${bill.instruction || ''}`
        : null

  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-4 tw:gap-y-2 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2.5 tw:py-1.5">
      <span className="tw:flex tw:items-center tw:gap-1.5 tw:text-[12px] tw:font-semibold tw:text-strip-title">
        <ReceiptText className="tw:size-4 tw:text-primary" /> Bill
        <Badge variant={state.variant}>{state.label}</Badge>
        {bill.kind === 'bulk' && <Badge variant="neutral">Bulk</Badge>}
      </span>
      <Item label="Bill no">{bill.billNo}</Item>
      <Item label="Amount">{money(bill.amount)}</Item>
      <Item label="Billed by">{[bill.billedBy, bill.billedAt].filter(Boolean).join(' · ')}</Item>
      {status && (
        <Hint text={status}>
          <span
            className={
              bill.state === 'revised'
                ? 'tw:max-w-[360px] tw:truncate tw:text-[12px] tw:text-destructive'
                : 'tw:max-w-[360px] tw:truncate tw:text-[12px] tw:text-success'
            }
          >
            {status}
          </span>
        </Hint>
      )}
      <div className="tw:ml-auto tw:flex tw:items-center tw:gap-1.5">
        {bill.receiptId && bill.hasFile && (
          <Button variant="outline" onClick={openFile}>
            <FileText /> Bill file
          </Button>
        )}
        {canAct && (
          <>
            <Button variant="destructive" disabled={Boolean(busy)} onClick={() => setRevising(true)}>
              <Undo2 /> Revise
            </Button>
            <Button variant="default" disabled={Boolean(busy)} onClick={approve}>
              {busy === 'approve' ? <LoaderCircle className="tw:animate-spin" /> : <Check />} Approve bill
            </Button>
          </>
        )}
      </div>
      <ReasonDialog
        open={revising}
        title="Revise bill"
        description={`${label} · ${money(bill.amount)} · goes back to billing (Unbilled Docket)`}
        label="Instruction"
        placeholder={`Bill No. ${bill.billNo || ''}, revise for ...`}
        confirmLabel="Send back"
        confirmIcon={Undo2}
        onConfirm={revise}
        onClose={() => setRevising(false)}
      />
    </div>
  )
}
