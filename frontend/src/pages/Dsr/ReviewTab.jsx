import { useCallback, useMemo, useState } from 'react'
import { Badge, IconButton } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { ListChecks, Lock, Pencil } from 'lucide-react'
import { useAuthStore } from '@/store'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import DsrFormDialog from './DsrFormDialog'
import StatusUpdateDialog from './StatusUpdateDialog'
import {
  ByOnCell,
  ConfirmDialog,
  DaysBadge,
  DsrFilterForm,
  LastUpdateCell,
  ListTable,
  PriorityFlag,
  StatusCell,
  TextCell,
  blankFilters,
  dmy,
  useDsrList,
} from './dsrList'

// Review (old DSR > Review, "Review Checklist"): the open DSRs. Opens with the signed-in user's DSRs like the old
// page; "All users" shows everyone's. Row actions: daily status update, edit form, close.

const QUICK_FILTER_KEYS = ['jobId', 'clientName', 'importer', 'boeNo', 'boeStatus', 'trackingId', 'hawb', 'mawb']

export default function ReviewTab() {
  const me = useAuthStore((state) => state.user?.name || '')
  const defaults = useMemo(() => blankFilters(me), [me])
  const list = useDsrList('open', defaults)
  const [statusId, setStatusId] = useState(null)
  const [editId, setEditId] = useState(null)
  const [closing, setClosing] = useState(null)
  const [busy, setBusy] = useState(false)

  const closeStatus = useCallback(() => setStatusId(null), [])
  const closeEdit = useCallback(() => setEditId(null), [])
  const { reload } = list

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
            <IconButton icon={ListChecks} label="Update status" size="icon-sm" onClick={() => setStatusId(row.id)} />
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
    [],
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
        list={list}
        columns={columns}
        noun="open DSRs"
        quickFilterKeys={QUICK_FILTER_KEYS}
        emptyText="No open DSR for these filters"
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
