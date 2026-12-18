import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, Printer, Save, Trash2 } from 'lucide-react'
import {
  Button,
  DateInput,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  FormField,
  SearchSelect,
  Skeleton,
  Switch,
  Textarea,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { useOptions } from '@/hooks/useOptions'
import { oldDateToYmd } from '@/utils/dates'
import { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab, openPrintPage } from '@/utils/fileDownload'
import {
  deleteShipment,
  fetchAirline,
  fetchBarcodeLabels,
  fetchChallan,
  fetchConversation,
  fetchStatus,
  fetchTracking,
  saveDetails,
  saveStatus,
} from './operationApi'
import ConsoleForm from './ConsoleForm'
import TrackingResult from './TrackingResult'
import { trackingButtons } from './trackingButtons'

// The popups of the Info icons. One is open at a time: <RowDialogs action={{ kind, row }} ... />

// shipment facts at the top of a popup (Job / party / BE no / date), each on its own light colour
function Facts({ row, numberLabel }) {
  const facts = [
    ['Job Id', row.jobId, 'tw:bg-sky-500/8 tw:border-sky-500/20'],
    ['Importer / Exporter', row.partyName, 'tw:bg-amber-500/8 tw:border-amber-500/20'],
    [numberLabel, row.beNo, 'tw:bg-emerald-500/8 tw:border-emerald-500/20'],
    ['Date', row.beDate, 'tw:bg-rose-500/8 tw:border-rose-500/20'],
  ]
  return (
    <div className="tw:grid tw:grid-cols-2 tw:gap-1.5 tw:md:grid-cols-[1fr_2fr_1fr_1fr]">
      {facts.map(([label, value, tone]) => (
        <div key={label} className={cn('tw:min-w-0 tw:rounded-md tw:border tw:px-2 tw:py-1', tone)}>
          <p className="tw:text-[10px] tw:font-semibold tw:text-muted-foreground tw:uppercase">{label}</p>
          <p className="tw:truncate tw:text-[12px] tw:font-medium">{value || '—'}</p>
        </div>
      ))}
    </div>
  )
}

function DetailsForm({ row, recordType, numberLabel, onClose, onSaved }) {
  const clients = useOptions('clients')
  const users = useOptions('users')
  const [form, setForm] = useState(() => ({
    portCode: row.portCode || '',
    jobId: row.jobId || '',
    mawbNo: row.mawbNo || '',
    hawbNo: row.hawbNo || '',
    clientId: row.clientId ? String(row.clientId) : '',
    docketNo: row.docketNo || '',
    shipmentStatus: row.shipmentStatus || '',
    igmNo: row.igmNo || '',
    igmDate: oldDateToYmd(row.igmDate),
    fileById: row.fileById ? String(row.fileById) : '',
    containerNo: row.containerNo || '',
  }))
  const [savedForm, setSavedForm] = useState(form)
  const [busy, setBusy] = useState('') // save | print
  const [tracking, setTracking] = useState(null) // { source, label, loading, sections, message, error }
  const asked = useRef(0)
  const changed = Object.keys(form).some((name) => form[name] !== savedForm[name])
  // the names are saved with the ids: without the lists a picked client would be saved with an empty name
  const namesReady = (!form.clientId || clients.length > 0) && (!form.fileById || users.length > 0)
  const waitHint = namesReady ? 'Please wait, working on it' : 'Loading the client and user names, please wait'
  const set = (name) => (value) =>
    setForm((current) => ({ ...current, [name]: value?.target ? value.target.value : value }))

  const saveForm = async () => {
    const nameOf = (options, id) => options.find((option) => option.value === id)?.label || null
    await saveDetails(recordType, row.id, {
      ...form,
      clientId: form.clientId || null,
      clientName: nameOf(clients, form.clientId),
      fileById: form.fileById || null,
      fileByName: nameOf(users, form.fileById),
    })
    setSavedForm(form)
    onSaved()
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy('save')
    try {
      await saveForm()
      notify.success('Shipment details saved', { description: `${numberLabel} ${row.beNo}` })
      onClose()
    } catch (error) {
      notify.error('Details not saved', { description: errorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  // the challan prints the saved client, so a changed form is saved first
  const printChallan = async () => {
    setBusy('print')
    try {
      if (changed) await saveForm()
      await openPrintPage(() => fetchChallan(recordType, row.id))
    } catch (error) {
      notify.error('Challan not printed', { description: await blobErrorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  // only the last button pressed shows its answer
  const track = async ({ source, label, numbers }) => {
    const turn = ++asked.current
    setTracking({ source, label, loading: true })
    try {
      const answer = await fetchTracking(recordType, row.id, source, numbers)
      if (turn === asked.current) setTracking({ source, label, ...answer })
    } catch (error) {
      if (turn === asked.current) setTracking({ source, label, error: errorMessage(error) })
    }
  }

  return (
    <form onSubmit={save} className="tw:contents">
      <DialogBody>
        <Facts row={row} numberLabel={numberLabel} />
        <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-4">
          <FormField label="Port Code">
            <Input value={form.portCode} onChange={set('portCode')} maxLength={100} />
          </FormField>
          <FormField label="Job Id">
            <Input value={form.jobId} onChange={set('jobId')} maxLength={100} />
          </FormField>
          <FormField label="MAWB No">
            <Input value={form.mawbNo} onChange={set('mawbNo')} maxLength={100} />
          </FormField>
          <FormField label="HAWB No">
            <Input value={form.hawbNo} onChange={set('hawbNo')} maxLength={100} />
          </FormField>
          <FormField label="Client" className="tw:col-span-2">
            <SearchSelect
              options={clients}
              value={form.clientId}
              onValueChange={set('clientId')}
              placeholder="Pick the client"
            />
          </FormField>
          <FormField label="Docket No">
            <Input value={form.docketNo} onChange={set('docketNo')} maxLength={100} />
          </FormField>
          <FormField label="IGM No">
            <Input value={form.igmNo} onChange={set('igmNo')} maxLength={100} />
          </FormField>
          <FormField label="IGM Date">
            <DateInput value={form.igmDate} onValueChange={set('igmDate')} />
          </FormField>
          <FormField label="File By" className="tw:col-span-2 tw:md:col-span-3">
            <SearchSelect
              options={users}
              value={form.fileById}
              onValueChange={set('fileById')}
              placeholder="Who handles the file"
            />
          </FormField>
          <FormField label="Current Status" className="tw:col-span-2 tw:md:col-span-4">
            <Input value={form.shipmentStatus} onChange={set('shipmentStatus')} maxLength={1000} />
          </FormField>
          <FormField label="Container No's (comma separated)" className="tw:col-span-2 tw:md:col-span-4">
            <Input
              value={form.containerNo}
              onChange={set('containerNo')}
              maxLength={1000}
              placeholder="ABCU1234567, ..."
            />
          </FormField>
        </div>
        {tracking && <TrackingResult tracking={tracking} onClose={() => setTracking(null)} />}
      </DialogBody>
      <DialogFooter className="tw:flex-wrap">
        {trackingButtons(recordType, form).map((button) => (
          <Button
            key={button.source}
            type="button"
            variant="danger"
            disabled={Boolean(button.problem) || tracking?.loading}
            disabledHint={button.problem || 'Waiting for the last answer'}
            onClick={() => track(button)}
          >
            {tracking?.loading && tracking.source === button.source && <LoaderCircle className="tw:animate-spin" />}
            {button.label}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={printChallan}
          disabled={Boolean(busy) || (changed && !namesReady)}
          disabledHint={waitHint}
        >
          {busy === 'print' ? <LoaderCircle className="tw:animate-spin" /> : <Printer />}
          {changed ? 'Save & print challan' : 'Print challan'}
        </Button>
        <Button type="submit" variant="default" disabled={Boolean(busy) || !namesReady} disabledHint={waitHint}>
          {busy === 'save' ? <LoaderCircle className="tw:animate-spin" /> : <Save />} Save
        </Button>
      </DialogFooter>
    </form>
  )
}

// ---------- lines: daily status (old "Daily Updates") ----------
function StatusForm({ row, recordType, numberLabel, onClose, onSaved }) {
  const [data, setData] = useState(null)
  const [step, setStep] = useState('')
  const [text, setText] = useState('')
  const [priority, setPriority] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const load = async () => {
      try {
        const result = await fetchStatus(recordType, row.id)
        setData(result)
        setPriority(result.isPriorityPlan)
      } catch (error) {
        notify.warning('Daily status not available', { description: errorMessage(error) })
        onClose()
      }
    }
    load()
  }, [recordType, row.id, onClose])

  const steps = (data?.steps || []).map((item) => ({ value: String(item.step), label: item.description }))
  const pick = (value) => {
    setStep(value)
    setText(steps.find((option) => option.value === value)?.label?.replace(/,/g, ' ') || '')
  }

  const save = async () => {
    if (!step) return notify.warning('Pick a status first')
    setSaving(true)
    try {
      await saveStatus(recordType, row.id, { statusCounter: Number(step), description: text, isPriorityPlan: priority })
      notify.success('Status updated', { description: text })
      onSaved()
      onClose()
    } catch (error) {
      notify.error('Status not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogBody>
        <Facts row={row} numberLabel={numberLabel} />
        <FormField label="History">
          <div className="tw:max-h-40 tw:overflow-y-auto tw:rounded-md tw:border tw:border-border">
            {!data && <Skeleton className="tw:m-2 tw:h-16" />}
            {data && !data.history.length && (
              <p className="tw:p-2 tw:text-[12px] tw:text-muted-foreground">No status saved yet</p>
            )}
            {data?.history.map((line, index) => (
              <p
                key={index}
                className="tw:border-b tw:border-table-line tw:px-2 tw:py-1 tw:text-[12px] tw:last:border-b-0"
              >
                {line}
              </p>
            ))}
          </div>
        </FormField>
        <FormField label="Update Status">
          <SearchSelect
            options={steps}
            value={step}
            onValueChange={pick}
            placeholder="Pick the next status"
            disabled={!data}
          />
        </FormField>
        <FormField label="Today's update">
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value.replace(/,/g, ''))}
            rows={3}
            placeholder="Today's update..."
            maxLength={1000}
          />
        </FormField>
        <label className="tw:flex tw:items-center tw:gap-2 tw:text-[12px]">
          <Switch checked={priority} onCheckedChange={setPriority} /> Priority plan
        </label>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="default" onClick={save} disabled={saving || !data}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <Save />} Update
        </Button>
      </DialogFooter>
    </>
  )
}

// ---------- chat: the shipment's e-mail ----------
function ConversationView({ row, recordType, onClose }) {
  const [mail, setMail] = useState(null)
  useEffect(() => {
    const load = async () => {
      try {
        setMail(await fetchConversation(recordType, row.id))
      } catch (error) {
        notify.info('No conversation', { description: errorMessage(error) })
        onClose()
      }
    }
    load()
  }, [recordType, row.id, onClose])

  const print = () => {
    const win = window.open('', '_blank', 'width=800,height=700')
    if (!win) return notify.warning('Popup blocked', { description: 'Allow popups for this site to print' })
    win.document.title = mail.subject || 'E-mail'
    const pre = win.document.createElement('pre')
    pre.style.cssText = 'white-space:pre-wrap;font:13px system-ui'
    pre.textContent = `${mail.subject || ''}\n\n${mail.body || ''}`
    win.document.body.appendChild(pre)
    win.print()
  }

  return (
    <>
      <DialogBody>
        {!mail ? (
          <Skeleton className="tw:h-40" />
        ) : (
          <>
            <p className="tw:text-[13px] tw:font-semibold">{mail.subject}</p>
            <div className="tw:max-h-[55vh] tw:overflow-y-auto tw:rounded-md tw:border tw:border-border tw:p-2 tw:text-[12px] tw:whitespace-pre-wrap">
              {mail.body}
            </div>
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button variant="default" onClick={print} disabled={!mail}>
          <Printer /> Print
        </Button>
      </DialogFooter>
    </>
  )
}

// ---------- barcode: airport labels ----------
function BarcodeForm({ row, recordType, onClose }) {
  const [form, setForm] = useState({
    airline: '',
    mawbNo: row.mawbNo || '',
    hawbNo: row.hawbNo || '',
    packages: row.packages || '',
    weight: row.weight || '',
    origin: row.origin || '',
    destination: row.destination || '',
    count: Number.parseInt(row.packages, 10) || 1,
  })
  const [busy, setBusy] = useState(false)
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const prefix = form.mawbNo.slice(0, 3)

  useEffect(() => {
    if (!/^\d{3}$/.test(prefix)) return
    const load = async () => {
      try {
        const airline = await fetchAirline(prefix)
        if (airline) setForm((current) => ({ ...current, airline }))
      } catch {
        // the airline is typed by hand when it is not known
      }
    }
    load()
  }, [prefix])

  const print = async () => {
    if (!/^\d{3}/.test(form.mawbNo))
      return notify.warning('Check the MAWB', { description: 'It must start with the 3 digit airline code' })
    if (!form.origin || !form.destination) return notify.warning('Origin and destination are required')
    setBusy(true)
    try {
      await openBlobInNewTab(() => fetchBarcodeLabels(recordType, row.id, form))
      notify.success('Labels ready', { description: `${form.count} label(s) for ${form.mawbNo}` })
      onClose()
    } catch (error) {
      notify.error('Labels not made', { description: await blobErrorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <DialogBody>
        <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-4">
          <FormField label="Importer / Exporter" className="tw:col-span-2">
            <Input value={row.partyName || ''} readOnly />
          </FormField>
          <FormField label="Airline" className="tw:col-span-2">
            <Input value={form.airline} onChange={set('airline')} placeholder="Found from the MAWB code" />
          </FormField>
          <FormField label="MAWB" className="tw:col-span-2">
            <Input value={form.mawbNo} onChange={set('mawbNo')} />
          </FormField>
          <FormField label="HAWB" className="tw:col-span-2">
            <Input value={form.hawbNo} onChange={set('hawbNo')} />
          </FormField>
          <FormField label="Packets">
            <Input value={form.packages} onChange={set('packages')} />
          </FormField>
          <FormField label="Weight">
            <Input value={form.weight} onChange={set('weight')} />
          </FormField>
          <FormField label="Origin *">
            <Input value={form.origin} onChange={set('origin')} />
          </FormField>
          <FormField label="Destination *">
            <Input value={form.destination} onChange={set('destination')} />
          </FormField>
          <FormField label="Count of labels">
            <Input type="number" min={1} max={500} value={form.count} onChange={set('count')} />
          </FormField>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="default" onClick={print} disabled={busy}>
          {busy ? <LoaderCircle className="tw:animate-spin" /> : <Printer />} Print labels
        </Button>
      </DialogFooter>
    </>
  )
}

// ---------- trash: delete ----------
function DeleteConfirm({ row, recordType, numberLabel, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const remove = async () => {
    setBusy(true)
    try {
      await deleteShipment(recordType, row.id)
      notify.success('Shipment deleted', {
        description: `${numberLabel} ${row.beNo} and its expenses / DSR were removed`,
      })
      onSaved()
      onClose()
    } catch (error) {
      notify.error('Not deleted', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <DialogBody>
        <Facts row={row} numberLabel={numberLabel} />
        <p className="tw:text-[12px] tw:text-muted-foreground">
          This removes the shipment, its expense rows, its DSR entry and its BOE / gatepass files. It cannot be undone.
        </p>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Keep it
        </Button>
        <Button variant="danger" onClick={remove} disabled={busy}>
          {busy ? <LoaderCircle className="tw:animate-spin" /> : <Trash2 />} Delete
        </Button>
      </DialogFooter>
    </>
  )
}

/** Import list: a new console prefilled from the job's row */
function ConsoleFromJobForm({ row, onClose, onSaved }) {
  return <ConsoleForm prefill={row} onClose={onClose} onSaved={onSaved} />
}

const DIALOGS = {
  details: {
    title: 'Update shipment details',
    description: 'Job, port, MAWB / HAWB, client, docket, IGM and containers',
    size: 'tw:sm:max-w-3xl',
    body: DetailsForm,
  },
  status: {
    title: 'Daily status',
    description: 'History and the next update of the DSR',
    size: 'tw:sm:max-w-2xl',
    body: StatusForm,
  },
  conversation: {
    title: 'E-mail conversation',
    description: 'The last e-mail saved for this shipment',
    size: 'tw:sm:max-w-2xl',
    body: ConversationView,
  },
  barcode: {
    title: 'Airport barcode labels',
    description: 'One 100 × 125 mm label per piece',
    size: 'tw:sm:max-w-2xl',
    body: BarcodeForm,
  },
  delete: {
    title: 'Delete this shipment?',
    description: 'Admin / Director only',
    size: 'tw:sm:max-w-xl',
    body: DeleteConfirm,
  },
  // Console tab: row null = a new console
  consoleForm: {
    title: (row) => (row ? `Edit console ${row.beNo}` : 'New console'),
    description: (row) =>
      row ? `${row.beDate} · ${row.partyName || ''}` : 'Break bulk registration; the shipment no is given on save',
    size: 'tw:sm:max-w-4xl',
    body: ConsoleForm,
  },
  consoleFromJob: {
    title: 'New console from this job',
    description: (row) => `From BE ${row.beNo} · ${row.beDate} · ${row.partyName || ''}`,
    size: 'tw:sm:max-w-4xl',
    body: ConsoleFromJobForm,
  },
}

const textOf = (value, row) => (typeof value === 'function' ? value(row) : value)

/** action: { kind, row } or null */
export default function RowDialogs({ action, recordType, numberLabel, onClose, onSaved }) {
  const dialog = action && DIALOGS[action.kind]
  const Body = dialog?.body
  return (
    <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && onClose()}>
      {dialog && (
        <DialogContent className={cn('tw:max-h-[90vh]', dialog.size)}>
          <DialogHeader>
            <DialogTitle>{textOf(dialog.title, action.row)}</DialogTitle>
            <DialogDescription>{textOf(dialog.description, action.row)}</DialogDescription>
          </DialogHeader>
          <Body
            row={action.row}
            recordType={recordType}
            numberLabel={numberLabel}
            onClose={onClose}
            onSaved={onSaved}
          />
        </DialogContent>
      )}
    </Dialog>
  )
}
