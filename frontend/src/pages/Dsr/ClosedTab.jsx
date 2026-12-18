import { useCallback, useMemo, useState } from 'react'
import { History, LockOpen } from 'lucide-react'
import { Badge, IconButton } from '@/components/ui'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { notify } from '@/components/ui/notify'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import { DsrHistoryDialog } from './DsrHistory'
import {
  ByOnCell,
  DaysBadge,
  DsrFilterForm,
  ListTable,
  StatusCell,
  TextCell,
  blankFilters,
  dmy,
  useDsrList,
} from './dsrList'

// Close DSR (old DSR > Close DSR, "DSR Closed Report"): the closed DSRs. New here: filters (the old date filter had
// no fields on the page), the history popup from the DSR's own history, reopen, Excel of every matching row.

const QUICK_FILTER_KEYS = ['jobId', 'clientName', 'importer', 'boeNo', 'boeStatus', 'trackingId', 'hawb', 'updatedBy']

export default function ClosedTab() {
  const me = useAuthStore((state) => state.user?.name || '')
  const pages = useAuthStore((state) => state.pages)
  const defaults = useMemo(() => blankFilters(), [])
  const list = useDsrList('closed', defaults)
  const [historyId, setHistoryId] = useState(null)
  const [reopening, setReopening] = useState(null)
  const [busy, setBusy] = useState(false)
  const closeHistory = useCallback(() => setHistoryId(null), [])
  const canReopen = pages.includes(PAGES.dsrClose)
  const { reload } = list

  const confirmReopen = async () => {
    setBusy(true)
    try {
      await axiosInstance.post(`/dsr/${reopening.id}/reopen`)
      notify.success('DSR reopened', { description: `Job ${reopening.jobId || reopening.id} is back in Review` })
      setReopening(null)
      reload()
    } catch (error) {
      notify.error('DSR not reopened', { description: errorMessage(error) })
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
            <IconButton icon={History} label="Status history" size="icon-sm" onClick={() => setHistoryId(row.id)} />
            {canReopen && (
              <IconButton icon={LockOpen} label="Reopen DSR" size="icon-sm" onClick={() => setReopening(row)} />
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
        header: 'Final status',
        maxWidth: 260,
        cell: (row) => <StatusCell step={row.statusStep} text={row.boeStatus} />,
      },
      { key: 'releaseDt', header: 'Release', cell: (row) => dmy(row.releaseDt) },
      {
        key: 'totalDays',
        header: 'Days',
        title: 'Days from created to release (or today)',
        cell: (row) => <DaysBadge days={row.totalDays} />,
      },
      {
        key: 'updated',
        header: 'Closed / updated',
        title: 'Who changed it last and when (closing in Ubiq 360 sets it; older rows show the last edit)',
        cell: (row) => <ByOnCell by={row.updatedBy || row.createdBy} on={row.updated || row.created} />,
      },
      { key: 'trackingId', header: 'Docket' },
      { key: 'hawb', header: 'HAWB', cell: (row) => <TextCell value={row.hawb} width="tw:max-w-[140px]" /> },
      {
        key: 'recordType',
        header: 'Type',
        cell: (row) => row.recordType && <Badge variant="neutral">{row.recordType}</Badge>,
      },
    ],
    [canReopen],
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
        dateLabel="Updated"
      />
      <ListTable
        phone={{ title: 'clientName', badge: 'boeStatus', main: ['jobId', 'boeNo', 'releaseDt', 'totalDays'] }}
        list={list}
        columns={columns}
        noun="closed DSRs"
        quickFilterKeys={QUICK_FILTER_KEYS}
        emptyText="No closed DSR for these filters"
      />
      <DsrHistoryDialog id={historyId} onClose={closeHistory} />
      <ConfirmDialog
        open={Boolean(reopening)}
        title={`Reopen DSR${reopening?.jobId ? ` · Job ${reopening.jobId}` : ''}`}
        description="It goes back to the Review tab; the history gets a 'DSR reopened' line."
        confirmLabel="Reopen"
        confirmIcon={LockOpen}
        busy={busy}
        onConfirm={confirmReopen}
        onClose={() => setReopening(null)}
      />
    </>
  )
}
