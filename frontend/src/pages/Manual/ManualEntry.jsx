import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  CircleCheck,
  CircleMinus,
  CircleX,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  LoaderCircle,
  Paperclip,
  Save,
  Upload,
} from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import {
  Badge,
  Button,
  DateInput,
  DataTable,
  FileButton,
  Input,
  FormField,
  SearchSelect,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { BOE_TYPE_OPTIONS } from '@/pages/Operation/operationConfig'
import {
  addManualShipment,
  fetchClientAddresses,
  fetchExcelTemplate,
  uploadShipmentsExcel,
} from '@/pages/Operation/operationApi'
import { RequirePage } from '@/routes/guards'
import { PAGES } from '@/routes/pages'
import { useOptions } from '@/hooks/useOptions'
import { errorMessage } from '@/utils/axiosInstance'
import { saveBlob } from '@/utils/fileDownload'

// Manual BOE / SB entry (old /Leo_Beo/manualBEO_or_LEO): one shipment by hand with its PDF, or many from Excel.

const TYPES = {
  import: { page: PAGES.importOperation, list: '/import-operation', doc: 'BOE', no: 'BE', party: 'Importer' },
  export: { page: PAGES.exportOperation, list: '/export-operation', doc: 'SB', no: 'SB', party: 'Exporter' },
}

const EMPTY = {
  portCode: '',
  beNo: '',
  beDate: '',
  beType: '',
  clientId: '',
  addressId: '',
  leoDate: '',
  invoiceNo: '',
  packages: '',
  weight: '',
  fobValue: '',
  mawbNo: '',
  hawbNo: '',
  origin: '',
  destination: '',
  jobId: '',
  iec: '',
  br: '',
  gstin: '',
  cbCode: '',
  assessableValue: '',
  dutyValue: '',
  portOfLoading: '',
  igmNo: '',
  igmDate: '',
  scheme: '',
  reward: '',
  description: '',
}

const Group = ({ title, children }) => (
  <>
    <p className="tw:col-span-full tw:border-t tw:border-border tw:pt-2 tw:text-[12px] tw:font-semibold tw:text-strip-title tw:first:border-t-0 tw:first:pt-0">
      {title}
    </p>
    {children}
  </>
)

function ManualForm({ type, recordType }) {
  const [form, setForm] = useState(EMPTY)
  const [file, setFile] = useState(null)
  const clients = useOptions('clients')
  const [addresses, setAddresses] = useState([])
  const [saving, setSaving] = useState(false)

  // a party's addresses; the first one is picked
  useEffect(() => {
    if (!form.clientId) return setAddresses([])
    let current = true
    const load = async () => {
      try {
        const list = await fetchClientAddresses(form.clientId)
        if (!current) return
        setAddresses(list.map((address) => ({ value: String(address.id), label: address.text })))
        setForm((values) => ({ ...values, addressId: list[0] ? String(list[0].id) : '' }))
        if (!list.length)
          notify.warning('No address saved for this party', { description: 'Add one in the client master first' })
      } catch (error) {
        notify.error('Addresses not loaded', { description: errorMessage(error) })
      }
    }
    load()
    return () => {
      current = false
    }
  }, [form.clientId])

  const set = (name) => (value) =>
    setForm((values) => ({ ...values, [name]: value?.target ? value.target.value : value }))
  const text = (name, props = {}) => <Input value={form[name]} onChange={set(name)} maxLength={100} {...props} />

  const save = async (event) => {
    event.preventDefault()
    const missing = [
      [form.portCode.trim().length !== 6, 'Port code must be 6 characters'],
      [!/^\d{1,7}$/.test(form.beNo.trim()), `${type.no} no: up to 7 digits`],
      [!form.beDate, `Pick the ${type.no} date`],
      [!form.clientId, 'Pick the party'],
      [!form.addressId, 'Pick the party address'],
      [!form.mawbNo.trim(), 'MAWB no is required'],
      [!form.jobId.trim(), 'Job no is required'],
      [!file, `Attach the ${type.doc} document`],
    ].find(([bad]) => bad)
    if (missing) return notify.warning('Check the form', { description: missing[1] })

    setSaving(true)
    try {
      const { clientId, addressId, ...fields } = form
      await addManualShipment(
        recordType,
        {
          ...fields,
          partyName: clients.find((client) => client.value === clientId)?.label,
          partyAddress: addresses.find((address) => address.value === addressId)?.label,
        },
        file,
      )
      notify.success(`${type.doc} added`, { description: `${type.no} ${form.beNo} is now on the ${type.doc} list` })
      setForm(EMPTY)
      setFile(null)
    } catch (error) {
      notify.error('Not added', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={save}
      className="tw:flex tw:flex-col tw:gap-2.5 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:p-2.5"
    >
      <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-4 tw:xl:grid-cols-6">
        <Group title="Shipment">
          <FormField label="Port Code *">{text('portCode', { maxLength: 6, placeholder: 'INDEL4' })}</FormField>
          <FormField label={`${type.no} No. *`}>{text('beNo', { maxLength: 7, inputMode: 'numeric' })}</FormField>
          <FormField label={`${type.no} Date *`}>
            <DateInput value={form.beDate} onValueChange={set('beDate')} />
          </FormField>
          <FormField label={`${type.no} Type`}>
            {recordType === 'import' ? (
              <SearchSelect
                options={BOE_TYPE_OPTIONS}
                value={form.beType}
                onValueChange={set('beType')}
                placeholder="H / W / X"
              />
            ) : (
              text('beType', { maxLength: 10 })
            )}
          </FormField>
          <FormField label="Job No. *">{text('jobId')}</FormField>
          <FormField label={recordType === 'import' ? 'BOE Date' : 'LEO Date'}>
            <DateInput value={form.leoDate} onValueChange={set('leoDate')} />
          </FormField>
        </Group>
        <Group title={`${type.party}`}>
          <FormField label="Party *" className="tw:col-span-2">
            <SearchSelect
              options={clients}
              value={form.clientId}
              onValueChange={set('clientId')}
              placeholder="Pick the party"
            />
          </FormField>
          <FormField label="Party Address *" className="tw:col-span-2 tw:xl:col-span-4">
            <SearchSelect
              options={addresses}
              value={form.addressId}
              onValueChange={set('addressId')}
              placeholder={form.clientId ? 'Pick the address' : 'Pick the party first'}
              disabled={!addresses.length}
            />
          </FormField>
          <FormField label="IEC No.">{text('iec')}</FormField>
          <FormField label="Br No.">{text('br')}</FormField>
          <FormField label="GSTIN No.">{text('gstin')}</FormField>
          <FormField label="CB Code">{text('cbCode')}</FormField>
        </Group>
        <Group title="Cargo">
          <FormField label="MAWB No. *">{text('mawbNo')}</FormField>
          <FormField label="HAWB No.">{text('hawbNo')}</FormField>
          <FormField label="Package">{text('packages')}</FormField>
          <FormField label="Weight (Kgs)">{text('weight')}</FormField>
          <FormField label="Origin">{text('origin')}</FormField>
          <FormField label="Destination">{text('destination')}</FormField>
          <FormField label="Port Of Loading">{text('portOfLoading')}</FormField>
          <FormField label="IGM No.">{text('igmNo')}</FormField>
          <FormField label="IGM Date">
            <DateInput value={form.igmDate} onValueChange={set('igmDate')} />
          </FormField>
          <FormField label="Description" className="tw:col-span-2 tw:xl:col-span-3">
            {text('description')}
          </FormField>
        </Group>
        <Group title="Values">
          <FormField label="Invoice No.">{text('invoiceNo')}</FormField>
          <FormField label="FOB Value">{text('fobValue')}</FormField>
          <FormField label="Total Ass. Val.">{text('assessableValue')}</FormField>
          <FormField label="Total Duty Val.">{text('dutyValue')}</FormField>
          <FormField label="Scheme Desc.">{text('scheme')}</FormField>
          <FormField label="Reward Benefit">{text('reward')}</FormField>
        </Group>
      </div>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2 tw:border-t tw:border-border tw:pt-2">
        <FileButton variant="outline" accept="application/pdf,image/*" onFiles={(files) => setFile(files[0] || null)}>
          <Paperclip /> {file ? file.name : `${type.doc} document *`}
        </FileButton>
        <Button type="submit" variant="default" disabled={saving}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <Save />} Add {type.doc}
        </Button>
      </div>
    </form>
  )
}

const RESULT = {
  added: { icon: CircleCheck, tone: 'tw:text-emerald-600', label: 'Added' },
  skipped: { icon: CircleMinus, tone: 'tw:text-amber-600', label: 'Skipped' },
  error: { icon: CircleX, tone: 'tw:text-red-600', label: 'Error' },
}

function ExcelUpload({ type, recordType }) {
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const template = async () => {
    try {
      saveBlob(await fetchExcelTemplate(), 'shipments-template.xlsx')
      notify.success('Template downloaded', { description: 'Fill one shipment per row, dates as dd-mm-yyyy' })
    } catch (error) {
      notify.error('Template not downloaded', { description: errorMessage(error) })
    }
  }

  const upload = async () => {
    if (!file) return notify.warning('Choose the Excel file first')
    setBusy(true)
    try {
      const data = await uploadShipmentsExcel(recordType, file)
      setResult(data)
      const description = `${data.added} added · ${data.skipped} skipped · ${data.failed} with errors`
      if (data.added && !data.failed) notify.success('Excel uploaded', { description })
      else if (data.added) notify.warning('Excel uploaded with problems', { description })
      else notify.error('Nothing added', { description })
    } catch (error) {
      notify.error('Excel not uploaded', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  const columns = [
    { key: 'row', header: 'Row', align: 'right' },
    { key: 'beNo', header: `${type.no} No` },
    { key: 'beDate', header: 'Date' },
    {
      key: 'status',
      header: 'Result',
      cell: (row) => {
        const { icon: Icon, tone, label } = RESULT[row.status]
        return (
          <span className={cn('tw:inline-flex tw:items-center tw:gap-1 tw:font-medium', tone)}>
            <Icon className="tw:size-3.5" /> {label}
          </span>
        )
      },
    },
    { key: 'reason', header: 'Why' },
  ]

  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:p-2.5">
        <Button variant="outline" onClick={template}>
          <FileDown /> Template
        </Button>
        <FileButton variant="outline" accept=".xlsx" onFiles={(files) => setFile(files[0] || null)}>
          <FileSpreadsheet /> {file ? file.name : 'Choose Excel (.xlsx)'}
        </FileButton>
        <Button variant="default" onClick={upload} disabled={!file || busy}>
          {busy ? <LoaderCircle className="tw:animate-spin" /> : <Upload />} Upload
        </Button>
        <p className="tw:text-[11px] tw:text-muted-foreground">
          Row 1 = headings (as in the template). A {type.no} no + date that is already on the list is skipped.
        </p>
      </div>
      {result && (
        <div className="tw:flex tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
          <div className="tw:flex tw:items-center tw:gap-1.5 tw:border-b tw:border-border tw:px-2.5 tw:py-1.5">
            <Badge variant="success">{result.added} added</Badge>
            <Badge variant="warning">{result.skipped} skipped</Badge>
            <Badge variant={result.failed ? 'destructive' : 'secondary'}>{result.failed} errors</Badge>
          </div>
          <div className="tw:max-h-[50vh] tw:overflow-auto">
            <DataTable columns={columns} rows={result.results} rowKey="row" emptyText="No rows in the file" />
          </div>
        </div>
      )}
    </div>
  )
}

/** /manual-entry?type=import|export (the list's "Manual form" button) */
export default function ManualEntry() {
  const [params] = useSearchParams()
  const recordType = params.get('type') === 'export' ? 'export' : 'import'
  const type = TYPES[recordType]
  const [tab, setTab] = useState('form')

  return (
    <RequirePage page={type.page}>
      <Tabs value={tab} onValueChange={setTab} className="tw:flex tw:w-full tw:flex-col tw:gap-2">
        <SectionStrip
          icon={FilePlus2}
          title={`Manual ${type.doc} Form`}
          info={`Add a ${type.doc} that did not come by e-mail · ${recordType === 'import' ? 'Import' : 'Export'}`}
        >
          <TabsList>
            <TabsTrigger value="form">
              <FilePlus2 /> One {type.doc}
            </TabsTrigger>
            <TabsTrigger value="excel">
              <FileSpreadsheet /> From Excel
            </TabsTrigger>
          </TabsList>
          <Button variant="outline" asChild>
            <Link to={type.list}>
              <ArrowLeft /> Back to list
            </Link>
          </Button>
        </SectionStrip>
        <TabsContent value="form">
          <ManualForm key={recordType} type={type} recordType={recordType} />
        </TabsContent>
        <TabsContent value="excel">
          <ExcelUpload key={recordType} type={type} recordType={recordType} />
        </TabsContent>
      </Tabs>
    </RequirePage>
  )
}
