import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronDown,
  FileCheck,
  FileText,
  LoaderCircle,
  Lock,
  LockOpen,
  Paperclip,
  Plus,
  Send,
  Trash2,
  Wallet,
} from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import {
  Badge,
  Button,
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
import { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab } from '@/utils/fileDownload'
import {
  addExpenseLine,
  deleteExpenseLine,
  fetchExpenseFile,
  fetchExpenseReceipt,
  sendForApproval,
  setExpenseClosed,
} from './expenseApi'

// Expense Filling of one shipment (old /ExpenseFile/ExpenseForm), opened from the "Filling" link of the list.

const TYPE_PAGE = { import: PAGES.importOperation, export: PAGES.exportOperation }
const LIST_PATH = { import: '/import-operation', export: '/export-operation' }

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
  inAccount: { label: 'Sent to account', tab: 'Sent to account', variant: 'secondary' },
  billPending: { label: 'Bill pending', tab: 'Bill pending', variant: 'warning' },
  billed: { label: 'Billed', tab: 'Billed', variant: 'success' },
  rejected: { label: 'Rejected', tab: 'Rejected', variant: 'destructive' },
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
  const facts = [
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
  const summary = [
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
        {shipment.isClosed && <Badge variant="success">Expenses closed</Badge>}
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
            <BoeLinksCell row={row} recordType={recordType} />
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
        <section className="tw:flex tw:flex-col tw:gap-2">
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

        <section className="tw:flex tw:flex-col tw:gap-2 tw:border-t tw:border-border tw:pt-3">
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
            <FormField label="Date">
              <DateInput value={line.date} onValueChange={setL('date')} />
            </FormField>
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
          </div>
          {(charge?.directToBill || charge?.needsDirector) && (
            <p className="tw:text-[11px] tw:text-muted-foreground">
              {charge?.directToBill && 'This charge goes straight to billing. '}
              {charge?.needsDirector && 'This charge waits for the director’s approval.'}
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

function ExpenseLines({ data, recordType, id, onChanged }) {
  const [tab, setTab] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const counts = useMemo(
    () => data.expenses.reduce((all, row) => ({ ...all, [row.stage]: (all[row.stage] || 0) + 1 }), {}),
    [data.expenses],
  )
  const rows = tab === 'all' ? data.expenses : data.expenses.filter((row) => row.stage === tab)
  const total = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)

  const remove = async (row) => {
    setBusyId(row.id)
    try {
      await deleteExpenseLine(recordType, id, row.id)
      notify.success('Expense line deleted', { description: `${row.charge} · ₹${row.amount}` })
      onChanged()
    } catch (error) {
      notify.error('Not deleted', { description: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }
  const openFile = async (row, which) => {
    try {
      await openBlobInNewTab(() => fetchExpenseReceipt(recordType, id, row.id, which))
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

  const columns = [
    { key: 'sn', header: 'SN.', align: 'right', cell: (row, index) => index + 1 },
    { key: 'charge', header: 'Charge Type' },
    { key: 'narration', header: 'Narration' },
    { key: 'amount', header: 'Amount', align: 'right' },
    { key: 'type', header: 'Type' },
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
    ...(tab === 'all'
      ? [
          {
            key: 'stage',
            header: 'Stage',
            cell: (row) => (
              <span className="tw:inline-flex tw:items-center tw:gap-1">
                <Badge variant={STAGES[row.stage].variant}>{STAGES[row.stage].label}</Badge>
                {row.needsDirector && row.stage !== 'billed' && <Badge variant="outline">Director</Badge>}
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'actions',
      header: '',
      cell: (row) =>
        row.stage === 'saved' && !data.shipment.isClosed ? (
          <IconButton
            icon={busyId === row.id ? LoaderCircle : Trash2}
            iconClassName={busyId === row.id ? 'tw:animate-spin' : ''}
            label="Delete this line"
            size="icon-sm"
            className="tw:text-red-600 tw:hover:bg-red-500/10"
            disabled={busyId === row.id}
            onClick={() => remove(row)}
          />
        ) : null,
    },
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
        <Badge variant="info">
          {rows.length} lines · {money(total)}
        </Badge>
      </div>
      <div className="tw:overflow-auto">
        <DataTable
          columns={columns}
          rows={rows}
          emptyText={data.expenses.length ? 'No line in this stage' : 'No expense added yet'}
          className="tw:whitespace-nowrap"
        />
      </div>
    </div>
  )
}

function ExpenseFillingPage({ recordType, id }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await fetchExpenseFile(recordType, id))
    } catch (error) {
      notify.error('Expense file not loaded', { description: errorMessage(error) })
    }
  }, [recordType, id])

  useEffect(() => {
    load()
  }, [load])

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
  const numberLabel = recordType === 'import' ? 'BE' : 'SB'

  return (
    <div className="tw:flex tw:w-full tw:flex-col tw:gap-2">
      <SectionStrip
        icon={Wallet}
        title="Expense Filling"
        info={
          shipment
            ? `${numberLabel} ${shipment.beNo} · ${shipment.beDate} · Job ${shipment.jobId || '—'}`
            : 'Loading...'
        }
      >
        <Button variant="outline" asChild>
          <Link to={LIST_PATH[recordType]}>
            <ArrowLeft /> Back to list
          </Link>
        </Button>
        {shipment && (
          <Button
            variant="outline"
            disabled={busy === 'close'}
            onClick={() =>
              run('close', () => setExpenseClosed(recordType, id, !shipment.isClosed), {
                title: shipment.isClosed ? 'Expenses opened again' : 'Expenses closed',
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
            {shipment.isClosed ? 'Open again' : 'Expense close'}
          </Button>
        )}
        {shipment && !shipment.isClosed && (
          <>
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
          <ExpenseLines data={data} recordType={recordType} id={id} onChanged={load} />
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

/** /expense-filling?type=import&id=123 (the list's "Filling" link) */
export default function ExpenseFilling() {
  const [params] = useSearchParams()
  const recordType = params.get('type') === 'export' ? 'export' : 'import'
  const id = Number(params.get('id'))
  return (
    <RequirePage page={TYPE_PAGE[recordType]}>
      {id > 0 ? (
        <ExpenseFillingPage key={`${recordType}-${id}`} recordType={recordType} id={id} />
      ) : (
        <p className="tw:text-[13px] tw:text-muted-foreground">Open this page from the “Filling” link of a shipment.</p>
      )}
    </RequirePage>
  )
}
