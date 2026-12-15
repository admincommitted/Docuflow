import { useState } from 'react'
import { Calculator, Check, FileText, LoaderCircle, ReceiptText, Send, Undo2 } from 'lucide-react'
import { Badge, Button, Hint } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { approveBill, closeExpenseAndSendBill, reviseBill, sendBillForApproval } from '@/pages/Approvals/approvalsApi'
import { BILL_STATES } from '@/pages/Approvals/billStates'
import { errorMessage, prefetchProps } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab } from '@/utils/fileDownload'
import { fetchExpenseReceipt } from './expenseApi'
import MakeBillDialog from './MakeBillDialog'
import QuotationDialog from './QuotationDialog'
import ReasonDialog from './ReasonDialog'

// The job's bill (the newest BILL RECEIPT / BULK RECEIPT line) on the Expense Filling page; bill approvers approve
// it or send it back to billing here (old billApproveForm); billing makes the bill, sends it for approval and works the
// amount out from the client's quotation (old Billing > Make Bill).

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

// lines that stop a bill: not sent yet, with the director, not paid
const BLOCKING = { saved: 'not sent', withDirector: 'with the director', inAccount: 'not paid' }

/** What stops billing now, in words (null: a bill can be made) */
function billBlocker(data) {
  const counts = {}
  for (const row of data.expenses) if (BLOCKING[row.stage]) counts[row.stage] = (counts[row.stage] || 0) + 1
  const parts = Object.entries(counts).map(
    ([stage, count]) => `${count} ${count === 1 ? 'line' : 'lines'} ${BLOCKING[stage]}`,
  )
  if (parts.length) return `Not ready: ${parts.join(', ')}`
  if (!data.expenses.some((row) => row.stage === 'billPending')) return 'No paid line to bill'
  return null
}

/**
 * onDone('bill') after the bill was approved or sent back, onDone('makeBill' | 'sendBill') after billing made or sent
 * it (the page may move on to the next job of its Work Queue tab)
 */
export default function BillCard({ data, recordType, id, onChanged, onDone = onChanged }) {
  const { canApproveBill, canBill } = data
  const bill = data.bill || { state: null }
  const [busy, setBusy] = useState('')
  const [revising, setRevising] = useState(false)
  const [making, setMaking] = useState(null)
  const [quoting, setQuoting] = useState(false)
  const state = BILL_STATES[bill.state] || BILL_STATES.billed
  const canAct = canApproveBill && bill.state === 'pending'
  const label = `Bill ${bill.billNo || ''}`.trim()
  const isClosed = Boolean(data.shipment.isClosed)
  const canMake = canBill && (!bill.state || bill.state === 'revised')
  const blocker = canMake ? billBlocker(data) : null
  const canSend = canBill && bill.state === 'billed'
  // the filling is still open: who may close it (the record type's page) closes it and sends the bill in one step
  const canClose = !isClosed && Boolean(data.canEdit)
  const subtitle = `${recordType === 'export' ? 'SB' : 'BE'} ${data.shipment.beNo || ''} · ${data.shipment.partyName || ''}`
  const paidTotal = data.expenses
    .filter((row) => row.stage === 'billPending')
    .reduce((sum, row) => sum + Number(row.amount || 0), 0)

  const send = async () => {
    setBusy('send')
    try {
      const result = isClosed
        ? await sendBillForApproval(recordType, id)
        : await closeExpenseAndSendBill(recordType, id)
      notify.success(result.message, { description: label })
      setBusy('')
      onDone('sendBill')
    } catch (error) {
      notify.error('Bill not sent', { description: errorMessage(error) })
      setBusy('')
      onChanged()
    }
  }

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
        {bill.state ? (
          <Badge variant={state.variant}>{state.label}</Badge>
        ) : (
          <Badge variant="neutral">Not billed</Badge>
        )}
        {bill.kind === 'bulk' && <Badge variant="neutral">Bulk</Badge>}
      </span>
      {bill.state ? (
        <>
          <Item label="Bill no">{bill.billNo}</Item>
          <Item label="Amount">{money(bill.amount)}</Item>
          <Item label="Billed by">{[bill.billedBy, bill.billedAt].filter(Boolean).join(' · ')}</Item>
        </>
      ) : (
        <Item label="Paid to bill">{money(paidTotal)}</Item>
      )}
      {canMake && blocker && <span className="tw:text-[12px] tw:text-warning">{blocker}</span>}
      {canSend && !isClosed && !canClose && <Badge variant="outline">Waiting for expense close</Badge>}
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
        {canBill && (
          <Button
            variant="outline"
            onClick={() => setQuoting(true)}
            {...prefetchProps(`/approvals/billing/${recordType}/${id}/quotation`)}
          >
            <Calculator /> From quotation
          </Button>
        )}
        {canMake && (
          <Hint text={blocker || (bill.state === 'revised' ? 'Make the bill again' : 'Bill no, amount and PDF')}>
            <span>
              <Button variant="default" disabled={Boolean(blocker)} onClick={() => setMaking({ amount: null })}>
                <ReceiptText /> Make bill
              </Button>
            </span>
          </Hint>
        )}
        {canSend && (
          <Hint
            text={
              isClosed
                ? 'The director sees the bill'
                : canClose
                  ? 'Closes the expense filling and the director sees the bill'
                  : 'Close the expense filling first'
            }
          >
            <span>
              <Button variant="default" disabled={!(isClosed || canClose) || Boolean(busy)} onClick={send}>
                {busy === 'send' ? <LoaderCircle className="tw:animate-spin" /> : <Send />}
                {isClosed || !canClose ? 'Send for approval' : 'Close expense & send'}
              </Button>
            </span>
          </Hint>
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
      <MakeBillDialog
        open={Boolean(making)}
        job={{ recordType, id }}
        subtitle={subtitle}
        defaultAmount={making?.amount}
        canSend={isClosed}
        canClose={canClose}
        onDone={() => onDone('makeBill')}
        onClose={() => setMaking(null)}
      />
      <QuotationDialog
        open={quoting}
        recordType={recordType}
        id={id}
        subtitle={subtitle}
        onUseAmount={
          canMake && !blocker
            ? (amount) => {
                setQuoting(false)
                setMaking({ amount })
              }
            : null
        }
        onClose={() => setQuoting(false)}
      />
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
