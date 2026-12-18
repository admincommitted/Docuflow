import { useMemo, useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { Badge, Hint, IconButton } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { errorMessage } from '@/utils/axiosInstance'
import { approveExpenseLines } from './approvalsApi'
import {
  ApprovalFilters,
  ApprovalTable,
  ByOnCell,
  JOB_COLUMNS,
  OpenJobButton,
  money,
  useApprovalList,
} from './approvalList'

// Expense approval (old Expense Approval > Pending / Approved / Rejected): one row per job. Lines are approved or
// rejected on the job's Expense Filling page ("Open"); a job's waiting lines can also be approved here in one go.

const STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
]

function CountCell({ count, amount, variant }) {
  if (!count) return <span className="tw:text-muted-foreground">—</span>
  return (
    <span className="tw:inline-flex tw:items-center tw:gap-1.5">
      <Badge variant={variant}>{count}</Badge>
      <span className="tw:tabular-nums">{money(amount)}</span>
    </span>
  )
}

export default function ExpensesTab({ onChanged }) {
  const list = useApprovalList('expenses')
  const [confirming, setConfirming] = useState(null)
  const [busy, setBusy] = useState(false)
  const { reload } = list

  const approveAll = async () => {
    setBusy(true)
    try {
      const result = await approveExpenseLines(confirming.recordType, confirming.shipmentId)
      notify.success(result.message, { description: `BE / SB ${confirming.beNo} · ${confirming.beDate}` })
      setConfirming(null)
      reload()
      onChanged()
    } catch (error) {
      notify.error('Not approved', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'action',
        header: 'Action',
        cell: (row) => (
          <span className="tw:flex tw:items-center tw:gap-1">
            <OpenJobButton row={row} back="expenses" />
            {row.pendingCount > 0 && row.shipmentId && (
              <IconButton
                icon={CheckCheck}
                label={`Approve all ${row.pendingCount} waiting line(s)`}
                size="icon-sm"
                variant="outline"
                className="tw:text-success"
                onClick={() => setConfirming(row)}
              />
            )}
          </span>
        ),
      },
      ...JOB_COLUMNS,
      {
        key: 'pending',
        header: 'Waiting',
        cell: (row) => <CountCell count={row.pendingCount} amount={row.pendingAmount} variant="warning" />,
      },
      {
        key: 'approved',
        header: 'Approved',
        cell: (row) => <CountCell count={row.approvedCount} amount={row.approvedAmount} variant="success" />,
      },
      {
        key: 'rejected',
        header: 'Rejected',
        cell: (row) => <CountCell count={row.rejectedCount} amount={row.rejectedAmount} variant="danger" />,
      },
      { key: 'filedBy', header: 'Filed by', cell: (row) => <ByOnCell by={row.filedBy} on={row.sentAt} /> },
      {
        key: 'action-by',
        header: 'Last action',
        cell: (row) =>
          row.actionBy ? (
            <Hint text="The director's last approve / reject on this job">
              <span>
                <ByOnCell by={row.actionBy} on={row.actionAt} />
              </span>
            </Hint>
          ) : (
            <span className="tw:text-muted-foreground">—</span>
          ),
      },
    ],
    [],
  )

  return (
    <>
      <ApprovalFilters list={list} statuses={STATUSES} withExpenseBy />
      <ApprovalTable
        phone={{ title: 'party', badge: 'recordType', main: ['beNo', 'beDate', 'pending', 'approved', 'filedBy'] }}
        list={list}
        columns={columns}
        noun="jobs"
        emptyText="No job for these filters"
      />
      <ConfirmDialog
        open={Boolean(confirming)}
        title={`Approve ${confirming?.pendingCount || ''} line(s)`}
        description={
          confirming
            ? `BE / SB ${confirming.beNo} · ${confirming.beDate} · ${money(confirming.pendingAmount)} · ${confirming.party || ''}`
            : ''
        }
        confirmLabel="Approve all"
        confirmIcon={CheckCheck}
        busy={busy}
        onConfirm={approveAll}
        onClose={() => setConfirming(null)}
      />
    </>
  )
}
