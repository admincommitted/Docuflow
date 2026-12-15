import { useEffect, useState } from 'react'
import { LoaderCircle, Printer } from 'lucide-react'
import {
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
import { blobErrorMessage, openBlobInNewTab } from '@/utils/fileDownload'
import { fetchBill, fetchPrintPage } from './manifestApi'

// Handling bill of a MAWB from the manifest charges (manifestQuotation), as the old Manifest Report "Bill" print.

const money = (value) =>
  Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const COLUMNS = [
  { key: 'sn', header: 'S.No', cell: (row, index) => index + 1 },
  { key: 'name', header: 'Charge' },
  { key: 'basis', header: 'Basis' },
  { key: 'quantity', header: 'Qty', align: 'right' },
  { key: 'rate', header: 'Rate', align: 'right', cell: (row) => money(row.rate) },
  { key: 'amount', header: 'Amount', align: 'right', cell: (row) => money(row.amount) },
]

export default function BillDialog({ mawbNo, onClose }) {
  const [bill, setBill] = useState(null)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    const load = async () => {
      try {
        setBill(await fetchBill(mawbNo))
      } catch (error) {
        notify.error('Bill not loaded', { description: errorMessage(error) })
        onClose()
      }
    }
    load()
  }, [mawbNo, onClose])

  const print = async () => {
    setPrinting(true)
    try {
      await openBlobInNewTab(() => fetchPrintPage(mawbNo, 'bill/print'))
    } catch (error) {
      notify.error('Bill not opened', { description: await blobErrorMessage(error) })
    } finally {
      setPrinting(false)
    }
  }

  const facts = bill && [
    ['Shipment date', bill.summary.flightDate],
    ['Type', bill.summary.shipmentType],
    ['Destination', bill.summary.dest],
    ['Houses', bill.summary.nosHawb],
    ['On hold (amendments)', bill.amendments],
    ['Pkgs', bill.summary.totalPkgs],
    ['Act / Chrg Wt', `${bill.summary.totalActWt} / ${bill.summary.totalChrgWt}`],
  ]

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Handling bill · {mawbNo}</DialogTitle>
          <DialogDescription>Charges from the manifest tariff</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {!bill ? (
            <>
              <Skeleton className="tw:h-12" />
              <Skeleton className="tw:h-40" />
            </>
          ) : (
            <>
              <div className="tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-1 tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:px-2 tw:py-1.5 tw:sm:grid-cols-4">
                {facts.map(([label, value]) => (
                  <div key={label} className="tw:min-w-0">
                    <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">{label}</p>
                    <p className="tw:m-0 tw:truncate tw:text-[12px] tw:font-semibold">{value ?? '—'}</p>
                  </div>
                ))}
              </div>
              <div className="tw:overflow-auto tw:rounded-lg tw:border tw:border-border">
                <DataTable columns={COLUMNS} rows={bill.lines} rowKey="name" emptyText="No charge applies" />
              </div>
              <div className="tw:flex tw:items-center tw:justify-end tw:gap-2 tw:text-[13px]">
                <span>Total</span>
                <span className="tw:font-semibold tw:tabular-nums">₹ {money(bill.total)}</span>
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button variant="default" onClick={print} disabled={!bill || printing}>
            {printing ? <LoaderCircle className="tw:animate-spin" /> : <Printer />} Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
