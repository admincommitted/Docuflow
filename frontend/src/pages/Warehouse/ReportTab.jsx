import { useCallback, useMemo, useState } from 'react'
import { Eraser, Eye, LoaderCircle, Search } from 'lucide-react'
import FilterForm, { datesText } from '@/components/common/FilterForm'
import { Badge, Button, DateInput, FormField, Input, Segmented } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { today, toYmd } from '@/utils/dates'
import { blobErrorMessage, saveBlob } from '@/utils/fileDownload'
import { TextCell } from '../Dsr/dsrList'
import PhotosDialog from './PhotosDialog'
import { exportReport, fetchReport } from './warehouseApi'
import { RowAction, WarehouseTable, dmyHm, useServerList } from './warehouseShared'

// Warehouse Report (old WarehouseReport2): finished in / out cycles whose in date is in the range, Excel of all rows.

const TYPES = [
  { value: 'All', label: 'All' },
  { value: 'Inward', label: 'In' },
  { value: 'Outward', label: 'Out' },
]
const QUICK_FILTER_KEYS = ['beNo', 'mawb', 'hawb', 'consignee', 'agent', 'vehicleNo', 'transporterName', 'driverName']

const firstOfMonth = () => {
  const now = new Date()
  return toYmd(new Date(now.getFullYear(), now.getMonth(), 1))
}

const requestParams = ({ from, to, type, search }) => ({ from, to, type, search: search.trim() || undefined })

const loadReport = ({ page, pageSize, ...filters }) => fetchReport({ ...requestParams(filters), page, pageSize })

export default function ReportTab() {
  const defaults = useMemo(() => ({ from: firstOfMonth(), to: today(), type: 'All', search: '' }), [])
  const list = useServerList(loadReport, defaults, 'Warehouse report')
  const [photoEntry, setPhotoEntry] = useState(null)
  const [exporting, setExporting] = useState(false)
  const { filters, setFilters, applied, result } = list
  const set = (name) => (value) => setFilters((current) => ({ ...current, [name]: value ?? '' }))
  const closePhotos = useCallback(() => setPhotoEntry(null), [])

  const submit = (event) => {
    event.preventDefault()
    if (!filters.from || !filters.to) {
      notify.warning('Pick the From and To dates')
      return
    }
    list.search(filters)
  }

  const exportExcel = async () => {
    setExporting(true)
    try {
      const { blob, fileName } = await exportReport(requestParams(applied))
      saveBlob(blob, fileName)
      notify.success(`${result.total.toLocaleString('en-IN')} rows exported`)
    } catch (error) {
      notify.error('Excel not made', { description: await blobErrorMessage(error) })
    } finally {
      setExporting(false)
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'action',
        header: 'Action',
        cell: (row) => <RowAction icon={Eye} label="Shipment condition photos" onClick={() => setPhotoEntry(row)} />,
      },
      { key: 'beNo', header: 'BE / SB No', className: 'tw:font-semibold' },
      { key: 'mawb', header: 'MAWB No' },
      { key: 'hawb', header: 'HAWB No', cell: (row) => <TextCell value={row.hawb} width="tw:max-w-[140px]" /> },
      {
        key: 'supplyType',
        header: 'Supply type',
        cell: (row) =>
          row.supplyType && <Badge variant={row.supplyType === 'Inward' ? 'success' : 'info'}>{row.supplyType}</Badge>,
      },
      { key: 'supplyMode', header: 'Supply mode' },
      { key: 'consignee', header: 'Consignee / shipper', cell: (row) => <TextCell value={row.consignee} /> },
      { key: 'agent', header: 'Agent', cell: (row) => <TextCell value={row.agent} /> },
      { key: 'inDateTime', header: 'In date-time', cell: (row) => dmyHm(row.inDateTime) },
      { key: 'outDateTime', header: 'Out date-time', cell: (row) => dmyHm(row.outDateTime) },
      { key: 'transportMode', header: 'Trans. mode' },
      { key: 'transporterName', header: 'Trans. name', cell: (row) => <TextCell value={row.transporterName} /> },
      { key: 'vehicleNo', header: 'Vehicle No' },
      { key: 'driverName', header: 'Driver name' },
      { key: 'driverMob', header: 'Driver mobile' },
      { key: 'boxes', header: 'Boxes', align: 'right' },
    ],
    [],
  )

  return (
    <>
      <FilterForm
        summary={datesText(filters.from, filters.to)}
        onSubmit={submit}
        className="tw:flex tw:flex-wrap tw:items-end tw:gap-x-2 tw:gap-y-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5"
      >
        <FormField label="In date from" className="tw:w-28">
          <DateInput value={filters.from} onValueChange={set('from')} maxDate={filters.to || undefined} />
        </FormField>
        <FormField label="To" className="tw:w-28">
          <DateInput value={filters.to} onValueChange={set('to')} minDate={filters.from || undefined} />
        </FormField>
        <FormField label="Type" className="tw:w-36">
          <Segmented options={TYPES} value={filters.type} onValueChange={set('type')} aria-label="Type" />
        </FormField>
        <FormField label="Search" className="phone-search tw:w-56 tw:max-w-full">
          <Input
            leftIcon={Search}
            placeholder="BE / SB, MAWB, consignee, vehicle..."
            value={filters.search}
            maxLength={100}
            onChange={(event) => set('search')(event.target.value)}
          />
        </FormField>
        <div className="tw:flex tw:items-center tw:gap-1.5">
          <Button type="submit" variant="default" disabled={list.loading}>
            {list.loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
          </Button>
          <Button type="button" onClick={list.clear}>
            <Eraser /> Clear
          </Button>
        </div>
      </FilterForm>
      <WarehouseTable
        phone={{ title: 'consignee', badge: 'supplyType', main: ['beNo', 'boxes', 'inDateTime', 'outDateTime'] }}
        list={list}
        columns={columns}
        noun="rows"
        quickFilterKeys={QUICK_FILTER_KEYS}
        emptyText="No finished warehouse entry in this range"
        onExport={exportExcel}
        exporting={exporting}
        extra={
          result.totalBoxes != null && (
            <Badge variant="neutral">{Number(result.totalBoxes).toLocaleString('en-IN')} boxes</Badge>
          )
        }
      />
      <PhotosDialog entry={photoEntry} onClose={closePhotos} />
    </>
  )
}
