import { useMemo, useState } from 'react'
import { Check, CheckCheck, FileText, Undo2 } from 'lucide-react'
import { Badge, Button, Hint, IconButton } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import ReasonDialog from '@/pages/Expense/ReasonDialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab } from '@/utils/fileDownload'
import {
  approveBill,
  approveConsoleBill,
  bulkApproveBills,
  fetchConsoleBillFile,
  reviseConsoleBill,
} from './approvalsApi'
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

// Bill approval (old Bill Approval > Pending / Approved / Revised / Bulk approve panel + Break bulk bill approval): one
// row per job, or per break bulk (console) shipment with Source = Break bulk. A job's bill is approved here (one or
// the ticked ones) or on its Expense Filling page ("Open"); a break bulk bill is approved or sent back here.

const STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'revised', label: 'Revised' },
  { value: 'all', label: 'All' },
]

const SOURCES = [
  { value: 'jobs', label: 'Jobs' },
  { value: 'console', label: 'Break bulk' },
]

const MAX_BULK = 200
const FAILED_SHOWN = 3

const muted = <span className="tw:text-muted-foreground">—</span>

function StateBadge({ row }) {
  const state = BILL_STATES[row.state] || BILL_STATES.billed
  const badge = <Badge variant={state.variant}>{state.label}</Badge>
  if (row.state === 'revised' && row.instruction)
    return (
      <Hint text={row.instruction}>
        <span>{badge}</span>
      </Hint>
    )
  return badge
}

const BILL_COLUMNS = [
  { key: 'billNo', header: 'Bill no', cell: (row) => row.billNo || '—' },
  { key: 'billAmount', header: 'Bill amount', align: 'right', cell: (row) => money(row.billAmount) },
  { key: 'billedBy', header: 'Billed by', cell: (row) => <ByOnCell by={row.billedBy} on={row.billedAt} /> },
  { key: 'state', header: 'Status', cell: (row) => <StateBadge row={row} /> },
  {
    key: 'approvedBy',
    header: 'Approved',
    cell: (row) => (row.state === 'approved' ? <ByOnCell by={row.approvedBy} on={row.approvedAt} /> : muted),
  },
]

const CONSOLE_COLUMNS = [
  { key: 'shipmentNo', header: 'Shipment no', className: 'tw:font-semibold' },
  { key: 'shipmentDate', header: 'Shipment date' },
  { key: 'docketNo', header: 'Docket', cell: (row) => row.docketNo || '—' },
  {
    key: 'client',
    header: 'Client',
    cell: (row) => (
      <span className="tw:flex tw:max-w-[240px] tw:flex-col tw:leading-tight" title={row.client || ''}>
        <span className="tw:truncate">{row.client || '—'}</span>
        {row.subClient && <span className="tw:truncate tw:text-[11px] tw:text-muted-foreground">{row.subClient}</span>}
      </span>
    ),
  },
  {
    key: 'mawbNo',
    header: 'MAWB',
    cell: (row) => (
      <span className="tw:flex tw:flex-col tw:leading-tight">
        <span>{row.mawbNo || '—'}</span>
        <span className="tw:text-[11px] tw:text-muted-foreground">{row.mawbDate || ''}</span>
      </span>
    ),
  },
  { key: 'hawbQuantity', header: 'HAWB qty', align: 'right', cell: (row) => row.hawbQuantity || '—' },
]

const canTick = (row) => row.state === 'pending' && Boolean(row.shipmentId && row.recordType)
const billLabel = (row) => (row.billNo ? `Bill ${row.billNo}` : 'Bill')

export default function BillsTab({ onChanged }) {
  const list = useApprovalList('bills')
  const { applied, result, reload } = list
  const isConsole = applied.source === 'console'
  const selectable = !isConsole && applied.status === 'pending'
  // the ticks belong to the loaded page: a new page / reload starts with none
  const [tickState, setTickState] = useState({ result: null, keys: [] })
  const ticked = tickState.result === result ? tickState.keys : []
  const setTicked = (update) => setTickState({ result, keys: typeof update === 'function' ? update(ticked) : update })
  const [confirming, setConfirming] = useState(null)
  const [revising, setRevising] = useState(null)
  const [busy, setBusy] = useState(false)

  const tickable = useMemo(() => result.rows.filter(canTick), [result.rows])
  const tickedRows = tickable.filter((row) => ticked.includes(row.key))
  const tickedTotal = tickedRows.reduce((sum, row) => sum + (row.billAmount || 0), 0)

  const selection = selectable
    ? {
        keys: ticked,
        onToggle: (key) => {
          if (!tickable.some((row) => row.key === key)) return
          setTicked((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))
        },
        onToggleAll: () =>
          setTicked((current) => (current.length === tickable.length ? [] : tickable.map((row) => row.key))),
      }
    : undefined

  const done = () => {
    setConfirming(null)
    reload()
    onChanged()
  }

  const approveOne = async () => {
    const { row } = confirming
    setBusy(true)
    try {
      const response = row.id ? await approveConsoleBill(row.id) : await approveBill(row.recordType, row.shipmentId)
      notify.success(response.message, { description: `${billLabel(row)} · ${money(row.billAmount)}` })
      done()
    } catch (error) {
      notify.error('Bill not approved', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  const approveTicked = async () => {
    setBusy(true)
    try {
      const items = tickedRows.map((row) => ({ recordType: row.recordType, id: row.shipmentId }))
      const { data } = await bulkApproveBills(items)
      if (data.failed.length) {
        const shown = data.failed.slice(0, FAILED_SHOWN).map((item) => `${item.beNo || item.id}: ${item.message}`)
        const more = data.failed.length > FAILED_SHOWN ? [`+${data.failed.length - FAILED_SHOWN} more`] : []
        notify.warning(`${data.approved.length} approved, ${data.failed.length} not`, {
          description: [...shown, ...more].join(' · '),
        })
      } else notify.success(`${data.approved.length} bill(s) approved`)
      done()
    } catch (error) {
      notify.error('Bills not approved', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  const revise = async (instruction) => {
    try {
      const response = await reviseConsoleBill(revising.id, instruction)
      notify.success(response.message, { description: `Shipment ${revising.shipmentNo}` })
      setRevising(null)
      reload()
      onChanged()
    } catch (error) {
      notify.error('Bill not sent back', { description: errorMessage(error) })
    }
  }

  const openFile = async (row) => {
    try {
      await openBlobInNewTab(() => fetchConsoleBillFile(row.id))
    } catch (error) {
      notify.error('Bill not opened', { description: await blobErrorMessage(error) })
    }
  }

  const approveIcon = (row) => (
    <IconButton
      icon={Check}
      label="Approve bill"
      size="icon-sm"
      variant="success"
      onClick={() => setConfirming({ row })}
    />
  )

  const columns = isConsole
    ? [
        {
          key: 'action',
          header: 'Action',
          cell: (row) => (
            <span className="tw:flex tw:items-center tw:gap-1">
              {row.state === 'pending' && approveIcon(row)}
              {row.state === 'pending' && (
                <IconButton
                  icon={Undo2}
                  label="Revise (send back to billing)"
                  size="icon-sm"
                  variant="destructive"
                  onClick={() => setRevising(row)}
                />
              )}
              {row.hasFile && (
                <IconButton
                  icon={FileText}
                  label="Bill file"
                  size="icon-sm"
                  variant="outline"
                  onClick={() => openFile(row)}
                />
              )}
              {row.state !== 'pending' && !row.hasFile && muted}
            </span>
          ),
        },
        ...CONSOLE_COLUMNS,
        ...BILL_COLUMNS,
      ]
    : [
        {
          key: 'action',
          header: 'Action',
          cell: (row) => (
            <span className="tw:flex tw:items-center tw:gap-1">
              <OpenJobButton row={row} back="bills" />
              {canTick(row) && approveIcon(row)}
            </span>
          ),
        },
        ...JOB_COLUMNS,
        ...BILL_COLUMNS,
      ]

  const toolbar = selectable && (
    <Button
      variant="success"
      disabled={!tickedRows.length || tickedRows.length > MAX_BULK}
      disabledHint={tickedRows.length ? `Tick at most ${MAX_BULK} bills at a time` : 'Tick the bills to approve first'}
      onClick={() => setConfirming({ bulk: true })}
    >
      <CheckCheck /> Approve selected ({tickedRows.length})
    </Button>
  )

  const confirmRow = confirming?.row
  const rowDescription = confirmRow
    ? [
        billLabel(confirmRow),
        money(confirmRow.billAmount),
        confirmRow.id ? `Shipment ${confirmRow.shipmentNo}` : `BE / SB ${confirmRow.beNo}`,
        confirmRow.party || confirmRow.client || '',
      ]
        .filter(Boolean)
        .join(' · ')
    : ''

  return (
    <>
      <ApprovalFilters list={list} statuses={STATUSES} sources={SOURCES} />
      <ApprovalTable
        phone={
          isConsole
            ? { title: 'client', main: ['shipmentNo', 'shipmentDate', 'mawbNo', 'hawbQuantity'] }
            : { title: 'party', badge: 'state', main: ['beNo', 'billNo', 'billAmount', 'billedBy'] }
        }
        list={list}
        columns={columns}
        noun={isConsole ? 'shipments' : 'jobs'}
        emptyText="No bill for these filters"
        toolbar={toolbar}
        selection={selection}
      />
      <ConfirmDialog
        open={Boolean(confirming)}
        title={confirming?.bulk ? `Approve ${tickedRows.length} bill(s)` : 'Approve bill'}
        description={confirming?.bulk ? `Total bill amount ${money(tickedTotal)}` : rowDescription}
        confirmLabel="Approve"
        confirmIcon={confirming?.bulk ? CheckCheck : Check}
        busy={busy}
        onConfirm={confirming?.bulk ? approveTicked : approveOne}
        onClose={() => setConfirming(null)}
      />
      <ReasonDialog
        open={Boolean(revising)}
        title="Revise bill"
        description={
          revising
            ? `${billLabel(revising)} · ${money(revising.billAmount)} · Shipment ${revising.shipmentNo} · goes back to billing`
            : ''
        }
        label="Instruction"
        placeholder={`Bill No. ${revising?.billNo || ''}, revise for ...`}
        confirmLabel="Send back"
        confirmIcon={Undo2}
        onConfirm={revise}
        onClose={() => setRevising(null)}
      />
    </>
  )
}
