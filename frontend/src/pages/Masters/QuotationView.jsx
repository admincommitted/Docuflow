import { useEffect, useState } from 'react'
import { LoaderCircle, Printer } from 'lucide-react'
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
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { fetchQuotation, prefetchRateCardProps } from './quotationApi'
import { BASIS_LABEL, dmy } from './quotationShared'
import QuotationEstimate from './QuotationEstimate'

const money = (value) => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })

function SlabList({ slab }) {
  return (
    <div className="tw:mt-1 tw:flex tw:flex-col tw:gap-0.5 tw:text-[11px] tw:text-muted-foreground">
      {slab.rows.map((row, index) => (
        <span key={index}>
          {money(row.from)} {row.to == null ? 'and above' : `to ${money(row.to)}`}: Rs {money(row.amount)}
        </span>
      ))}
    </div>
  )
}

const COLUMNS = [
  { key: 'sn', header: 'S.No', cell: (row, index) => index + 1 },
  { key: 'chargeName', header: 'Charge', maxWidth: 220 },
  { key: 'basis', header: 'Basis', cell: (row) => BASIS_LABEL[row.basis] },
  {
    key: 'rule',
    header: 'Rate',
    maxWidth: 360,
    cell: (row) => (
      <div className="tw:whitespace-normal">
        {row.rule}
        {row.basis === 'slab' && <SlabList slab={row.slab} />}
      </div>
    ),
  },
  {
    key: 'mandatory',
    header: 'Mandatory',
    cell: (row) =>
      row.mandatory ? <Badge variant="info">Always</Badge> : <Badge variant="neutral">If incurred</Badge>,
  },
  { key: 'gst', header: 'GST %', align: 'right' },
  { key: 'narration', header: 'Narration', maxWidth: 320 },
]

function Facts({ card }) {
  const facts = [
    ['Client', card.clientName],
    ['Sub-agent', card.subClientName || '-'],
    ['Shipment', `${card.type} · ${card.mode}`],
    ['Cargo type', card.cargoTypeName],
    ['Ports', card.ports.length ? card.ports.join(', ') : 'Any port'],
    ['Container', [card.containerType, card.containerSize].filter(Boolean).join(' / ') || 'Any'],
    ['Valid', `${dmy(card.validFrom)} to ${dmy(card.validTo)}`],
    ['Status', card.active ? 'Active' : 'Inactive'],
  ]
  return (
    <div className="tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-1 tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:px-2 tw:py-1.5 tw:sm:grid-cols-4">
      {facts.map(([label, value]) => (
        <div key={label} className="tw:min-w-0">
          <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">{label}</p>
          <p className="tw:m-0 tw:truncate tw:text-[12px] tw:font-semibold" title={value || ''}>
            {value || '-'}
          </p>
        </div>
      ))}
    </div>
  )
}

export default function QuotationView({ quotation, onClose, onPrint, printing }) {
  const [card, setCard] = useState(null)

  useEffect(() => {
    const load = async () => {
      try {
        setCard(await fetchQuotation(quotation.id))
      } catch (error) {
        notify.error('Quotation not loaded', { description: errorMessage(error) })
        onClose()
      }
    }
    load()
  }, [quotation, onClose])

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>Quotation #{quotation.id}</DialogTitle>
          <DialogDescription>
            {quotation.clientName} · every charge line of the rate card, and an estimate
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {card ? (
            <>
              <Facts card={card} />
              <div className="tw:overflow-auto tw:rounded-lg tw:border tw:border-border">
                <DataTable columns={COLUMNS} rows={card.lines} emptyText="No charge line" />
              </div>
              <QuotationEstimate quotationId={quotation.id} />
            </>
          ) : (
            <>
              <Skeleton className="tw:h-16" />
              <Skeleton className="tw:h-40" />
            </>
          )}
        </DialogBody>
        <DialogFooter showCloseButton>
          <Button
            onClick={() => onPrint(quotation)}
            disabled={printing}
            disabledHint="Wait: the rate card is opening"
            {...prefetchRateCardProps(quotation.id)}
          >
            {printing ? <LoaderCircle className="tw:animate-spin" /> : <Printer />} Print rate card
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
