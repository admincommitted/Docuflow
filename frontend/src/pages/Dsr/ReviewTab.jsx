import { useCallback, useMemo, useState } from 'react'
import { Badge, Button, IconButton } from '@/components/ui'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { notify } from '@/components/ui/notify'
import { CalendarCheck, ListChecks, Lock, Pencil, Undo2 } from 'lucide-react'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import axiosInstance, { errorMessage, prefetchApi } from '@/utils/axiosInstance'
import DsrFormDialog from './DsrFormDialog'
import StatusUpdateDialog from './StatusUpdateDialog'
import {
  ByOnCell,
  DaysBadge,
  DsrFilterForm,
  LastUpdateCell,
  ListTable,
  PriorityFlag,
  StatusCell,
  TextCell,
  blankFilters,
  dmy,
  requestParams,
  useDsrList,
} from './dsrList'

// Review (old DSR > Review, "Review Checklist"): the open DSRs. Opens with the signed-in user's DSRs like the old
// page; "All users" shows everyone's. Row actions: daily status update, edit form, close.
// Plan / Return (old Operation Status, page key dsr-plan): tick open DSRs of the last 6 months and plan them to
// yourself, or return planned ones (your own; ADMIN / DIRECTOR any).

const QUICK_FILTER_KEYS = [
  'jobId',
  'clientName',
  'importer',
  'boeNo',
  'boeStatus',
  'trackingId',
  'hawb',
  'mawb',
  'plannedBy',
]

const PLANNED_CHIPS = [
  { value: 'all', label: 'All' },
  { value: 'mine', label: 'Planned by me' },
  { value: 'others', label: 'Planned by others' },
  { value: 'none', label: 'Not planned' },
]

const RETURN_CLASS = 'tw:border-destructive/40 tw:text-destructive tw:hover:bg-destructive/10'

function PlannedChips({ list, setFilters }) {
  const current = list.applied.planned || 'all'
  const pick = (planned) => {
    setFilters((filters) => ({ ...filters, planned }))
    list.search({ ...list.applied, planned })
  }
  const prefetch = (planned) => () =>
    prefetchApi('/dsr/open', { ...requestParams({ ...list.applied, planned }), page: 1, pageSize: list.pageSize })
  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-1" role="group" aria-label="Planned">
      {PLANNED_CHIPS.map((chip) => (
        <Button
          key={chip.value}
          variant={current === chip.value ? 'default' : 'outline'}
          aria-pressed={current === chip.value}
          onClick={() => current !== chip.value && pick(chip.value)}
          onMouseEnter={prefetch(chip.value)}
          onFocus={prefetch(chip.value)}
        >
          {chip.label}
        </Button>
      ))}
    </div>
  )
}

export default function ReviewTab() {
  const me = useAuthStore((state) => state.user?.name || '')
  const myId = useAuthStore((state) => state.user?.id)
  const fullAccess = useAuthStore((state) =>
    (state.user?.roles || []).some((role) => role === 'ADMIN' || role === 'DIRECTOR'),
  )
  const pages = useAuthStore((state) => state.pages)
  const canPlanPage = pages.includes(PAGES.dsrPlan)
  const canReviewPage = pages.includes(PAGES.dsrReview)
  const defaults = useMemo(() => blankFilters(me), [me])
  const list = useDsrList('open', defaults)
  // ticks belong to the loaded page: a new page / reload starts with none
  const [tickState, setTickState] = useState({ rows: null, keys: [] })
  const [planning, setPlanning] = useState(false)
  const [statusId, setStatusId] = useState(null)
  const [editId, setEditId] = useState(null)
  const [closing, setClosing] = useState(null)
  const [busy, setBusy] = useState(false)

  const closeStatus = useCallback(() => setStatusId(null), [])
  const closeEdit = useCallback(() => setEditId(null), [])
  const { reload } = list
  const rows = list.result.rows

  const ticked = tickState.rows === rows ? tickState.keys : []
  const setTicked = (change) => setTickState({ rows, keys: change(ticked) })

  const canPlanRow = useCallback((row) => row.inPlanWindow && !row.plannedBy, [])
  const canReturnRow = useCallback(
    (row) => row.inPlanWindow && Boolean(row.plannedBy) && (fullAccess || row.plannedById === myId),
    [fullAccess, myId],
  )

  const changePlanning = useCallback(
    async (action, ids) => {
      setPlanning(true)
      try {
        const { data } = await axiosInstance.post(`/dsr/${action}`, { ids })
        notify.success(data.message || (action === 'plan' ? 'Planned' : 'Returned'))
        reload()
      } catch (error) {
        notify.error(action === 'plan' ? 'Not planned' : 'Not returned', { description: errorMessage(error) })
      } finally {
        setPlanning(false)
      }
    },
    [reload],
  )

  const tickedRows = rows.filter((row) => ticked.includes(row.id))
  const allPlannable = tickedRows.length > 0 && tickedRows.every(canPlanRow)
  const allReturnable = tickedRows.length > 0 && tickedRows.every(canReturnRow)
  const selection = canPlanPage
    ? {
        keys: ticked,
        onToggle: (id) => setTicked((keys) => (keys.includes(id) ? keys.filter((key) => key !== id) : [...keys, id])),
        onToggleAll: () => setTicked((keys) => (keys.length === rows.length ? [] : rows.map((row) => row.id))),
      }
    : undefined

  const confirmClose = async () => {
    setBusy(true)
    try {
      const { data } = await axiosInstance.post(`/dsr/${closing.row.id}/close`, { force: Boolean(closing.warning) })
      if (!data.data.closed) {
        // the release date was cleared since the list loaded: ask once more
        setClosing((current) => ({ ...current, warning: data.data.warning }))
        return
      }
      notify.success('DSR closed', { description: `Job ${closing.row.jobId || closing.row.id}` })
      setClosing(null)
      reload()
    } catch (error) {
      notify.error('DSR not closed', { description: errorMessage(error) })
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
          <span className="tw:flex tw:items-center tw:gap-0.5">
            {canReviewPage && (
              <>
                <IconButton
                  icon={ListChecks}
                  label="Update status"
                  size="icon-sm"
                  onClick={() => setStatusId(row.id)}
                />
                <IconButton icon={Pencil} label="Edit DSR form" size="icon-sm" onClick={() => setEditId(row.id)} />
                <IconButton
                  icon={Lock}
                  label="Close DSR"
                  size="icon-sm"
                  className="tw:text-destructive tw:hover:bg-destructive/10"
                  onClick={() =>
                    setClosing({
                      row,
                      warning: row.releaseDt?.trim() ? '' : 'The release date is empty. Close this DSR anyway?',
                    })
                  }
                />
              </>
            )}
            {canPlanPage && canPlanRow(row) && (
              <IconButton
                icon={CalendarCheck}
                label="Plan to me"
                size="icon-sm"
                className="tw:text-success tw:hover:bg-success/10"
                disabled={planning}
                onClick={() => changePlanning('plan', [row.id])}
              />
            )}
            {canPlanPage && canReturnRow(row) && (
              <IconButton
                icon={Undo2}
                label="Return from planning"
                size="icon-sm"
                className="tw:text-destructive tw:hover:bg-destructive/10"
                disabled={planning}
                onClick={() => changePlanning('return', [row.id])}
              />
            )}
          </span>
        ),
      },
      { key: 'jobId', header: 'Job Id', className: 'tw:font-semibold' },
      { key: 'clientName', header: 'Party', cell: (row) => <TextCell value={row.clientName} /> },
      { key: 'importer', header: 'Importer / exporter', cell: (row) => <TextCell value={row.importer} /> },
      { key: 'boeNo', header: 'BE / SB No' },
      { key: 'boeDate', header: 'BE / SB date', cell: (row) => dmy(row.boeDate) },
      {
        key: 'boeStatus',
        header: 'Current status',
        maxWidth: 260,
        cell: (row) => <StatusCell step={row.statusStep} text={row.boeStatus} />,
      },
      {
        key: 'lastUpdate',
        header: 'Last update',
        maxWidth: 270,
        cell: (row) => <LastUpdateCell update={row.lastUpdate} />,
      },
      {
        key: 'totalDays',
        header: 'Days',
        title: 'Days from created to release (or today)',
        cell: (row) => <DaysBadge days={row.totalDays} />,
      },
      { key: 'isPriority', header: 'Priority', cell: (row) => <PriorityFlag on={row.isPriority} /> },
      {
        key: 'plannedBy',
        header: 'Planned',
        title: 'Field user who planned this DSR',
        cell: (row) =>
          row.plannedBy ? (
            <Badge variant={row.plannedById === myId ? 'success' : 'neutral'}>{row.plannedBy}</Badge>
          ) : null,
      },
      { key: 'trackingId', header: 'Docket' },
      { key: 'hawb', header: 'HAWB', cell: (row) => <TextCell value={row.hawb} width="tw:max-w-[140px]" /> },
      { key: 'docRecDt', header: 'Docs rec.', cell: (row) => dmy(row.docRecDt) },
      { key: 'checklistSendDate', header: 'Checklist sent', cell: (row) => dmy(row.checklistSendDate) },
      { key: 'approveDate', header: 'Approval', cell: (row) => dmy(row.approveDate) },
      { key: 'releaseDt', header: 'Release', cell: (row) => dmy(row.releaseDt) },
      {
        key: 'recordType',
        header: 'Type',
        cell: (row) => row.recordType && <Badge variant="neutral">{row.recordType}</Badge>,
      },
      { key: 'created', header: 'Created', cell: (row) => <ByOnCell by={row.createdBy} on={row.created} /> },
      { key: 'updated', header: 'Updated', cell: (row) => <ByOnCell by={row.updatedBy} on={row.updated} /> },
    ],
    [canReviewPage, canPlanPage, canPlanRow, canReturnRow, changePlanning, planning, myId],
  )

  const actions = (
    <>
      <PlannedChips list={list} setFilters={list.setFilters} />
      {canPlanPage && (
        <span className="tw:flex tw:items-center tw:gap-1">
          <IconButton
            icon={CalendarCheck}
            variant="success"
            label={
              allPlannable
                ? `Plan ${tickedRows.length} ticked to me`
                : !tickedRows.length
                  ? 'Plan to me: first tick the DSRs to plan (open, last 6 months, not planned yet)'
                  : `Can't plan: ${tickedRows.filter((row) => !canPlanRow(row)).length} ticked DSR(s) are already planned or older than 6 months. Untick them.`
            }
            disabled={!allPlannable || planning}
            onClick={() => changePlanning('plan', ticked)}
          />
          <IconButton
            icon={Undo2}
            variant="outline"
            className={RETURN_CLASS}
            label={
              allReturnable
                ? `Return ${tickedRows.length} ticked`
                : !tickedRows.length
                  ? `Return: first tick the DSRs to send back (${fullAccess ? 'planned ones' : 'ones you planned'})`
                  : `Can't return: ${tickedRows.filter((row) => !canReturnRow(row)).length} ticked DSR(s) are ${fullAccess ? 'not planned' : 'not planned by you'}. Untick them.`
            }
            disabled={!allReturnable || planning}
            onClick={() => changePlanning('return', ticked)}
          />
          {ticked.length > 0 && <Badge variant="neutral">{ticked.length} ticked</Badge>}
        </span>
      )}
    </>
  )

  return (
    <>
      <DsrFilterForm
        filters={list.filters}
        setFilters={list.setFilters}
        onSearch={list.search}
        onClear={list.clear}
        loading={list.loading}
        me={me}
        dateLabel="Created"
      />
      <ListTable
        phone={{
          title: 'clientName',
          badge: 'boeStatus',
          main: ['jobId', 'boeNo', 'boeDate', 'totalDays', 'lastUpdate'],
        }}
        list={list}
        columns={columns}
        noun="open DSRs"
        quickFilterKeys={QUICK_FILTER_KEYS}
        emptyText="No open DSR for these filters"
        actions={actions}
        selection={selection}
      />
      <StatusUpdateDialog id={statusId} onClose={closeStatus} onSaved={reload} />
      <DsrFormDialog id={editId} open={Boolean(editId)} onClose={closeEdit} onSaved={reload} />
      <ConfirmDialog
        open={Boolean(closing)}
        title={`Close DSR${closing?.row.jobId ? ` · Job ${closing.row.jobId}` : ''}`}
        description="It moves to the Close DSR tab (it can be reopened there)."
        warning={closing?.warning}
        confirmLabel="Close DSR"
        confirmIcon={Lock}
        busy={busy}
        onConfirm={confirmClose}
        onClose={() => setClosing(null)}
      />
    </>
  )
}
