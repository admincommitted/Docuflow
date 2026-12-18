import { useEffect, useMemo, useRef, useState } from 'react'
import { Calculator, LoaderCircle, Printer } from 'lucide-react'
import { Badge, Button, Checkbox, DataTable, FormField, Hint, NumberInput, Skeleton, Switch } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, openPrintPage } from '@/utils/fileDownload'
import { fetchEstimate, fetchEstimatePage } from './quotationApi'

// Estimate of a rate card for typed-in shipment values: priced on the server exactly as billing prices a job.

const FIELDS = {
  chargeableWeight: 'Chargeable wt (kg)',
  grossWeight: 'Gross wt (kg)',
  packages: 'Packages',
  items: 'Items',
  assessableValue: 'Assessable value (₹)',
  duty: 'Duty (₹)',
}
const DEBOUNCE_MS = 300

const rupees = (value) =>
  Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function QuotationEstimate({ quotationId }) {
  const [values, setValues] = useState({})
  const [mandatoryOnly, setMandatoryOnly] = useState(true)
  const [include, setInclude] = useState(() => new Set())
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [printing, setPrinting] = useState(false)
  const lastCall = useRef(0)

  const body = useMemo(
    () => ({ values, mode: mandatoryOnly ? 'mandatory' : 'all', include: [...include] }),
    [values, mandatoryOnly, include],
  )

  useEffect(() => {
    const call = ++lastCall.current
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const answer = await fetchEstimate(quotationId, body)
        if (call === lastCall.current) setResult(answer)
      } catch (error) {
        if (call === lastCall.current) notify.error('Estimate not worked out', { description: errorMessage(error) })
      } finally {
        if (call === lastCall.current) setLoading(false)
      }
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [quotationId, body])

  const toggleLine = (id) =>
    setInclude((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const print = async () => {
    setPrinting(true)
    try {
      await openPrintPage(() => fetchEstimatePage(quotationId, body))
    } catch (error) {
      notify.error('Estimate not opened', { description: await blobErrorMessage(error) })
    } finally {
      setPrinting(false)
    }
  }

  const columns = [
    {
      key: 'pick',
      header: '',
      width: 30,
      cell: (row) =>
        row.mandatory ? (
          <Hint text="Always charged">
            <span>
              <Checkbox checked disabled aria-label="Always charged" />
            </span>
          </Hint>
        ) : (
          <Hint text={mandatoryOnly ? 'Tick to add this charge' : 'All lines are counted'}>
            <span>
              <Checkbox
                aria-label="Count this charge"
                checked={row.included}
                disabled={!mandatoryOnly}
                onCheckedChange={() => toggleLine(row.id)}
              />
            </span>
          </Hint>
        ),
    },
    { key: 'chargeName', header: 'Charge', maxWidth: 240 },
    {
      key: 'calc',
      header: 'Worked out',
      maxWidth: 280,
      cell: (row) => <span className="tw:text-[12px] tw:text-muted-foreground">{row.calc}</span>,
    },
    { key: 'amount', header: 'Amount', align: 'right', cell: (row) => rupees(row.amount) },
    { key: 'gstPct', header: 'GST %', align: 'right' },
    { key: 'gstAmount', header: 'GST', align: 'right', cell: (row) => rupees(row.gstAmount) },
    { key: 'total', header: 'Total', align: 'right', cell: (row) => <b>{rupees(row.total)}</b> },
    {
      key: 'note',
      header: 'Note',
      cell: (row) =>
        row.note ? <Badge variant={row.note.startsWith('At actual') ? 'neutral' : 'warning'}>{row.note}</Badge> : null,
    },
  ]

  const inputs = result?.inputs ?? []
  const printBlocked = printing || !result
  return (
    <section className="tw:flex tw:flex-col tw:gap-1.5 tw:rounded-lg tw:border tw:border-border tw:p-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <h3 className="tw:m-0 tw:flex tw:items-center tw:gap-1.5 tw:text-[13px] tw:font-semibold">
          <Calculator className="tw:size-4 tw:text-primary" /> Estimate
        </h3>
        {loading && <LoaderCircle className="tw:size-3.5 tw:animate-spin tw:text-muted-foreground" />}
        <label className="tw:ml-auto tw:flex tw:cursor-pointer tw:items-center tw:gap-1.5 tw:text-[12px]">
          <Switch size="sm" checked={mandatoryOnly} onCheckedChange={setMandatoryOnly} />
          Mandatory only
        </label>
        <Button
          variant="outline"
          onClick={print}
          disabled={printBlocked}
          disabledHint={printing ? 'Wait: the estimate is opening' : 'Wait: the estimate is being worked out'}
        >
          {printing ? <LoaderCircle className="tw:animate-spin" /> : <Printer />} Print estimate
        </Button>
      </div>
      {inputs.length > 0 && (
        <div className="tw:flex tw:flex-wrap tw:gap-2">
          {inputs.map((field) => (
            <FormField key={field} label={FIELDS[field]} className="tw:w-36">
              <NumberInput
                align="right"
                decimals={field === 'packages' || field === 'items' ? 0 : 3}
                value={values[field] ?? ''}
                onValueChange={(value) => setValues((current) => ({ ...current, [field]: value }))}
                placeholder="0"
              />
            </FormField>
          ))}
        </div>
      )}
      {result ? (
        <>
          <div className="tw:overflow-auto tw:rounded-md tw:border tw:border-border">
            <DataTable
              columns={columns}
              rows={result.lines}
              emptyText="No charge line"
              rowClassName={(row) => (row.included ? '' : 'tw:opacity-50')}
              phone={{ title: 'chargeName', main: ['amount', 'gstAmount', 'total', 'calc'] }}
            />
          </div>
          <div className="tw:flex tw:flex-wrap tw:justify-end tw:gap-x-4 tw:gap-y-1 tw:text-[12px]">
            <span>
              Sub total <b className="tw:tabular-nums">₹ {rupees(result.totals.subTotal)}</b>
            </span>
            <span>
              GST <b className="tw:tabular-nums">₹ {rupees(result.totals.gst)}</b>
            </span>
            <span className="tw:text-[13px]">
              Grand total <b className="tw:tabular-nums tw:text-primary">₹ {rupees(result.totals.grandTotal)}</b>
            </span>
          </div>
        </>
      ) : (
        <Skeleton className="tw:h-24" />
      )}
    </section>
  )
}
