import { useCallback, useEffect, useMemo, useState } from 'react'
import { ListFilter } from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Hint,
  Input,
  Skeleton,
  Switch,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { usePagedRows } from '@/pages/Masters/shared'
import { fetchHouses, setHold } from './manifestApi'

// Old Manifest Report "Edit" popup and the Master / House Amendment pages: the houses of one MAWB with a hold switch
// for the whole MAWB and one per house.

const weight = (value) => (value == null ? '' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 }))
const QUICK_KEYS = ['hawbNo', 'trackingNo', 'dest', 'type', 'billing', 'consigneeName', 'contents']

function HoldSwitch({ checked, disabled, busy, label, onChange }) {
  return (
    <span className="tw:inline-flex tw:items-center tw:gap-1.5">
      <Switch size="sm" checked={checked} disabled={disabled || busy} onCheckedChange={onChange} aria-label={label} />
      <span className={checked ? 'tw:font-semibold tw:text-destructive' : 'tw:text-muted-foreground'}>
        {checked ? 'Hold' : 'Active'}
      </span>
    </span>
  )
}

export default function HousesDialog({ mawbNo, onClose, onChanged }) {
  const [data, setData] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [quickFilter, setQuickFilter] = useState('')

  const load = useCallback(async () => {
    try {
      setData(await fetchHouses(mawbNo))
    } catch (error) {
      notify.error('Houses not loaded', { description: errorMessage(error) })
      onClose()
    }
  }, [mawbNo, onClose])

  useEffect(() => {
    load()
  }, [load])

  const change = async (house, level, hold) => {
    setBusyId(level === 'master' ? 'master' : house.id)
    try {
      const answer = await setHold(house.id, level, hold)
      notify.success(answer.message, { description: level === 'master' ? mawbNo : house.hawbNo })
      await load()
      onChanged()
    } catch (error) {
      notify.error('Not changed', { description: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  const houses = useMemo(() => data?.houses || [], [data])
  const shown = useMemo(() => {
    const needle = quickFilter.trim().toLowerCase()
    if (!needle) return houses
    return houses.filter((house) =>
      QUICK_KEYS.some((key) =>
        String(house[key] ?? '')
          .toLowerCase()
          .includes(needle),
      ),
    )
  }, [houses, quickFilter])
  const { pageRows, offset, pager, resetPage } = usePagedRows(shown)
  const held = houses.filter((house) => house.isHouseAmend).length

  const columns = [
    { key: 'sn', header: 'S.No', cell: (row, index) => offset + index + 1 },
    {
      key: 'action',
      header: 'Action',
      cell: (row) =>
        data.masterHold ? (
          <Hint text="The whole MAWB is on hold">
            <span>
              <HoldSwitch checked disabled label={`Hold ${row.hawbNo}`} />
            </span>
          </Hint>
        ) : (
          <HoldSwitch
            checked={row.isHouseAmend}
            busy={busyId === row.id}
            disabled={busyId != null}
            label={`Hold ${row.hawbNo}`}
            onChange={(hold) => change(row, 'house', hold)}
          />
        ),
    },
    { key: 'hawbNo', header: 'HAWB No' },
    { key: 'trackingNo', header: 'AWB / Tracking' },
    { key: 'dest', header: 'Dest' },
    {
      key: 'type',
      header: 'Type',
      cell: (row) => (String(row.type).toUpperCase() === 'TP' ? <Badge variant="info">TP</Badge> : row.type || '—'),
    },
    { key: 'billing', header: 'Billing' },
    { key: 'pkgs', header: 'Pkgs', align: 'right' },
    { key: 'actWt', header: 'Act Wt', align: 'right', cell: (row) => weight(row.actWt) },
    { key: 'chrgWt', header: 'Chrg Wt', align: 'right', cell: (row) => weight(row.chrgWt) },
    { key: 'consigneeName', header: 'Consignee', maxWidth: 220 },
    { key: 'contents', header: 'Contents', maxWidth: 200 },
  ]

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>Houses of MAWB {mawbNo}</DialogTitle>
          <DialogDescription>
            {data
              ? `${data.flightNo || 'Flight —'} · ${data.flightDate || ''} · uploaded ${data.uploadedAt || ''} by ${data.uploadedBy || '—'}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {!data ? (
            <>
              <Skeleton className="tw:h-8" />
              <Skeleton className="tw:h-48" />
            </>
          ) : (
            <>
              <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:px-2 tw:py-1.5">
                <span className="tw:font-semibold">Whole MAWB</span>
                <HoldSwitch
                  checked={data.masterHold}
                  busy={busyId === 'master'}
                  disabled={busyId != null || !houses.length}
                  label="Hold the whole MAWB"
                  onChange={(hold) => change(houses[0], 'master', hold)}
                />
                <Badge variant="info">{houses.length} houses</Badge>
                <Badge variant={held ? 'warning' : 'neutral'}>{held} on hold</Badge>
                <div className="tw:ml-auto tw:w-56 tw:max-w-full">
                  <Input
                    leftIcon={ListFilter}
                    placeholder="Filter this page"
                    value={quickFilter}
                    onChange={(event) => {
                      setQuickFilter(event.target.value)
                      resetPage()
                    }}
                  />
                </div>
              </div>
              <div className="tw:flex tw:max-h-[60vh] tw:min-h-0 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border">
                <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
                  <DataTable
                    columns={columns}
                    rows={pageRows}
                    rowClassName={(row) => (row.isHouseAmend ? 'tw:bg-destructive/5' : undefined)}
                    emptyText="No house"
                    className="tw:whitespace-nowrap"
                    containerClassName="tw:h-full tw:max-h-[52vh]"
                  />
                </div>
                {pager}
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
