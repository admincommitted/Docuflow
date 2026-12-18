import { useEffect, useMemo, useState } from 'react'
import { FileSpreadsheet, LoaderCircle, Printer, ReceiptText } from 'lucide-react'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Hint,
  Skeleton,
  Table,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { fetchJobQuotation, fetchProforma } from '@/pages/Approvals/approvalsApi'
import { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, exportCsv, openPrintPage } from '@/utils/fileDownload'

// "From quotation" (old Billing > Send Work "Quotation" popup): the job's charges worked out from the client's rate
// card; the ticked lines give the totals, the proforma invoice and the Excel file, or the bill amount.

const money = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const round2 = (value) => Math.round(value * 100) / 100
const NONE_TICKED = 'Tick at least one charge first'

/** onUseAmount(total) is given only when the user may make the bill now */
export default function QuotationDialog({ open, recordType, id, subtitle, onUseAmount, onClose }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="tw:sm:max-w-4xl">
        {open && (
          <QuotationBody
            recordType={recordType}
            id={id}
            subtitle={subtitle}
            onUseAmount={onUseAmount}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function QuotationBody({ recordType, id, subtitle, onUseAmount, onClose }) {
  const [data, setData] = useState(null)
  const [picked, setPicked] = useState([])
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        const result = await fetchJobQuotation(recordType, id)
        if (!live) return
        setData(result)
        setPicked(result.lines.map((line) => line.key))
      } catch (error) {
        if (live) notify.error('Quotation not loaded', { description: errorMessage(error) })
      }
    }
    load()
    return () => {
      live = false
    }
  }, [recordType, id])

  const lines = useMemo(() => data?.lines || [], [data])
  const chosen = lines.filter((line) => picked.includes(line.key))
  const totals = chosen.reduce((sum, line) => ({ amount: sum.amount + line.amount, gst: sum.gst + line.gstAmount }), {
    amount: 0,
    gst: 0,
  })
  const total = round2(totals.amount + totals.gst)
  const toggle = (key) =>
    setPicked((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))

  const print = async () => {
    setPrinting(true)
    try {
      await openPrintPage(() => fetchProforma(recordType, id, picked))
    } catch (error) {
      notify.error('Proforma invoice not opened', { description: await blobErrorMessage(error) })
    } finally {
      setPrinting(false)
    }
  }

  const excel = () =>
    exportCsv(
      `quotation-${data.facts?.beNo || id}.csv`,
      [
        { header: 'Charge', value: (line) => line.chargeName },
        { header: 'Basis', value: (line) => line.rule },
        { header: 'Worked out', value: (line) => line.calc },
        { header: 'Amount', value: (line) => line.amount },
        { header: 'GST %', value: (line) => line.gst },
        { header: 'GST', value: (line) => line.gstAmount },
        { header: 'Total', value: (line) => line.total },
        { header: 'Narration', value: (line) => line.narration || '' },
      ],
      chosen,
    )

  return (
    <>
      <DialogHeader>
        <DialogTitle>From quotation</DialogTitle>
        <DialogDescription>
          {subtitle}
          {data?.card ? ` · Rate card #${data.card.id}` : ''}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="tw:flex tw:flex-col tw:gap-2">
        {!data ? (
          <div className="tw:flex tw:flex-col tw:gap-1.5">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="tw:h-6" />
            ))}
          </div>
        ) : (
          <>
            {data.reason && <p className="tw:text-[12px] tw:text-warning">{data.reason}</p>}
            {lines.length ? (
              <div className="tw:max-h-[50vh] tw:overflow-auto tw:rounded-md tw:border tw:border-border tw:max-md:max-h-none">
                {/* on a phone the rows are cards without the header line, so its "tick all" sits here */}
                <label className="tw:flex tw:items-center tw:gap-2 tw:px-2 tw:py-1.5 tw:text-[12px] tw:md:hidden">
                  <Checkbox
                    checked={picked.length === lines.length}
                    onCheckedChange={() => setPicked(picked.length === lines.length ? [] : lines.map((l) => l.key))}
                  />
                  Tick all
                </label>
                <Table containerClassName="tw:overflow-visible">
                  <thead className="tw:sticky tw:top-0 tw:bg-table-head tw:text-table-head-text">
                    <tr className="tw:text-left">
                      <th className="tw:w-8 tw:px-2 tw:py-1">
                        <Checkbox
                          checked={picked.length === lines.length}
                          onCheckedChange={() =>
                            setPicked(picked.length === lines.length ? [] : lines.map((l) => l.key))
                          }
                          aria-label="Tick all"
                        />
                      </th>
                      <th className="tw:px-2 tw:py-1">Charge</th>
                      <th className="tw:px-2 tw:py-1">Basis</th>
                      <th className="tw:px-2 tw:py-1 tw:text-right">Amount</th>
                      <th className="tw:px-2 tw:py-1 tw:text-right">GST</th>
                      <th className="tw:px-2 tw:py-1 tw:text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line) => (
                      <tr key={line.key} className="tw:border-t tw:border-border tw:align-top">
                        <td className="tw:px-2 tw:py-1">
                          <Checkbox
                            checked={picked.includes(line.key)}
                            onCheckedChange={() => toggle(line.key)}
                            aria-label={line.chargeName}
                          />
                        </td>
                        <td className="tw:px-2 tw:py-1">
                          <span className="tw:font-semibold">{line.chargeName}</span>
                          {line.mandatory && (
                            <Badge variant="outline" className="tw:ml-1">
                              Always
                            </Badge>
                          )}
                          {line.source === 'expense' && (
                            <Badge variant="neutral" className="tw:ml-1">
                              Not quoted
                            </Badge>
                          )}
                          {line.narration && (
                            <div className="tw:text-[11px] tw:text-muted-foreground">{line.narration}</div>
                          )}
                        </td>
                        <td className="tw:px-2 tw:py-1">
                          <div>{line.rule}</div>
                          <div className="tw:text-[11px] tw:text-muted-foreground">{line.calc}</div>
                        </td>
                        <td className="tw:px-2 tw:py-1 tw:text-right tw:tabular-nums">{money(line.amount)}</td>
                        <td className="tw:px-2 tw:py-1 tw:text-right tw:tabular-nums">
                          <Hint text={`${line.gst}% GST`}>
                            <span>{money(line.gstAmount)}</span>
                          </Hint>
                        </td>
                        <td className="tw:px-2 tw:py-1 tw:text-right tw:font-semibold tw:tabular-nums">
                          {money(line.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <p className="tw:text-[12px] tw:text-muted-foreground">No charge to show for this job.</p>
            )}
            <div className="tw:flex tw:flex-wrap tw:justify-end tw:gap-x-4 tw:gap-y-1 tw:text-[12px]">
              <span>
                Amount <b className="tw:tabular-nums">{money(totals.amount)}</b>
              </span>
              <span>
                GST <b className="tw:tabular-nums">{money(totals.gst)}</b>
              </span>
              <span>
                Total <b className="tw:tabular-nums">{money(total)}</b>
              </span>
            </div>
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button variant="outline" disabled={!chosen.length} disabledHint={NONE_TICKED} onClick={excel}>
          <FileSpreadsheet /> Excel
        </Button>
        <Button variant="outline" disabled={!chosen.length || printing} disabledHint={NONE_TICKED} onClick={print}>
          {printing ? <LoaderCircle className="tw:animate-spin" /> : <Printer />} Proforma invoice
        </Button>
        {onUseAmount && (
          <Button
            variant="default"
            disabled={!chosen.length}
            disabledHint={NONE_TICKED}
            onClick={() => onUseAmount(total)}
          >
            <ReceiptText /> Bill {money(total)}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}
