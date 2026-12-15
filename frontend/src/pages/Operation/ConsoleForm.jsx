import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LoaderCircle, Save } from 'lucide-react'
import {
  Button,
  DateInput,
  DialogBody,
  DialogFooter,
  FormField,
  Input,
  SearchSelect,
  SelectBox,
  Textarea,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { useOptions } from '@/hooks/useOptions'
import { oldDateToYmd, today } from '@/utils/dates'
import { errorMessage } from '@/utils/axiosInstance'
import { saveConsole } from './operationApi'

// The old Console Registration (consoleBEOForm) as a popup; the same popup edits a console. The shipment no is made by
// the server; shipment no and date never change (the expense lines are joined on them).

const CONTAINER_TYPES = [
  { value: 'L C L', label: 'LCL' },
  { value: 'F C L', label: 'FCL' },
]
const CONTAINER_SIZES = [
  { value: '20"', label: '20"' },
  { value: '40"', label: '40"' },
]

const sameName = (a, b) =>
  String(a || '')
    .trim()
    .toLowerCase() ===
  String(b || '')
    .trim()
    .toLowerCase()

const valuesOf = (row) => ({
  shipmentDate: row ? oldDateToYmd(row.beDate) : today(),
  docketNo: row?.docketNo || '',
  subClientName: row?.subPartyName || '',
  flightNo: row?.flightNo || '',
  flightDate: oldDateToYmd(row?.flightDate),
  igmNo: row?.igmNo || '',
  igmDate: oldDateToYmd(row?.igmDate),
  origin: row?.origin || '',
  destination: row?.destination || '',
  mawbNo: row?.mawbNo || '',
  quantityHawb: row?.quantityHawb || '',
  hawbNo: row?.hawbNo || '',
  chargableWT: row?.chargableWT || '',
  containerType: row?.containerType || '',
  containerSize: row?.containerSize || '',
  nosOfContainer: row?.nosOfContainer || '',
  containerNo: row?.containerNo || '',
})

// an import job's values (Import list "Make console"): the job keeps LCL / 20, the console 'L C L' / 20"
const containerTypeOf = (value) =>
  ({ LCL: 'L C L', FCL: 'F C L' })[
    String(value || '')
      .replace(/\s/g, '')
      .toUpperCase()
  ] || ''
const containerSizeOf = (value) => {
  const match = /^(20|40)/.exec(String(value || '').trim())
  return match ? `${match[1]}"` : ''
}
const decimalOrBlank = (value) => (/^\d+(\.\d{1,3})?$/.test(String(value || '').trim()) ? String(value).trim() : '')

const valuesFromJob = (job) => ({
  ...valuesOf(null),
  docketNo: job.docketNo || '',
  igmNo: job.igmNo || '',
  igmDate: oldDateToYmd(job.igmDate),
  origin: job.origin || '',
  destination: job.destination || '',
  mawbNo: job.mawbNo || '',
  // one job = one HAWB
  quantityHawb: job.hawbNo ? '1' : '',
  hawbNo: job.hawbNo || '',
  chargableWT: decimalOrBlank(job.chargableWT),
  containerType: containerTypeOf(job.containerType),
  containerSize: containerSizeOf(job.containerSize),
  nosOfContainer: job.nosOfContainer || '',
  containerNo: job.containerNo || '',
})

// required fields of the old form, in its order: [field, message]
const REQUIRED = [
  ['shipmentDate', 'Enter the shipment date'],
  ['docketNo', 'Enter the docket no'],
  ['clientId', 'Pick the party'],
  ['flightNo', 'Enter the flight no'],
  ['flightDate', 'Enter the flight date'],
  ['igmNo', 'Enter the IGM no'],
  ['igmDate', 'Enter the IGM date'],
  ['origin', 'Enter the origin'],
  ['destination', 'Enter the destination'],
  ['mawbNo', 'Enter the MAWB no'],
  ['quantityHawb', 'Enter the quantity of HAWB'],
]

/** row: the console to edit (null = new); prefill: an import job row to start a new console from */
export default function ConsoleForm({ row, prefill, onClose, onSaved }) {
  const navigate = useNavigate()
  const clients = useOptions('clients')
  const [form, setForm] = useState(() => (prefill && !row ? valuesFromJob(prefill) : valuesOf(row)))
  // an old console may carry a party name that is not in the list ("Select Party Name"): then it has to be picked
  const [pickedClient, setPickedClient] = useState(null)
  const startClient = row
    ? clients.find((client) => sameName(client.label, row.partyName))
    : prefill &&
      (clients.find((client) => String(client.value) === String(prefill.clientId ?? '')) ||
        clients.find((client) => sameName(client.label, prefill.clientName)))
  const clientId = pickedClient ?? (startClient?.value || '')
  const [saving, setSaving] = useState(false)
  const set = (name) => (value) =>
    setForm((current) => ({ ...current, [name]: value?.target ? value.target.value : value }))

  const save = async (event) => {
    event.preventDefault()
    const values = { ...form, clientId }
    const missing = REQUIRED.find(([field]) => !String(values[field] || '').trim())
    if (missing) return notify.warning(missing[1])
    if (!/^\d{1,6}$/.test(values.quantityHawb.trim())) return notify.warning('Quantity of HAWB must be a whole number')
    if (values.chargableWT && !/^\d+(\.\d{1,3})?$/.test(values.chargableWT.trim()))
      return notify.warning('Chargeable WT must be a number')
    setSaving(true)
    try {
      const { shipmentDate, ...changes } = values
      const result = await saveConsole(row?.id, row ? changes : { ...changes, shipmentDate })
      notify.success(row ? 'Console saved' : 'Console added', {
        description: `Shipment no ${result.console.beNo} · ${result.console.beDate}`,
        ...(prefill && {
          action: {
            label: 'Open console',
            onClick: () => navigate(`/expense-filling?type=console&id=${result.console.id}`),
          },
        }),
      })
      // from a job the MAWB / HAWB is that job's on purpose: only other matches are worth a warning
      const warnings = prefill
        ? result.warnings.filter((warning) => !warning.includes(`is also BE ${prefill.beNo} (`))
        : result.warnings
      for (const warning of warnings) notify.warning('Check MAWB / HAWB', { description: warning })
      onSaved()
      onClose()
    } catch (error) {
      notify.error('Console not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="tw:contents">
      <DialogBody>
        <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2 tw:md:grid-cols-4">
          <FormField label="Shipment No">
            <Input value={row?.beNo || 'Made on save'} readOnly disabled={!row} />
          </FormField>
          <FormField label="Shipment Date *">
            {row ? (
              <Input value={row.beDate || ''} readOnly />
            ) : (
              <DateInput value={form.shipmentDate} onValueChange={set('shipmentDate')} maxDate={today()} />
            )}
          </FormField>
          <FormField label="Docket No *">
            <Input value={form.docketNo} onChange={set('docketNo')} maxLength={100} />
          </FormField>
          <FormField label="MAWB No *">
            <Input value={form.mawbNo} onChange={set('mawbNo')} maxLength={200} />
          </FormField>
          <FormField label="Party Name *">
            <SearchSelect
              options={clients}
              value={clientId}
              onValueChange={(value) => setPickedClient(value || '')}
              placeholder={row?.partyName && !clientId ? `Pick again (was "${row.partyName}")` : 'Pick the party'}
            />
          </FormField>
          <FormField label="Sub Party Name">
            <Input value={form.subClientName} onChange={set('subClientName')} maxLength={200} />
          </FormField>
          <FormField label="Flight No *">
            <Input value={form.flightNo} onChange={set('flightNo')} maxLength={200} />
          </FormField>
          <FormField label="Flight Date *">
            <DateInput value={form.flightDate} onValueChange={set('flightDate')} />
          </FormField>
          <FormField label="IGM No *">
            <Input value={form.igmNo} onChange={set('igmNo')} maxLength={200} />
          </FormField>
          <FormField label="IGM Date *">
            <DateInput value={form.igmDate} onValueChange={set('igmDate')} />
          </FormField>
          <FormField label="Origin *">
            <Input value={form.origin} onChange={set('origin')} maxLength={200} />
          </FormField>
          <FormField label="Destination *">
            <Input value={form.destination} onChange={set('destination')} maxLength={200} />
          </FormField>
          <FormField label="Quantity of HAWB *">
            <Input value={form.quantityHawb} onChange={set('quantityHawb')} inputMode="numeric" maxLength={6} />
          </FormField>
          <FormField label="HAWB No">
            <Input value={form.hawbNo} onChange={set('hawbNo')} maxLength={200} />
          </FormField>
          <FormField label="Chargeable WT">
            <Input value={form.chargableWT} onChange={set('chargableWT')} inputMode="decimal" maxLength={20} />
          </FormField>
          <FormField label="Container Type">
            <SelectBox
              options={CONTAINER_TYPES}
              value={form.containerType}
              onValueChange={(value) => set('containerType')(value || '')}
              placeholder="—"
              clearable
              clearLabel="—"
            />
          </FormField>
          <FormField label="Container Size">
            <SelectBox
              options={CONTAINER_SIZES}
              value={form.containerSize}
              onValueChange={(value) => set('containerSize')(value || '')}
              placeholder="—"
              clearable
              clearLabel="—"
            />
          </FormField>
          <FormField label="Qty of Container">
            <Input value={form.nosOfContainer} onChange={set('nosOfContainer')} maxLength={100} />
          </FormField>
          <FormField label="Container No's" className="tw:sm:col-span-2 tw:md:col-span-4">
            <Textarea value={form.containerNo} onChange={set('containerNo')} maxLength={4000} rows={2} />
          </FormField>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="default" disabled={saving}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <Save />} {row ? 'Save console' : 'Add console'}
        </Button>
      </DialogFooter>
    </form>
  )
}
