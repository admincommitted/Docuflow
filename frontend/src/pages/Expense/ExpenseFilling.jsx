import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Banknote,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileCheck,
  FileText,
  Info,
  LoaderCircle,
  Lock,
  LockOpen,
  Paperclip,
  Pencil,
  Plus,
  Send,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  DateInput,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FileButton,
  FormField,
  Hint,
  IconButton,
  Input,
  SearchSelect,
  Segmented,
  Skeleton,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { BoeLinksCell } from '@/pages/Operation/rowCells'
import { RequirePage } from '@/routes/guards'
import { PAGES } from '@/routes/pages'
import { useOptions } from '@/hooks/useOptions'
import { today } from '@/utils/dates'
import { errorMessage, prefetchApi } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab } from '@/utils/fileDownload'
import {
  addExpenseLine,
  deleteExpenseLine,
  editExpenseLine,
  fetchExpenseFile,
  fetchExpenseReceipt,
  sendForApproval,
  setExpenseClosed,
} from './expenseApi'
import { approveExpenseLines, rejectExpenseLines } from '@/pages/Approvals/approvalsApi'
import BillCard from './BillCard'
import { expenseFillingUrl, readJobNav } from './jobNav'
import PayDialog from './PayDialog'
import ReasonDialog from './ReasonDialog'

// Expense Filling of one shipment (old /ExpenseFile/ExpenseForm), opened from the "Filling" link of the list or from
// the Work Queue page. Approvers approve / reject the lines and the bill here (old expenseApprovalForm / billApproveForm),
// accounts pay the lines that wait for them (old Account viewExpenses).

// console = a break bulk console of the Console tab (lines only saved; released instead of sent for approval)
const TYPE_PAGE = { import: PAGES.importOperation, export: PAGES.exportOperation, console: PAGES.importConsole }
const LIST_PATH = {
  import: '/import-operation',
  export: '/export-operation',
  console: '/import-operation?view=console',
}
const NUMBER_LABEL = { import: 'BE', export: 'SB', console: 'Shipment' }
const QUEUE_TABS = ['expenses', 'bills', 'accounts', 'billing']

// opened from a Work Queue tab: once that tab's work on the job is finished, the next job of the tab's page opens
const DONE_TAB = {
  pay: 'accounts',
  approve: 'expenses',
  reject: 'expenses',
  bill: 'bills',
  makeBill: 'billing',
  sendBill: 'billing',
}
const TAB_WORK_LEFT = {
  accounts: (data) => data.expenses.some((row) => row.payable),
  expenses: (data) => data.expenses.some((row) => row.stage === 'withDirector'),
  bills: (data) => data.bill?.state === 'pending',
  // billed but the expense filling is still open: nothing more billing can do here now
  billing: (data) => data.bill?.state === 'billed' && Boolean(data.shipment.isClosed),
}
const ADVANCE_DELAY_MS = 1200
const jobLabel = (job) => `${NUMBER_LABEL[job.recordType] || 'BE'} ${job.beNo || job.shipmentId}`

// the shipment's document columns -> the document kinds the list's c / f / b / g links use
const DOCUMENT_KIND = {
  customCopyPath: 'custom-copy',
  emailFirstCopy_Pdf: 'first-copy',
  Email_Configuration_Pdf_Url: 'final-copy',
  gatepass_url: 'gatepass',
}

// where a saved line is now: the old page's sections, one tab each
const STAGES = {
  saved: { label: 'Saved', tab: 'Saved (not sent)', variant: 'info' },
  withDirector: { label: 'With director', tab: 'With director', variant: 'warning' },
  inAccount: { label: 'In accounts', tab: 'In accounts', variant: 'secondary' },
  billPending: { label: 'Paid / bill pending', tab: 'Bill pending', variant: 'info' },
  billed: { label: 'Billed', tab: 'Billed', variant: 'success' },
  rejected: { label: 'Rejected', tab: 'Rejected', variant: 'destructive' },
  deleted: { label: 'Deleted', tab: 'Deleted', variant: 'destructive' },
}
const isDeleted = (row) => row.stage === 'deleted'

// a line without a button in the Action column says why (approve / reject is only for lines waiting with the director)
function noActionReason(row, data) {
  switch (row.stage) {
    case 'withDirector':
      return 'Only a director can approve it'
    case 'inAccount':
      return 'Approved, waiting for payment'
    case 'billPending':
      return 'Approved and paid, waiting for bill'
    case 'billed':
      return 'Billed, nothing left to do'
    case 'rejected':
      return 'Rejected by the director'
    case 'deleted':
      return `Deleted${row.deletedBy ? ` by ${row.deletedBy}` : ''}${row.deletedAt ? ` on ${row.deletedAt}` : ''}`
    case 'saved':
      return data.shipment.isClosed ? 'Filling is closed, open it to edit' : 'Not sent yet, use Send'
    default:
      return null
  }
}

function NoActionInfo({ text }) {
  if (!text) return null
  return (
    <Hint text={text}>
      <span
        className="tw:inline-flex tw:size-6 tw:items-center tw:justify-center tw:text-muted-foreground"
        tabIndex={0}
      >
        <Info className="tw:size-3.5" />
      </span>
    </Hint>
  )
}

const CLEARANCE_TYPES = ['Custom Clearence', 'Freight', 'Both']
const money = (value) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

function Fact({ label, value, wide }) {
  return (
    <div className={cn('tw:min-w-0 tw:rounded-md tw:border tw:border-border tw:px-2 tw:py-1', wide && 'tw:col-span-2')}>
      <p className="tw:truncate tw:text-[10px] tw:font-medium tw:text-muted-foreground tw:uppercase">{label}</p>
      <p className="tw:truncate tw:text-[12px] tw:font-semibold" title={value || undefined}>
        {value || '—'}
      </p>
    </div>
  )
}

/** Closed by default: the header shows the main facts, the rest opens on a click. */
function ShipmentFacts({ shipment, recordType, numberLabel }) {
  const [open, setOpen] = useState(false)
  const isConsole = recordType === 'console'
  const facts = isConsole
    ? [
        ['Party', shipment.partyName, true],
        ['Shipment No', shipment.beNo],
        ['Shipment Date', shipment.beDate],
        ['Docket No', shipment.docketNo],
        ['Sub Party', shipment.subPartyName],
        ['MAWB No', shipment.mawbNo],
        ['HAWB No', shipment.hawbNo],
        ['Qty HAWB', shipment.quantityHawb],
        ['Flight', [shipment.flightNo, shipment.flightDate].filter(Boolean).join(' · ')],
        ['IGM', [shipment.igmNo, shipment.igmDate].filter(Boolean).join(' · ')],
        ['Origin → Dest.', `${shipment.origin || '—'} → ${shipment.destination || '—'}`],
        ['Chargeable WT', shipment.chargableWT],
      ]
    : [
        ['Importer / Exporter', shipment.partyName, true],
        [`${numberLabel} No`, shipment.beNo],
        [`${numberLabel} Date`, shipment.beDate],
        ['Job Id', shipment.jobId],
        ['Port', shipment.portCode],
        ['MAWB / MBL', shipment.mawbNo],
        ['HAWB / HBL', shipment.hawbNo],
        ['Docket No', shipment.docketNo],
        ['Agent', shipment.clientName],
        ['Assess. value', shipment.assessableValue],
        ['Duty', shipment.dutyValue],
      ]
  const row = {
    id: shipment.id,
    beType: shipment.beType,
    documents: shipment.documents.map((column) => DOCUMENT_KIND[column]),
  }
  const summary = isConsole
    ? [shipment.partyName, `Console ${shipment.beNo} · ${shipment.beDate}`, `MAWB ${shipment.mawbNo || '—'}`]
    : [
        shipment.partyName,
        `${numberLabel} ${shipment.beNo} · ${shipment.beDate}`,
        `Job ${shipment.jobId || '—'}`,
        `Duty ${shipment.dutyValue || '—'}`,
      ]
  return (
    <div className="tw:overflow-hidden tw:rounded-lg tw:border tw:border-primary/55 tw:bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="tw:flex tw:w-full tw:items-center tw:gap-2 tw:bg-primary/15 tw:px-2.5 tw:py-1.5 tw:text-left tw:transition-colors tw:hover:bg-primary/25"
      >
        <ChevronDown
          className={cn('tw:size-4 tw:shrink-0 tw:text-primary tw:transition-transform', !open && 'tw:-rotate-90')}
        />
        <span className="tw:shrink-0 tw:text-[12px] tw:font-semibold tw:text-strip-title">Shipment details</span>
        <span className="tw:flex tw:min-w-0 tw:flex-1 tw:items-center tw:gap-1.5 tw:overflow-hidden tw:text-[12px]">
          {summary.map((part, index) => (
            <span
              key={index}
              className={cn('tw:truncate', index === 0 ? 'tw:font-semibold' : 'tw:shrink-0 tw:text-muted-foreground')}
            >
              {index > 0 && <span className="tw:mr-1.5 tw:text-border">|</span>}
              {part}
            </span>
          ))}
        </span>
        {shipment.isClosed && <Badge variant="success">{isConsole ? 'Released' : 'Expenses closed'}</Badge>}
        <span className="tw:shrink-0 tw:text-[11px] tw:font-medium tw:text-primary">{open ? 'Hide' : 'Show all'}</span>
      </button>
      {open && (
        <div className="tw:flex tw:flex-col tw:gap-1.5 tw:border-t tw:border-primary/40 tw:p-2">
          <div className="tw:grid tw:grid-cols-2 tw:gap-1.5 tw:sm:grid-cols-3 tw:md:grid-cols-6 tw:xl:grid-cols-12">
            {facts.map(([label, value, wide]) => (
              <Fact key={label} label={label} value={value} wide={wide} />
            ))}
          </div>
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
            {!isConsole && <BoeLinksCell row={row} recordType={recordType} />}
            {shipment.isClosed && (
              <span className="tw:text-[11px] tw:text-muted-foreground">Use “Open again” to add more expenses.</span>
            )}
            {shipment.additionalInfo.map((info) => (
              <span
                key={info}
                className="tw:rounded tw:bg-amber-500/10 tw:px-1.5 tw:py-0.5 tw:text-[11px] tw:text-amber-800 tw:dark:text-amber-300"
              >
                {info}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

const emptyLine = () => ({
  chargeId: '',
  amount: '',
  paymode: 'Receipted',
  date: today(),
  narration: 'N/A',
  directorApproval: false,
  expenseById: '',
})

const shipmentValues = (shipment) => ({
  docketNo: shipment.docketNo || '',
  cargoTypeId: shipment.cargoTypeId ? String(shipment.cargoTypeId) : '',
  clientId: shipment.clientId ? String(shipment.clientId) : '',
  subClientId: shipment.subClientId ? String(shipment.subClientId) : '',
  chargableWT: shipment.chargableWT || '',
  containerType: shipment.containerType || '',
  containerSize: shipment.containerSize || '',
  nosOfContainer: shipment.nosOfContainer || '',
  containerNo: shipment.containerNo || '',
  clearanceType: shipment.clearanceType || 'Custom Clearence',
  fileById: shipment.fileById ? String(shipment.fileById) : '',
})

/** The body of the "Add expense" popup: the shipment's file fields and one expense line. */
function ExpenseForm({ data, recordType, id, onClose, onSaved }) {
  const isConsole = recordType === 'console'
  const clients = useOptions('clients')
  const users = useOptions('users')
  const cargoTypes = useOptions('cargo-types')
  const { shipment, charges } = data
  const [file, setFile] = useState(() => shipmentValues(shipment))
  const [line, setLine] = useState(emptyLine)
  const [receipt, setReceipt] = useState(null)
  const [saving, setSaving] = useState('')
  const chargeOptions = useMemo(
    () => charges.map((charge) => ({ value: String(charge.id), label: charge.label })),
    [charges],
  )
  const charge = charges.find((item) => String(item.id) === line.chargeId)

  const setF = (name) => (value) =>
    setFile((current) => ({ ...current, [name]: value?.target ? value.target.value : value }))
  const setL = (name) => (value) =>
    setLine((current) => ({ ...current, [name]: value?.target ? value.target.value : value }))
  const nameOf = (options, value) => options.find((option) => option.value === value)?.label || null

  const pickExpenseBy = (value) =>
    setLine((current) => ({
      ...current,
      expenseById: value,
      narration: value ? nameOf(users, value) || 'N/A' : 'BY HAND',
    }))

  // keepOpen: "Add & next" clears the line for the next one, "Add expense" closes the popup
  const add = async (keepOpen) => {
    if (!line.chargeId) return notify.warning('Pick the charge')
    if (!/^\d+(\.\d{1,2})?$/.test(line.amount))
      return notify.warning('Check the amount', { description: 'A number, up to 2 decimals' })
    if (line.paymode === 'Receipted' && !receipt)
      return notify.warning('Attach the receipt', { description: 'A receipted expense needs its receipt file' })
    setSaving(keepOpen ? 'next' : 'add')
    try {
      const result = await addExpenseLine(
        recordType,
        id,
        {
          ...file,
          ...line,
          clientName: nameOf(clients, file.clientId),
          subClientName: nameOf(clients, file.subClientId),
          fileByName: nameOf(users, file.fileById),
          expenseById: line.expenseById || null,
        },
        line.paymode === 'Receipted' ? receipt : null,
      )
      notify.success('Expense added', {
        description: `${charge?.name} · ₹${line.amount} · ${STAGES[result.stage].label}`,
      })
      onSaved()
      if (!keepOpen) return onClose()
      setLine(emptyLine())
      setReceipt(null)
    } catch (error) {
      notify.error('Expense not saved', { description: errorMessage(error) })
    } finally {
      setSaving('')
    }
  }

  return (
    <>
      <DialogBody className="tw:flex tw:flex-col tw:gap-3">
        {/* a console keeps its facts on the console itself (Edit on the list) */}
        <section className={cn('tw:flex tw:flex-col tw:gap-2', isConsole && 'tw:hidden')}>
          <p className="tw:text-[12px] tw:font-semibold tw:text-strip-title">Shipment</p>
          <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2 tw:md:grid-cols-3">
            <FormField label="Cargo Type">
              <SearchSelect
                options={cargoTypes}
                value={file.cargoTypeId}
                onValueChange={setF('cargoTypeId')}
                placeholder="Cargo type"
              />
            </FormField>
            <FormField label="Docket No">
              <Input
                value={file.docketNo}
                onChange={setF('docketNo')}
                readOnly={Boolean(shipment.docketNo)}
                maxLength={100}
              />
            </FormField>
            <FormField label="File By">
              <SearchSelect
                options={users}
                value={file.fileById}
                onValueChange={setF('fileById')}
                placeholder="Who handles the file"
              />
            </FormField>
            <FormField label="Agent Name">
              <SearchSelect
                options={clients}
                value={file.clientId}
                onValueChange={setF('clientId')}
                placeholder="Agent / client"
              />
            </FormField>
            <FormField label="Sub-Agent Name">
              <SearchSelect
                options={clients}
                value={file.subClientId}
                onValueChange={setF('subClientId')}
                placeholder="Sub-agent (optional)"
              />
            </FormField>
            <FormField label="Chargeable WT">
              <Input value={file.chargableWT} onChange={setF('chargableWT')} inputMode="decimal" />
            </FormField>
            <FormField label="Container Type">
              <Segmented options={['LCL', 'FCL']} value={file.containerType} onValueChange={setF('containerType')} />
            </FormField>
            <FormField label="Container Size">
              <Segmented options={['20', '40']} value={file.containerSize} onValueChange={setF('containerSize')} />
            </FormField>
            <FormField label="Qty of Container">
              <Input value={file.nosOfContainer} onChange={setF('nosOfContainer')} maxLength={20} />
            </FormField>
            <FormField label="Container No's" className="tw:sm:col-span-2">
              <Input value={file.containerNo} onChange={setF('containerNo')} maxLength={1000} />
            </FormField>
            <FormField label="Clearance Type">
              <Segmented options={CLEARANCE_TYPES} value={file.clearanceType} onValueChange={setF('clearanceType')} />
            </FormField>
          </div>
        </section>

        <section className={cn('tw:flex tw:flex-col tw:gap-2', !isConsole && 'tw:border-t tw:border-border tw:pt-3')}>
          <p className="tw:text-[12px] tw:font-semibold tw:text-strip-title">Expense line</p>
          <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2 tw:md:grid-cols-3">
            <FormField label="Charge Type *" className="tw:sm:col-span-2">
              <SearchSelect
                options={chargeOptions}
                value={line.chargeId}
                onValueChange={setL('chargeId')}
                placeholder="Pick the charge"
              />
            </FormField>
            <FormField label="Amount *">
              <Input value={line.amount} onChange={setL('amount')} inputMode="decimal" placeholder="0.00" />
            </FormField>
            {!isConsole && (
              <FormField label="Date">
                <DateInput value={line.date} onValueChange={setL('date')} />
              </FormField>
            )}
            <FormField label="Receipt">
              <Segmented
                options={['Receipted', 'Non-Receipted']}
                value={line.paymode}
                onValueChange={setL('paymode')}
              />
            </FormField>
            <FormField label="Receipt file">
              {line.paymode === 'Receipted' ? (
                <FileButton
                  variant="outline"
                  onFiles={(files) => setReceipt(files[0] || null)}
                  className="tw:w-full tw:justify-start"
                >
                  <Paperclip /> <span className="tw:truncate">{receipt ? receipt.name : 'Choose file'}</span>
                </FileButton>
              ) : (
                <span className="tw:flex tw:h-7 tw:items-center tw:text-[12px] tw:text-muted-foreground">
                  Not needed
                </span>
              )}
            </FormField>
            {!isConsole && (
              <>
                <FormField label="Expense By">
                  <SearchSelect
                    options={users}
                    value={line.expenseById}
                    onValueChange={pickExpenseBy}
                    placeholder="Who paid"
                  />
                </FormField>
                <FormField label="Narration">
                  <Input value={line.narration} onChange={setL('narration')} maxLength={1000} />
                </FormField>
                <FormField label="Director approval?">
                  <label className="tw:flex tw:h-7 tw:items-center tw:gap-2 tw:text-[12px]">
                    <Switch checked={line.directorApproval} onCheckedChange={setL('directorApproval')} />
                    {line.directorApproval ? 'Yes' : 'No'}
                  </label>
                </FormField>
              </>
            )}
          </div>
          {(charge?.directToBill || (charge?.needsDirector && !isConsole)) && (
            <p className="tw:text-[11px] tw:text-muted-foreground">
              {charge?.directToBill && 'This charge goes straight to billing. '}
              {charge?.needsDirector && !isConsole && 'This charge waits for the director’s approval.'}
            </p>
          )}
        </section>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="outline" disabled={Boolean(saving)} onClick={() => add(true)}>
          {saving === 'next' ? <LoaderCircle className="tw:animate-spin" /> : <Plus />} Add & next
        </Button>
        <Button variant="default" disabled={Boolean(saving)} onClick={() => add(false)}>
          {saving === 'add' ? <LoaderCircle className="tw:animate-spin" /> : <Plus />} Add expense
        </Button>
      </DialogFooter>
    </>
  )
}

// why no line of this file can change now (the server checks the same); null: lines may change
function fileLockOf(data) {
  if (!data.canEdit) return 'Only the operation team can change expense lines'
  if (data.shipment.isClosed) return 'The filling is closed: use “Open again” first'
  if (data.bill?.state === 'pending') return 'The bill waits for approval: expenses cannot change now'
  if (data.bill?.state === 'approved') return 'The bill is approved: expenses cannot change now'
  return null
}

/** Change a saved line: amount, date, pay mode, receipt, narration; the charge only while it is not sent. */
function EditLineDialog({ row, data, recordType, id, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    chargeId: row?.chargeId ? String(row.chargeId) : '',
    amount: row?.amount || '',
    date: row?.date || today(),
    paymode: row?.paymode === 'Non-Receipted' ? 'Non-Receipted' : 'Receipted',
    narration: row?.narration || 'N/A',
  }))
  const [receipt, setReceipt] = useState(null)
  const [saving, setSaving] = useState(false)
  const chargeOptions = useMemo(
    () =>
      data.charges
        .filter((charge) => !charge.directToBill && !charge.needsDirector)
        .map((charge) => ({ value: String(charge.id), label: charge.label })),
    [data.charges],
  )
  const canChangeCharge = row?.stage === 'saved'
  const set = (name) => (value) =>
    setForm((current) => ({ ...current, [name]: value?.target ? value.target.value : value }))
  const goesBack = row?.stage === 'rejected' || (row?.directorActed && Number(form.amount) !== Number(row?.amount))

  const save = async () => {
    if (!/^\d+(\.\d{1,2})?$/.test(form.amount))
      return notify.warning('Check the amount', { description: 'A number, up to 2 decimals' })
    if (form.paymode === 'Receipted' && !receipt && !row.hasFile)
      return notify.warning('Attach the receipt', { description: 'A receipted expense needs its receipt file' })
    setSaving(true)
    try {
      const change = { ...form, chargeId: canChangeCharge && form.chargeId ? form.chargeId : null }
      const result = await editExpenseLine(
        recordType,
        id,
        row.id,
        change,
        form.paymode === 'Receipted' ? receipt : null,
      )
      notify.success(result.message || 'Expense line changed', { description: `${row.charge} · ₹${form.amount}` })
      onSaved()
      onClose()
    } catch (error) {
      notify.error('Not changed', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={Boolean(row)} onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent className="tw:sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit expense line</DialogTitle>
          <DialogDescription>
            {row?.charge} · ₹{row?.amount} · {STAGES[row?.stage]?.label}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2">
          <FormField label="Charge Type" className="tw:sm:col-span-2">
            {canChangeCharge ? (
              <SearchSelect options={chargeOptions} value={form.chargeId} onValueChange={set('chargeId')} />
            ) : (
              <Hint text="A sent line keeps its charge. For another charge delete this line and add a new one.">
                <span className="tw:flex tw:h-7 tw:items-center tw:truncate tw:rounded-md tw:border tw:border-input tw:bg-muted tw:px-2 tw:text-[12px]">
                  {row?.charge}
                </span>
              </Hint>
            )}
          </FormField>
          <FormField label="Amount *">
            <Input value={form.amount} onChange={set('amount')} inputMode="decimal" />
          </FormField>
          {recordType !== 'console' && (
            <FormField label="Date">
              <DateInput value={form.date} onValueChange={set('date')} />
            </FormField>
          )}
          <FormField label="Receipt">
            <Segmented options={['Receipted', 'Non-Receipted']} value={form.paymode} onValueChange={set('paymode')} />
          </FormField>
          <FormField label="Receipt file">
            {form.paymode === 'Receipted' ? (
              <FileButton
                variant="outline"
                onFiles={(files) => setReceipt(files[0] || null)}
                className="tw:w-full tw:justify-start"
              >
                <Paperclip />
                <span className="tw:truncate">
                  {receipt ? receipt.name : row?.hasFile ? 'Keep current file (choose to replace)' : 'Choose file'}
                </span>
              </FileButton>
            ) : (
              <span className="tw:flex tw:h-7 tw:items-center tw:text-[12px] tw:text-muted-foreground">
                {row?.hasFile ? 'The current file will be removed' : 'Not needed'}
              </span>
            )}
          </FormField>
          <FormField label="Narration" className="tw:sm:col-span-2">
            <Input value={form.narration} onChange={set('narration')} maxLength={1000} />
          </FormField>
          {goesBack && (
            <p className="tw:m-0 tw:rounded-md tw:border tw:border-warning/30 tw:bg-warning/10 tw:p-2 tw:text-[12px] tw:text-warning tw:sm:col-span-2">
              This line goes back to the director for approval after saving.
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="default" disabled={saving} onClick={save}>
            {saving ? <LoaderCircle className="tw:animate-spin" /> : <Check />} Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The stage badge of a line; the director's reject reason / approval in its tooltip. */
function StageCell({ row }) {
  const stage = STAGES[row.stage]
  const badge = <Badge variant={stage.variant}>{row.stage === 'rejected' ? 'Rejected' : stage.label}</Badge>
  const approved = row.directorActed && row.stage !== 'rejected'
  const hint = isDeleted(row)
    ? noActionReason(row)
    : row.stage === 'rejected'
      ? `Rejected by ${row.approvedBy || 'the director'}: ${row.directorRemark || 'no reason given'}`
      : approved
        ? `Approved by ${row.approvedBy || 'the director'}${row.directorRemark ? `: ${row.directorRemark}` : ''}`
        : ''
  return (
    <span className="tw:inline-flex tw:items-center tw:gap-1">
      {hint ? (
        <Hint text={hint}>
          <span className="tw:inline-flex">{badge}</span>
        </Hint>
      ) : (
        badge
      )}
      {approved && <Badge variant="success">Director OK</Badge>}
      {row.stage === 'saved' && row.needsDirector && <Badge variant="outline">Needs director</Badge>}
    </span>
  )
}

/** onDone(kind, amount) after an approve / reject / payment (the page may move on to the next job) */
function ExpenseLines({ data, recordType, id, onChanged, onDone }) {
  const [tab, setTab] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [picked, setPicked] = useState([])
  const [paying, setPaying] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const fileLock = recordType === 'console' ? null : fileLockOf(data)
  const canApprove = data.canApproveExpense
  const pendingRows = data.expenses.filter((row) => row.stage === 'withDirector')
  const pendingTotal = pendingRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
  // accounts: lines waiting for them get a tick and a Pay button; ticks of lines no longer payable drop out
  const payableRows = data.canPay ? data.expenses.filter((row) => row.payable) : []
  const pickedRows = payableRows.filter((row) => picked.includes(row.id))
  const pickedTotal = pickedRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
  const togglePick = (rowId) =>
    setPicked((current) => (current.includes(rowId) ? current.filter((item) => item !== rowId) : [...current, rowId]))
  const { shipment } = data
  const paySubtitle = `${NUMBER_LABEL[recordType]} ${shipment.beNo} · ${shipment.beDate} · ${shipment.partyName || ''}`

  const approve = async (rows) => {
    setBusyId(rows.length === 1 ? rows[0].id : 'all')
    try {
      const result = await approveExpenseLines(
        recordType,
        id,
        rows.map((row) => row.id),
      )
      notify.success(result.message, {
        description: rows.length === 1 ? `${rows[0].charge} · ₹${rows[0].amount}` : money(pendingTotal),
      })
      onDone('approve')
    } catch (error) {
      notify.error('Not approved', { description: errorMessage(error) })
      onChanged()
    } finally {
      setBusyId(null)
    }
  }

  const reject = async (reason) => {
    try {
      const result = await rejectExpenseLines(recordType, id, [rejecting.id], reason)
      notify.success(result.message, { description: `${rejecting.charge} · ₹${rejecting.amount}` })
      setRejecting(null)
      onDone('reject')
    } catch (error) {
      notify.error('Not rejected', { description: errorMessage(error) })
    }
  }
  const counts = useMemo(
    () => data.expenses.reduce((all, row) => ({ ...all, [row.stage]: (all[row.stage] || 0) + 1 }), {}),
    [data.expenses],
  )
  // deleted lines last, in light red; they count in no total
  const rows = (tab === 'all' ? data.expenses : data.expenses.filter((row) => row.stage === tab)).toSorted(
    (a, b) => Number(isDeleted(a)) - Number(isDeleted(b)),
  )
  const liveRows = rows.filter((row) => !isDeleted(row))
  const total = liveRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)

  const remove = async (row) => {
    setBusyId(row.id)
    try {
      await deleteExpenseLine(recordType, id, row.id)
      notify.success('Expense line deleted', { description: `${row.charge} · ₹${row.amount}` })
      setDeleting(null)
      onChanged()
    } catch (error) {
      notify.error('Not deleted', { description: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }
  // Edit + Delete of a line (the operation team), disabled with the reason when the line or the file is locked
  const changeButtons = (row) => {
    if (isDeleted(row)) return <NoActionInfo text={noActionReason(row, data)} />
    const lock = fileLock || row.lock
    return (
      <>
        <IconButton
          icon={Pencil}
          label={lock ? `Edit: ${lock}` : 'Edit this line'}
          size="icon-sm"
          className="tw:text-primary"
          disabled={Boolean(lock) || Boolean(busyId)}
          onClick={() => setEditing(row)}
        />
        <IconButton
          icon={busyId === row.id ? LoaderCircle : Trash2}
          iconClassName={busyId === row.id ? 'tw:animate-spin' : ''}
          label={lock ? `Delete: ${lock}` : 'Delete this line'}
          size="icon-sm"
          className="tw:text-red-600 tw:hover:bg-red-500/10"
          disabled={Boolean(lock) || Boolean(busyId)}
          onClick={() => setDeleting(row)}
        />
      </>
    )
  }
  const openFile = async (row, which) => {
    try {
      await openBlobInNewTab(
        () => fetchExpenseReceipt(recordType, id, row.id, which),
        row.fileName || row.charge || 'receipt',
      )
    } catch (error) {
      notify.error('File not opened', { description: await blobErrorMessage(error) })
    }
  }
  const fileCell = (has, which, label, icon) => (row) =>
    has(row) ? (
      <IconButton
        icon={icon}
        label={label}
        size="icon-sm"
        className="tw:text-primary"
        onClick={() => openFile(row, which)}
      />
    ) : (
      '—'
    )

  const visiblePayable = rows.filter((row) => row.payable && data.canPay)
  const allVisiblePicked = visiblePayable.length > 0 && visiblePayable.every((row) => picked.includes(row.id))
  const somePicked = visiblePayable.some((row) => picked.includes(row.id))
  const pickColumn = {
    key: 'pick',
    header: (
      <Checkbox
        aria-label="Tick all lines to pay"
        checked={allVisiblePicked ? true : somePicked ? 'indeterminate' : false}
        onCheckedChange={() =>
          setPicked((current) =>
            allVisiblePicked
              ? current.filter((item) => !visiblePayable.some((row) => row.id === item))
              : [...new Set([...current, ...visiblePayable.map((row) => row.id)])],
          )
        }
        className="tw:border-primary/50"
      />
    ),
    cell: (row) =>
      row.payable ? (
        <Checkbox
          aria-label={`Tick ${row.charge}`}
          checked={picked.includes(row.id)}
          onCheckedChange={() => togglePick(row.id)}
        />
      ) : null,
  }

  // pay (accounts) or approve / reject (director); console lines not sent yet: delete
  const mainAction = (row) =>
    row.payable && data.canPay ? (
      <IconButton
        icon={Banknote}
        label={`Pay ${row.charge}`}
        size="icon-sm"
        variant="outline"
        className="tw:border-green-600/50 tw:text-green-600 tw:hover:bg-green-500/10 tw:hover:text-green-700"
        onClick={() => setPaying([row])}
      />
    ) : row.stage === 'withDirector' && canApprove ? (
      <span className="tw:flex tw:items-center tw:gap-1">
        <IconButton
          icon={busyId === row.id ? LoaderCircle : Check}
          iconClassName={busyId === row.id ? 'tw:animate-spin' : ''}
          label={`Approve ${row.charge}`}
          size="icon-sm"
          variant="outline"
          className="tw:border-green-600/50 tw:text-green-600 tw:hover:bg-green-500/10 tw:hover:text-green-700"
          disabled={Boolean(busyId)}
          onClick={() => approve([row])}
        />
        <IconButton
          icon={X}
          label={`Reject ${row.charge}`}
          size="icon-sm"
          variant="destructive"
          disabled={Boolean(busyId)}
          onClick={() => setRejecting(row)}
        />
      </span>
    ) : recordType === 'console' && row.stage === 'saved' && !data.shipment.isClosed && data.canEdit ? (
      <IconButton
        icon={busyId === row.id ? LoaderCircle : Trash2}
        iconClassName={busyId === row.id ? 'tw:animate-spin' : ''}
        label="Delete this line"
        size="icon-sm"
        className="tw:text-red-600 tw:hover:bg-red-500/10"
        disabled={busyId === row.id}
        onClick={() => setDeleting(row)}
      />
    ) : null

  const columns = [
    // tick box, S.No, then Action and the stage, so what waits and its buttons show without scrolling
    ...(visiblePayable.length ? [pickColumn] : []),
    { key: 'sn', header: 'S.No', align: 'right', cell: (row, index) => index + 1 },
    {
      key: 'actions',
      header: 'Action',
      cell: (row) =>
        recordType !== 'console' && data.canEdit ? (
          <span className="tw:flex tw:items-center tw:gap-0.5">
            {mainAction(row)}
            {changeButtons(row)}
          </span>
        ) : (
          mainAction(row) || <NoActionInfo text={noActionReason(row, data)} />
        ),
    },
    ...(tab === 'all'
      ? [
          {
            key: 'stage',
            header: 'Stage',
            cell: (row) => <StageCell row={row} />,
          },
        ]
      : []),
    { key: 'charge', header: 'Charge Type' },
    ...(recordType === 'console' ? [] : [{ key: 'narration', header: 'Narration' }]),
    { key: 'amount', header: 'Amount', align: 'right' },
    ...(recordType === 'console' ? [] : [{ key: 'type', header: 'Type' }]),
    { key: 'paymode', header: 'Pay Mode' },
    { key: 'date', header: 'Date' },
    { key: 'receipt', header: 'View', cell: fileCell((row) => row.hasFile, 'receipt', 'Open the receipt', FileText) },
    {
      key: 'accountFile',
      header: 'Account File',
      cell: fileCell((row) => row.hasAccountFile, 'account', 'Open the account file', FileCheck),
    },
    { key: 'transactionNo', header: 'Transaction No' },
    { key: 'approvedBy', header: 'Approve By' },
    { key: 'operationPerson', header: 'Saved by' },
  ]

  // only the stages that have lines get a tab (plus the one open now)
  const tabs = [
    ['all', 'All', data.expenses.length],
    ...Object.entries(STAGES).map(([stage, { tab: label }]) => [stage, label, counts[stage] || 0]),
  ].filter(([value, , count]) => value === 'all' || value === tab || count)

  return (
    <div className="tw:flex tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            {tabs.map(([value, label, count]) => (
              <TabsTrigger key={value} value={value}>
                {label}
                <span className="tw:opacity-70">{count}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
          {payableRows.length > 0 && (
            <Button
              variant="default"
              disabled={!pickedRows.length}
              disabledHint="Tick the lines to pay first"
              onClick={() => setPaying(pickedRows)}
            >
              <Banknote /> Pay selected ({pickedRows.length}) · {money(pickedTotal)}
            </Button>
          )}
          {canApprove && pendingRows.length > 1 && (
            <Button variant="default" disabled={Boolean(busyId)} onClick={() => approve(pendingRows)}>
              {busyId === 'all' ? <LoaderCircle className="tw:animate-spin" /> : <CheckCheck />} Approve all{' '}
              {pendingRows.length} waiting · {money(pendingTotal)}
            </Button>
          )}
          <Badge variant="info">
            {liveRows.length} lines · {money(total)}
          </Badge>
        </div>
      </div>
      <div className="tw:overflow-auto">
        <DataTable
          phone={{ title: 'charge', badge: 'stage', main: ['amount', 'paymode', 'date', 'receipt'] }}
          columns={columns}
          rows={rows}
          rowClassName={(row) =>
            isDeleted(row) &&
            'tw:bg-red-50 tw:text-red-900/70 tw:hover:bg-red-100/70 tw:dark:bg-red-950/40 tw:dark:text-red-200/70'
          }
          emptyText={data.expenses.length ? 'No line in this stage' : 'No expense added yet'}
          className="tw:whitespace-nowrap"
        />
      </div>
      {editing && (
        <EditLineDialog
          row={editing}
          data={data}
          recordType={recordType}
          id={id}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete expense line"
        description={deleting ? `${deleting.charge} · ₹${deleting.amount} · ${deleting.narration || ''}` : ''}
        warning={
          recordType === 'console'
            ? 'The line is removed for good.'
            : 'The line leaves the totals and the approval / accounts lists. It stays here in red with its receipt.'
        }
        confirmLabel="Delete"
        confirmIcon={Trash2}
        busy={Boolean(deleting) && busyId === deleting.id}
        onConfirm={() => remove(deleting)}
        onClose={() => setDeleting(null)}
      />
      <ReasonDialog
        open={Boolean(rejecting)}
        title="Reject expense line"
        description={rejecting ? `${rejecting.charge} · ₹${rejecting.amount} · ${rejecting.narration || ''}` : ''}
        label="Reason"
        placeholder="Why is this expense not approved?"
        confirmLabel="Reject"
        confirmIcon={X}
        onConfirm={reject}
        onClose={() => setRejecting(null)}
      />
      <PayDialog
        open={Boolean(paying)}
        lines={paying || []}
        subtitle={paySubtitle}
        recordType={recordType}
        id={id}
        onPaid={(paid) => {
          setPicked([])
          if (paid) onDone('pay', paid.total)
          else onChanged()
        }}
        onClose={() => setPaying(null)}
      />
    </div>
  )
}

/**
 * Previous / next job of the list page the job was opened from (Work Queue tab, or the Import / Export / Console list):
 * Alt+← / Alt+→ too. The next job is loaded ahead, so it opens at once.
 */
function useJobSteps(recordType, id, back) {
  const navigate = useNavigate()
  const [jobs] = useState(() => readJobNav(back || recordType))
  const position = jobs.findIndex((job) => job.recordType === recordType && job.shipmentId === id)
  const previous = position > 0 ? jobs[position - 1] : null
  const next = position >= 0 ? jobs[position + 1] || null : null
  const goTo = useCallback((job) => navigate(expenseFillingUrl(job, back), { replace: true }), [navigate, back])

  useEffect(() => {
    if (next) prefetchApi(`/expense/${next.recordType}/${next.shipmentId}`)
  }, [next])

  useEffect(() => {
    if (position < 0) return
    const onKey = (event) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      // Alt+← is also the browser's Back: on this page it steps through the jobs
      event.preventDefault()
      const target = event.key === 'ArrowLeft' ? previous : next
      if (target) goTo(target)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [position, previous, next, goTo])

  return { jobs, position, previous, next, goTo }
}

function JobSteps({ steps }) {
  const { jobs, position, previous, next, goTo } = steps
  if (position < 0 || jobs.length < 2) return null
  return (
    <span className="tw:inline-flex tw:items-center tw:gap-0.5">
      <IconButton
        icon={ChevronLeft}
        label={previous ? `Previous job: ${jobLabel(previous)} (Alt+←)` : 'First job on this page'}
        variant="outline"
        disabled={!previous}
        onClick={() => goTo(previous)}
      />
      <span className="tw:px-1 tw:text-[12px] tw:whitespace-nowrap tw:text-muted-foreground tw:tabular-nums">
        {position + 1} of {jobs.length}
      </span>
      <IconButton
        icon={ChevronRight}
        label={next ? `Next job: ${jobLabel(next)} (Alt+→)` : 'Last job on this page'}
        variant="outline"
        disabled={!next}
        onClick={() => goTo(next)}
      />
    </span>
  )
}

function ExpenseFillingPage({ recordType, id, back }) {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState('')
  const [adding, setAdding] = useState(false)
  const steps = useJobSteps(recordType, id, back)
  const advanceTimer = useRef(null)

  const load = useCallback(async () => {
    try {
      const fresh = await fetchExpenseFile(recordType, id)
      setData(fresh)
      return fresh
    } catch (error) {
      notify.error('Expense file not loaded', { description: errorMessage(error) })
      return null
    }
  }, [recordType, id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => () => clearTimeout(advanceTimer.current), [])

  // the Work Queue tab's work on this job is finished: open the next job of its page, or go back to the tab
  const done = async (kind, amount) => {
    const fresh = await load()
    if (!fresh || !back || DONE_TAB[kind] !== back || steps.position < 0 || TAB_WORK_LEFT[back](fresh)) return
    const { next } = steps
    if (!next) {
      notify.success('All jobs on this page done')
      return navigate(`/approvals/${back}`)
    }
    const thisJob = expenseFillingUrl({ recordType, shipmentId: id }, back)
    notify.success(`${kind === 'pay' ? `Paid ${money(amount)}.` : 'Job done.'} Opening next job (${jobLabel(next)})`, {
      action: {
        label: 'Stay',
        onClick: () => {
          clearTimeout(advanceTimer.current)
          navigate(thisJob, { replace: true })
        },
      },
    })
    advanceTimer.current = setTimeout(() => steps.goTo(next), ADVANCE_DELAY_MS)
  }

  const run = async (name, task, success) => {
    setBusy(name)
    try {
      await task()
      notify.success(success.title, { description: success.description })
      await load()
    } catch (error) {
      notify.error(`${success.title.split(' ')[0]} failed`, { description: errorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  const shipment = data?.shipment
  const savedCount = data?.expenses.filter((row) => row.stage === 'saved').length || 0
  const numberLabel = NUMBER_LABEL[recordType]
  const isConsole = recordType === 'console'

  return (
    <div className="tw:flex tw:w-full tw:flex-col tw:gap-2">
      <SectionStrip
        icon={Wallet}
        title="Expense Filling"
        info={
          !shipment
            ? 'Loading...'
            : isConsole
              ? `Console ${shipment.beNo} · ${shipment.beDate} · ${shipment.partyName || '—'}`
              : `${numberLabel} ${shipment.beNo} · ${shipment.beDate} · Job ${shipment.jobId || '—'}`
        }
      >
        <Button variant="outline" asChild>
          <Link to={back ? `/approvals/${back}` : LIST_PATH[recordType]}>
            <ArrowLeft /> {back ? 'Back to work queue' : 'Back to list'}
          </Link>
        </Button>
        <JobSteps steps={steps} />
        {shipment && data.canEdit && (
          <Button
            variant="outline"
            disabled={busy === 'close'}
            onClick={() =>
              run('close', () => setExpenseClosed(recordType, id, !shipment.isClosed), {
                title: shipment.isClosed
                  ? `${isConsole ? 'Console' : 'Expenses'} opened again`
                  : isConsole
                    ? 'Console released'
                    : 'Expenses closed',
                description: `${numberLabel} ${shipment.beNo}`,
              })
            }
          >
            {busy === 'close' ? (
              <LoaderCircle className="tw:animate-spin" />
            ) : shipment.isClosed ? (
              <LockOpen />
            ) : (
              <Lock />
            )}
            {shipment.isClosed ? 'Open again' : isConsole ? 'Release' : 'Expense close'}
          </Button>
        )}
        {shipment && data.canEdit && !shipment.isClosed && (
          <>
            {!isConsole && (
              <Hint text={savedCount ? `Send ${savedCount} saved line(s) to accounts` : 'Add an expense line first'}>
                <span className="tw:inline-flex">
                  <Button
                    variant="outline"
                    disabled={!savedCount || busy === 'send'}
                    onClick={() =>
                      run('send', () => sendForApproval(recordType, id, shipment.docketNo), {
                        title: 'Sent for approval',
                        description: `${savedCount} line(s) moved to accounts`,
                      })
                    }
                  >
                    {busy === 'send' ? <LoaderCircle className="tw:animate-spin" /> : <Send />} Send for approval
                  </Button>
                </span>
              </Hint>
            )}
            <Button variant="default" onClick={() => setAdding(true)}>
              <Plus /> Add expense
            </Button>
          </>
        )}
      </SectionStrip>

      {!data ? (
        <div className="tw:flex tw:flex-col tw:gap-2">
          <Skeleton className="tw:h-20" />
          <Skeleton className="tw:h-64" />
        </div>
      ) : (
        <>
          <ShipmentFacts shipment={shipment} recordType={recordType} numberLabel={numberLabel} />
          {(data.bill || data.canBill) && (
            <BillCard data={data} recordType={recordType} id={id} onChanged={load} onDone={done} />
          )}
          <ExpenseLines data={data} recordType={recordType} id={id} onChanged={load} onDone={done} />
          <Dialog open={adding} onOpenChange={setAdding}>
            <DialogContent className="tw:sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>Add expense</DialogTitle>
                <DialogDescription>
                  {numberLabel} {shipment.beNo} · {shipment.beDate} · {shipment.partyName}
                </DialogDescription>
              </DialogHeader>
              {adding && (
                <ExpenseForm
                  data={data}
                  recordType={recordType}
                  id={id}
                  onClose={() => setAdding(false)}
                  onSaved={load}
                />
              )}
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  )
}

/** /expense-filling?type=import&id=123[&back=expenses|bills|accounts|billing] (the list's "Filling" link, the Work Queue's "Open") */
export default function ExpenseFilling() {
  const [params] = useSearchParams()
  const recordType = ['export', 'console'].includes(params.get('type')) ? params.get('type') : 'import'
  const id = Number(params.get('id'))
  const back = QUEUE_TABS.includes(params.get('back')) ? params.get('back') : null
  // approvers and accounts open it from the Work Queue without the Import / Export page; the server checks every action again
  return (
    <RequirePage
      page={
        recordType === 'console'
          ? [PAGES.importConsole, PAGES.approvalBill]
          : [TYPE_PAGE[recordType], PAGES.approvalExpense, PAGES.approvalBill, PAGES.accountPay, PAGES.billing]
      }
    >
      {id > 0 ? (
        <ExpenseFillingPage key={`${recordType}-${id}`} recordType={recordType} id={id} back={back} />
      ) : (
        <p className="tw:text-[13px] tw:text-muted-foreground">Open this page from the “Filling” link of a shipment.</p>
      )}
    </RequirePage>
  )
}
