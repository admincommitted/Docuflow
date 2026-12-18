import { useCallback, useMemo, useState } from 'react'
import { Eraser, Images, Link2, LoaderCircle, PackageMinus, Search } from 'lucide-react'
import FilterForm from '@/components/common/FilterForm'
import { Badge, Button, FormField, Input } from '@/components/ui'
import { DaysBadge, TextCell } from '../Dsr/dsrList'
import LinkDialog from './LinkDialog'
import PhotosDialog from './PhotosDialog'
import StockOutDialog from './StockOutDialog'
import { fetchItems } from './warehouseApi'
import { ManualBadge, RowAction, WarehouseTable, dmyHm, useServerList } from './warehouseShared'

// Warehouse Items (old W. Curr. List): goods inside the warehouse now (inward rows still open). Row actions: Stock
// Out, Link BE / SB (manual entries not linked yet) and the condition photos.

const DEFAULTS = { search: '' }
const QUICK_FILTER_KEYS = ['beNo', 'consignee', 'agent', 'mawb', 'hawb', 'vehicleNo', 'transporterName']

const loadItems = ({ search, page, pageSize }) => fetchItems({ search: search.trim() || undefined, page, pageSize })

export default function ItemsTab() {
  const list = useServerList(loadItems, DEFAULTS, 'Warehouse items')
  const [outEntry, setOutEntry] = useState(null)
  const [linkEntry, setLinkEntry] = useState(null)
  const [photoEntry, setPhotoEntry] = useState(null)
  const { filters, setFilters, reload } = list

  const closeOut = useCallback(() => setOutEntry(null), [])
  const closeLink = useCallback(() => setLinkEntry(null), [])
  const closePhotos = useCallback(() => setPhotoEntry(null), [])

  const columns = useMemo(
    () => [
      {
        key: 'action',
        header: 'Action',
        cell: (row) => (
          <span className="tw:flex tw:items-center tw:gap-0.5">
            <RowAction
              icon={PackageMinus}
              label="Stock Out"
              disabledReason={row.linked ? '' : 'Link this manual entry to its BE / SB first'}
              className="tw:text-primary"
              onClick={() => setOutEntry(row)}
            />
            {!row.linked && (
              <RowAction
                icon={Link2}
                label="Link BE / SB"
                className="tw:text-warning"
                onClick={() => setLinkEntry(row)}
              />
            )}
            <RowAction icon={Images} label="Photos" onClick={() => setPhotoEntry(row)} />
          </span>
        ),
      },
      {
        key: 'beNo',
        header: 'BE / SB No',
        cell: (row) =>
          row.linked ? (
            <span className="tw:flex tw:flex-col tw:leading-tight">
              <span className="tw:font-semibold">{row.beNo || '-'}</span>
              {row.beDate && <span className="tw:text-[11px] tw:text-muted-foreground">{dmyHm(row.beDate)}</span>}
            </span>
          ) : (
            <ManualBadge />
          ),
      },
      {
        key: 'supplyMode',
        header: 'Record type',
        cell: (row) => row.supplyMode && <Badge variant="neutral">{row.supplyMode}</Badge>,
      },
      { key: 'consignee', header: 'Consignee / shipper', cell: (row) => <TextCell value={row.consignee} /> },
      { key: 'agent', header: 'Agent', cell: (row) => <TextCell value={row.agent} /> },
      { key: 'mawb', header: 'MAWB' },
      { key: 'hawb', header: 'HAWB', cell: (row) => <TextCell value={row.hawb} width="tw:max-w-[140px]" /> },
      { key: 'boxes', header: 'Boxes', align: 'right' },
      {
        key: 'vehicleNo',
        header: 'Vehicle',
        cell: (row) => (
          <span className="tw:flex tw:flex-col tw:leading-tight">
            <span>{row.vehicleNo || '-'}</span>
            {row.driverName && <span className="tw:text-[11px] tw:text-muted-foreground">{row.driverName}</span>}
          </span>
        ),
      },
      { key: 'transporterName', header: 'Transporter', cell: (row) => <TextCell value={row.transporterName} /> },
      { key: 'inDateTime', header: 'In date-time', cell: (row) => dmyHm(row.inDateTime) },
      {
        key: 'daysIn',
        header: 'Days in',
        title: 'Days since the goods came in (amber after 7, red after 15)',
        cell: (row) => <DaysBadge days={row.daysIn} />,
      },
      { key: 'createdBy', header: 'Created by' },
    ],
    [],
  )

  const submit = (event) => {
    event.preventDefault()
    list.search(filters)
  }

  return (
    <>
      <FilterForm
        onSubmit={submit}
        className="tw:flex tw:flex-wrap tw:items-end tw:gap-x-2 tw:gap-y-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:px-2 tw:py-1.5"
      >
        <FormField label="Search" className="phone-search tw:w-72 tw:max-w-full">
          <Input
            leftIcon={Search}
            placeholder="BE / SB, consignee, agent, transporter, vehicle..."
            value={filters.search}
            maxLength={100}
            onChange={(event) => setFilters({ search: event.target.value })}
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
        phone={{ title: 'consignee', badge: 'daysIn', main: ['beNo', 'boxes', 'inDateTime', 'vehicleNo'] }}
        list={list}
        columns={columns}
        noun="inside"
        quickFilterKeys={QUICK_FILTER_KEYS}
        emptyText="Nothing in the warehouse for this search"
      />
      <StockOutDialog entry={outEntry} onClose={closeOut} onDone={reload} />
      <LinkDialog entry={linkEntry} onClose={closeLink} onLinked={reload} />
      <PhotosDialog entry={photoEntry} onClose={closePhotos} />
    </>
  )
}
