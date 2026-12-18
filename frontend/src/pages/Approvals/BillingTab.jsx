import { useEffect, useMemo, useState } from 'react'
import { Eraser, Layers, LoaderCircle, ReceiptText, Search, Send, SquareMinus, SquarePlus } from 'lucide-react'
import FilterForm, { datesText } from '@/components/common/FilterForm'
import {
  Badge,
  Button,
  DateInput,
  FormField,
  IconButton,
  Input,
  SearchSelect,
  Segmented,
  SelectBox,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import MakeBillDialog from '@/pages/Expense/MakeBillDialog'
import { fetchExpenseFile } from '@/pages/Expense/expenseApi'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { useAuthStore } from '@/store/authStore'
import { daysAgo } from '@/utils/dates'
import { errorMessage, prefetchApi } from '@/utils/axiosInstance'
import { ApprovalTable, ByOnCell, JOB_COLUMNS, OpenJobButton, money, useApprovalList } from './approvalList'
import { fetchBillingOptions, sendBillForApproval, sendBillsForApproval, setBulkMark } from './approvalsApi'

// Billing (old Billing > Unbilled Docket / Bulk Unbilled Docket / Close Work / Bill Upload panel): one row per job with
// paid lines sent to billing. Make bill (one job, from the row or on the job's page), send for approval, and bulk bills:
// mark jobs for bulk, then one receipt for the ticked jobs of one party.

const CHIPS = [
  { value: 'unbilled', label: 'Unbilled' },
  { value: 'bulk', label: 'Bulk marked' },
  { value: 'billed', label: 'Billed – not sent' },
  { value: 'pending', label: 'Waiting approval' },
  { value: 'revised', label: 'Revised' },
  { value: 'approved', label: 'Approved' },
  { value: 'all', label: 'All' },
]
const CHIP_BADGE = {
  unbilled: { label: 'Unbilled', variant: 'neutral' },
  bulk: { label: 'Bulk marked', variant: 'info' },
  billed: { label: 'Not sent', variant: 'neutral' },
  pending: { label: 'Waiting approval', variant: 'warning' },
  revised: { label: 'Revised', variant: 'danger' },
  approved: { label: 'Approved', variant: 'success' },
}
const DIVISIONS = [
  { value: 'AI', label: 'Air import' },
  { value: 'AE', label: 'Air export' },
  { value: 'SI', label: 'Sea import' },
  { value: 'SE', label: 'Sea export' },
]
const DEFAULT_DAYS = 60
// closing an expense filling needs the record type's page (as the filling's own close button)
const CLOSE_PAGE = { import: 'import-operation', export: 'export-operation' }
const GREEN = 'tw:border-green-600/50 tw:text-green-600 tw:hover:bg-green-500/10 tw:hover:text-green-700'

const blankBillingFilters = (status = 'unbilled') => ({
  status,
  search: '',
  branch: '',
  division: '',
  party: '',
  from: daysAgo(DEFAULT_DAYS),
  to: '',
})

const canMake = (row) =>
  ['unbilled', 'bulk', 'revised'].includes(row.chip) && !row.draftCount && !row.directorCount && !row.unpaidCount
const canSend = (row) => row.chip === 'billed' && row.isClosed
const itemOf = (row) => ({ recordType: row.recordType, id: row.shipmentId })
const jobText = (row) => `${row.recordType === 'export' ? 'SB' : 'BE'} ${row.beNo}`

/** What stops a bill on this job, in words */
function notReady(row) {
  const parts = []
  if (row.draftCount) parts.push(`${row.draftCount} not sent`)
  if (row.directorCount) parts.push(`${row.directorCount} with director`)
  if (row.unpaidCount) parts.push(`${row.unpaidCount} not paid`)
  return parts
}

function BillingFilters({ list, options }) {
  const { filters, setFilters, search, clear, loading } = list
  const set = (name) => (value) => setFilters((current) => ({ ...current, [name]: value ?? '' }))
  const partyOptions = useMemo(() => options.parties.map((name) => ({ value: name, label: name })), [options.parties])
  const submit = (event) => {
    event.preventDefault()
    search(filters)
  }
  return (
    <FilterForm
      summary={datesText(filters.from, filters.to)}
      onSubmit={submit}
      className="tw:flex tw:flex-wrap tw:items-end tw:gap-x-2 tw:gap-y-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5"
    >
      <FormField label="Sent to billing from" className="tw:w-32">
        <DateInput
          value={filters.from}
          onValueChange={set('from')}
          minDate={daysAgo(365)}
          maxDate={filters.to || undefined}
        />
      </FormField>
      <FormField label="To" className="tw:w-28">
        <DateInput value={filters.to} onValueChange={set('to')} minDate={filters.from || undefined} />
      </FormField>
      <FormField label="Branch" className="tw:w-24">
        <SelectBox
          options={options.branches}
          value={filters.branch}
          onValueChange={set('branch')}
          placeholder="All"
          clearable
          clearLabel="All"
        />
      </FormField>
      <FormField label="Division" className="tw:w-28">
        <SelectBox
          options={DIVISIONS}
          value={filters.division}
          onValueChange={set('division')}
          placeholder="All"
          clearable
          clearLabel="All"
        />
      </FormField>
      <FormField label="Party" className="tw:w-56 tw:max-w-full">
        <SearchSelect
          options={partyOptions}
          value={filters.party}
          onValueChange={set('party')}
          placeholder="All parties"
        />
      </FormField>
      <FormField label="Search" className="phone-search tw:w-52 tw:max-w-full">
        <Input
          leftIcon={Search}
          placeholder="BE / SB, job, docket, bill no..."
          value={filters.search}
          maxLength={100}
          onChange={(event) => set('search')(event.target.value)}
        />
      </FormField>
      <div className="tw:flex tw:items-center tw:gap-1.5">
        <Button type="submit" variant="default" disabled={loading}>
          {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
        </Button>
        <Button type="button" variant="outline" onClick={clear}>
          <Eraser /> Clear
        </Button>
      </div>
    </FilterForm>
  )
}

export default function BillingTab({ onChanged }) {
  const list = useApprovalList('billing', 'unbilled', blankBillingFilters)
  const { applied, result, reload, search } = list
  const [options, setOptions] = useState({ parties: [], branches: [] })
  const pages = useAuthStore((state) => state.pages)
  const [tickState, setTickState] = useState({ result: null, keys: [], hint: '' })
  const ticked = tickState.result === result ? tickState.keys : []
  const tickHint = tickState.result === result ? tickState.hint : ''
  const setTicked = (update, hint = '') =>
    setTickState({ result, keys: typeof update === 'function' ? update(ticked) : update, hint })
  const [making, setMaking] = useState(null)
  const [bulkBilling, setBulkBilling] = useState(false)
  const [confirming, setConfirming] = useState(null)
  const [busy, setBusy] = useState('')
  const counts = result.counts || {}

  useEffect(() => {
    let live = true
    fetchBillingOptions({ from: applied.from || undefined, to: applied.to || undefined })
      .then((data) => live && setOptions(data))
      .catch(() => live && setOptions({ parties: [], branches: [] }))
    return () => {
      live = false
    }
  }, [applied.from, applied.to])

  const tickedRows = result.rows.filter((row) => ticked.includes(row.key))
  const tickParties = [...new Set(tickedRows.map((row) => row.agent || ''))]
  // Bulk marked: one bulk bill is for one party, so ticking a job ticks every bulk job of its party on the page (and
  // unticks the other parties'); unticking takes off only that job
  const toggleBulkParty = (row) => {
    const sameParty = result.rows.filter((other) => other.chip === 'bulk' && (other.agent || '') === (row.agent || ''))
    const hint = sameParty.length > 1 ? `Ticked all ${sameParty.length} jobs of ${row.agent || 'this party'}` : ''
    setTicked(
      sameParty.map((other) => other.key),
      hint,
    )
  }
  const selection = {
    keys: ticked,
    onToggle: (key) => {
      const row = result.rows.find((item) => item.key === key)
      if (applied.status === 'bulk' && row?.chip === 'bulk' && !ticked.includes(key)) return toggleBulkParty(row)
      setTicked((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))
    },
    onToggleAll: () =>
      setTicked((current) => (current.length === result.rows.length ? [] : result.rows.map((row) => row.key))),
  }

  const changed = () => {
    setTicked([])
    reload()
    onChanged()
  }

  // Make bill straight from the list: the job's lines are checked again (usually already loaded on hover)
  const startBill = async (row) => {
    setBusy(row.key)
    try {
      const file = await fetchExpenseFile(row.recordType, row.shipmentId)
      const paid = file.expenses.filter((line) => line.stage === 'billPending')
      if (!paid.length) return notify.info('No paid line to bill on this job')
      const isClosed = Boolean(file.shipment.isClosed)
      setMaking({ row, isClosed, canClose: !isClosed && Boolean(file.canEdit) })
    } catch (error) {
      notify.error('Job not loaded', { description: errorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  const sendOne = async (row) => {
    setBusy(row.key)
    try {
      const data = await sendBillForApproval(row.recordType, row.shipmentId)
      notify.success(data.message, { description: jobText(row) })
      changed()
    } catch (error) {
      notify.error('Bill not sent', { description: errorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  const runTicked = async () => {
    const { kind } = confirming
    setBusy(kind)
    try {
      if (kind === 'send') {
        const { data } = await sendBillsForApproval(tickedRows.filter(canSend).map(itemOf))
        if (data.sent.length) notify.success(`${data.sent.length} bill(s) sent for approval`)
        if (data.failed.length)
          notify.warning(`${data.failed.length} not sent`, {
            description: data.failed.map((item) => `${item.beNo}: ${item.message}`).join('\n'),
          })
      } else {
        const marked = kind === 'mark'
        const rows = tickedRows.filter((row) => (marked ? row.chip === 'unbilled' : row.chip === 'bulk'))
        const { data } = await setBulkMark(rows.map(itemOf), marked)
        notify.success(`${data.jobs} job(s) ${marked ? 'marked for bulk bill' : 'taken out of bulk'}`)
      }
      setConfirming(null)
      changed()
    } catch (error) {
      notify.error('Not done', { description: errorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  const markable = tickedRows.filter((row) => row.chip === 'unbilled').length
  const unmarkable = tickedRows.filter((row) => row.chip === 'bulk').length
  const sendable = tickedRows.filter(canSend).length
  const bulkReady =
    tickedRows.length > 1 && tickedRows.every((row) => row.chip === 'bulk' && canMake(row)) && tickParties.length === 1
  const bulkHint = !tickedRows.length
    ? 'Tick jobs marked for bulk'
    : tickedRows.some((row) => row.chip !== 'bulk')
      ? 'Tick only jobs marked for bulk'
      : tickParties.length > 1
        ? 'Tick jobs of one party'
        : tickedRows.some((row) => !canMake(row))
          ? 'Some ticked jobs still have lines not paid'
          : tickedRows.length < 2
            ? 'Tick two jobs or more'
            : `One bill for ${tickedRows.length} jobs`

  const toolbar = (
    <span className="tw:flex tw:items-center tw:gap-1">
      {ticked.length > 0 && <Badge variant="outline">{ticked.length} ticked</Badge>}
      {tickHint && <span className="tw:text-[11px] tw:text-muted-foreground">{tickHint}</span>}
      <IconButton
        icon={SquarePlus}
        label={markable ? `Mark ${markable} job(s) for bulk bill` : 'Tick unbilled jobs to mark for bulk bill'}
        variant="outline"
        size="icon-sm"
        disabled={!markable || Boolean(busy)}
        onClick={() => setConfirming({ kind: 'mark', count: markable })}
      />
      <IconButton
        icon={SquareMinus}
        label={unmarkable ? `Take ${unmarkable} job(s) out of bulk` : 'Tick bulk marked jobs to take them out'}
        variant="outline"
        size="icon-sm"
        className="tw:border-destructive/50 tw:text-destructive tw:hover:bg-destructive/10"
        disabled={!unmarkable || Boolean(busy)}
        onClick={() => setConfirming({ kind: 'unmark', count: unmarkable })}
      />
      <IconButton
        icon={Layers}
        label={`Bulk bill: ${bulkHint}`}
        variant="outline"
        size="icon-sm"
        className={GREEN}
        disabled={!bulkReady || Boolean(busy)}
        onClick={() => setBulkBilling(true)}
      />
      <IconButton
        icon={Send}
        label={sendable ? `Send ${sendable} bill(s) for approval` : 'Tick billed jobs with the expense filling closed'}
        variant="outline"
        size="icon-sm"
        className={GREEN}
        disabled={!sendable || Boolean(busy)}
        onClick={() => setConfirming({ kind: 'send', count: sendable })}
      />
    </span>
  )

  const columns = useMemo(
    () => [
      {
        key: 'action',
        header: 'Action',
        cell: (row) => (
          <span className="tw:flex tw:items-center tw:gap-1">
            <OpenJobButton row={row} back="billing" />
            {canMake(row) && row.shipmentId && row.recordType && (
              <IconButton
                icon={busy === row.key ? LoaderCircle : ReceiptText}
                iconClassName={busy === row.key ? 'tw:animate-spin' : ''}
                label={`Make bill · paid ${money(row.paidAmount)}`}
                size="icon-sm"
                variant="outline"
                className={GREEN}
                disabled={Boolean(busy)}
                onMouseEnter={() => prefetchApi(`/expense/${row.recordType}/${row.shipmentId}`)}
                onClick={() => startBill(row)}
              />
            )}
            {canSend(row) && (
              <IconButton
                icon={busy === row.key ? LoaderCircle : Send}
                iconClassName={busy === row.key ? 'tw:animate-spin' : ''}
                label="Send for approval"
                size="icon-sm"
                variant="outline"
                className={GREEN}
                disabled={Boolean(busy)}
                onClick={() => sendOne(row)}
              />
            )}
          </span>
        ),
      },
      ...JOB_COLUMNS,
      {
        key: 'paid',
        header: 'Paid',
        cell: (row) => (
          <span className="tw:inline-flex tw:items-center tw:gap-1.5">
            <Badge variant="success">{row.paidCount}</Badge>
            <span className="tw:tabular-nums">{money(row.paidAmount)}</span>
          </span>
        ),
      },
      {
        key: 'notReady',
        header: 'Not ready',
        cell: (row) => {
          const parts = notReady(row)
          return parts.length ? (
            <span className="tw:flex tw:flex-wrap tw:gap-1">
              {parts.map((part) => (
                <Badge key={part} variant="warning">
                  {part}
                </Badge>
              ))}
            </span>
          ) : (
            <span className="tw:text-muted-foreground">—</span>
          )
        },
      },
      { key: 'sentAt', header: 'Sent to billing', cell: (row) => <ByOnCell on={row.sentAt} /> },
      {
        key: 'isClosed',
        header: 'Expense',
        cell: (row) => <Badge variant={row.isClosed ? 'success' : 'outline'}>{row.isClosed ? 'Closed' : 'Open'}</Badge>,
      },
      {
        key: 'billNo',
        header: 'Bill',
        cell: (row) =>
          row.billNo ? (
            <span className="tw:flex tw:flex-col tw:leading-tight">
              <span>
                {row.billNo} {row.billKind === 'bulk' && <Badge variant="neutral">Bulk</Badge>}
              </span>
              <span className="tw:text-[11px] tw:text-muted-foreground">
                {money(row.billAmount)} · {row.billedBy || ''}
              </span>
            </span>
          ) : (
            <span className="tw:text-muted-foreground">—</span>
          ),
      },
      {
        key: 'chip',
        header: 'Status',
        cell: (row) => {
          const chip = CHIP_BADGE[row.chip] || CHIP_BADGE.unbilled
          return (
            <span title={row.instruction || ''}>
              <Badge variant={chip.variant}>{chip.label}</Badge>
            </span>
          )
        },
      },
    ],
    // the actions only read state setters and the row they are given
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy],
  )

  const chipOptions = CHIPS.map((chip) => ({
    value: chip.value,
    label: counts[chip.value] != null ? `${chip.label} ${counts[chip.value].toLocaleString('en-IN')}` : chip.label,
  }))
  const confirmText = {
    mark: { title: 'Mark for bulk bill', label: 'Mark', icon: SquarePlus },
    unmark: { title: 'Take out of bulk', label: 'Take out', icon: SquareMinus },
    send: { title: 'Send for approval', label: 'Send', icon: Send },
  }[confirming?.kind || 'send']

  return (
    <>
      <BillingFilters list={list} options={options} />
      <Segmented
        options={chipOptions}
        value={applied.status}
        onValueChange={(status) => {
          list.setFilters((current) => ({ ...current, status }))
          search({ ...applied, status })
        }}
        aria-label="Bill status"
        className="tw:max-w-4xl"
      />
      <ApprovalTable
        phone={{ title: 'party', badge: 'chip', main: ['beNo', 'beDate', 'paid', 'billNo', 'sentAt'] }}
        list={list}
        columns={columns}
        noun="jobs"
        emptyText="No job for these filters"
        toolbar={toolbar}
        selection={selection}
      />
      <MakeBillDialog
        open={Boolean(making)}
        job={making ? itemOf(making.row) : null}
        subtitle={making ? `${jobText(making.row)} · ${making.row.beDate} · ${making.row.agent || ''}` : ''}
        canSend={making?.isClosed}
        canClose={making?.canClose}
        onDone={changed}
        onClose={() => setMaking(null)}
      />
      <MakeBillDialog
        open={bulkBilling}
        bulk={{ items: tickedRows.map(itemOf), from: applied.from, to: applied.to }}
        subtitle={`${tickParties[0] || ''} · ${tickedRows.map((row) => row.beNo).join(', ')}`}
        canSend={tickedRows.every((row) => row.isClosed)}
        canClose={tickedRows.every((row) => row.isClosed || pages.includes(CLOSE_PAGE[row.recordType]))}
        onDone={changed}
        onClose={() => setBulkBilling(false)}
      />
      <ConfirmDialog
        open={Boolean(confirming)}
        title={confirmText.title}
        description={`${confirming?.count || 0} job(s)`}
        confirmLabel={confirmText.label}
        confirmIcon={confirmText.icon}
        busy={Boolean(busy)}
        onConfirm={runTicked}
        onClose={() => setConfirming(null)}
      />
    </>
  )
}
