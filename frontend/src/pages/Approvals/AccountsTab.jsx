import { useMemo, useState } from 'react'
import { Banknote, LoaderCircle } from 'lucide-react'
import { Badge, IconButton } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import PayDialog from '@/pages/Expense/PayDialog'
import { fetchExpenseFile } from '@/pages/Expense/expenseApi'
import { errorMessage, prefetchApi } from '@/utils/axiosInstance'
import {
  ApprovalFilters,
  ApprovalTable,
  ByOnCell,
  JOB_COLUMNS,
  OpenJobButton,
  money,
  useApprovalList,
} from './approvalList'
import { BILL_STATES } from './billStates'

// Accounts (old Account > Expense Shipment + Expense History): one row per job with lines waiting for accounts or paid
// by accounts. Lines are paid here in one step (Pay: every line of the job waiting for accounts) or line by line on the
// job's Expense Filling page ("Open"). Billing is shown only as a status here.

const STATUSES = [
  { value: 'toPay', label: 'To pay' },
  { value: 'paid', label: 'Paid' },
  { value: 'all', label: 'All' },
]

// what the date range filters: the BE / SB date, sent to accounts or paid (old Expense Shipment / Expense History)
const DATE_BYS = [
  { value: 'be', label: 'BE / SB date' },
  { value: 'sent', label: 'Sent' },
  { value: 'paid', label: 'Paid' },
]

const BILL_STATUS = {
  none: { label: 'Not billed', variant: 'neutral' },
  ...BILL_STATES,
  billed: { label: 'Billed', variant: 'info' },
}

function CountCell({ count, amount, variant }) {
  if (!count) return <span className="tw:text-muted-foreground">—</span>
  return (
    <span className="tw:inline-flex tw:items-center tw:gap-1.5">
      <Badge variant={variant}>{count}</Badge>
      <span className="tw:tabular-nums">{money(amount)}</span>
    </span>
  )
}

export default function AccountsTab({ onChanged }) {
  const list = useApprovalList('accounts', 'toPay')
  const [paying, setPaying] = useState(null)
  const [loadingKey, setLoadingKey] = useState(null)

  // Pay straight from the list: the job's waiting lines are read (usually already loaded on hover) and paid together
  const startPay = async (row) => {
    setLoadingKey(row.key)
    try {
      const file = await fetchExpenseFile(row.recordType, row.shipmentId)
      const lines = file.expenses.filter((line) => line.payable)
      if (!lines.length) return notify.info('Nothing to pay on this job')
      setPaying({ row, lines })
    } catch (error) {
      notify.error('Job not loaded', { description: errorMessage(error) })
    } finally {
      setLoadingKey(null)
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'action',
        header: 'Action',
        cell: (row) => (
          <span className="tw:flex tw:items-center tw:gap-1">
            <OpenJobButton row={row} back="accounts" />
            {row.toPayCount > 0 && row.shipmentId && row.recordType && (
              <IconButton
                icon={loadingKey === row.key ? LoaderCircle : Banknote}
                iconClassName={loadingKey === row.key ? 'tw:animate-spin' : ''}
                label={`Pay all ${row.toPayCount} line(s) · ${money(row.toPayAmount)}`}
                size="icon-sm"
                variant="outline"
                className="tw:border-green-600/50 tw:text-green-600 tw:hover:bg-green-500/10 tw:hover:text-green-700"
                disabled={Boolean(loadingKey)}
                onMouseEnter={() => prefetchApi(`/expense/${row.recordType}/${row.shipmentId}`)}
                onClick={() => startPay(row)}
              />
            )}
          </span>
        ),
      },
      ...JOB_COLUMNS,
      {
        key: 'toPay',
        header: 'To pay',
        cell: (row) => <CountCell count={row.toPayCount} amount={row.toPayAmount} variant="warning" />,
      },
      {
        key: 'paid',
        header: 'Paid',
        cell: (row) => <CountCell count={row.paidCount} amount={row.paidAmount} variant="success" />,
      },
      { key: 'filedBy', header: 'Filed by / sent', cell: (row) => <ByOnCell by={row.filedBy} on={row.sentAt} /> },
      { key: 'lastPaid', header: 'Last paid', cell: (row) => <ByOnCell by={row.lastPaidBy} on={row.lastPaidAt} /> },
      {
        key: 'billState',
        header: 'Bill status',
        cell: (row) => {
          const state = BILL_STATUS[row.billState] || BILL_STATUS.none
          return <Badge variant={state.variant}>{state.label}</Badge>
        },
      },
    ],
    // startPay only reads state setters and the row it is given
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loadingKey],
  )

  return (
    <>
      <ApprovalFilters list={list} statuses={STATUSES} dateBys={DATE_BYS} withCharge />
      <ApprovalTable
        phone={{ title: 'party', badge: 'billState', main: ['beNo', 'beDate', 'toPay', 'paid', 'filedBy'] }}
        list={list}
        columns={columns}
        noun="jobs"
        emptyText="No job for these filters"
      />
      <PayDialog
        open={Boolean(paying)}
        lines={paying?.lines || []}
        subtitle={
          paying
            ? `${paying.row.recordType === 'export' ? 'SB' : 'BE'} ${paying.row.beNo} · ${paying.row.beDate} · ${paying.row.party || ''}`
            : ''
        }
        recordType={paying?.row.recordType}
        id={paying?.row.shipmentId}
        onPaid={() => {
          setPaying(null)
          list.reload()
          onChanged()
        }}
        onClose={() => setPaying(null)}
      />
    </>
  )
}
