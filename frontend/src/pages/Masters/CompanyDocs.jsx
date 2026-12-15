import { useMemo, useState } from 'react'
import {
  Check,
  FileBadge,
  FileSpreadsheet,
  FileText,
  ListFilter,
  LoaderCircle,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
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
  SelectBox,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import axiosInstance, { clearApiCache, errorMessage } from '@/utils/axiosInstance'
import { toDate, today } from '@/utils/dates'
import { blobErrorMessage, exportCsv, openBlobInNewTab } from '@/utils/fileDownload'
import { usePagedRows, useMasterList } from './shared'

// Company Documents (old Documents > Upload): licences and certificates, their file and expiry.

const URL = '/masters/company-docs'
const EXPIRING_DAYS = 30
const MAX_FILE_MB = 10
const GRID = 'tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2'

// the table has no type column: the kind is read from the name
const TYPE_WORDS = [
  ['CHA licence', /\bCHA\b|CUSTOMS BROKER/i],
  ['AEO', /\bAEO\b/i],
  ['IATA', /\bIATA\b/i],
  ['FIATA', /\bFIATA\b/i],
  ['WCA', /\bWCA\b/i],
  ['ISO', /\bISO\b/i],
  ['GST', /\bGST/i],
  ['PAN', /\bPAN\b/i],
  ['MSME / Udyam', /MSME|UDYAM/i],
  ['DCBA', /\bDCBA\b/i],
]
const typeOf = (name) => TYPE_WORDS.find(([, pattern]) => pattern.test(name))?.[0] || 'Other'

const STATUS = {
  valid: { label: 'Valid', variant: 'success' },
  expiring: { label: 'Expiring', variant: 'warning' },
  expired: { label: 'Expired', variant: 'danger' },
  none: { label: 'No expiry', variant: 'neutral' },
}
const STATUS_FILTERS = [
  ['all', 'All'],
  ['valid', 'Valid'],
  ['expiring', 'Expiring'],
  ['expired', 'Expired'],
]

const DAY_MS = 24 * 60 * 60 * 1000
const daysLeftOf = (expiryDate) => (expiryDate ? Math.round((toDate(expiryDate) - toDate(today())) / DAY_MS) : null)
const statusOf = (daysLeft) =>
  daysLeft == null ? 'none' : daysLeft < 0 ? 'expired' : daysLeft <= EXPIRING_DAYS ? 'expiring' : 'valid'
const dmy = (ymd) => (ymd ? `${ymd.slice(8, 10)}-${ymd.slice(5, 7)}-${ymd.slice(0, 4)}` : '')

const withStatus = (row) => {
  const daysLeft = daysLeftOf(row.expiryDate)
  return { ...row, type: typeOf(row.name), daysLeft, status: statusOf(daysLeft) }
}

const EMPTY = {
  name: '',
  number: '',
  refNo: '',
  issueTo: '',
  issueFrom: '',
  issueDate: '',
  expiryDate: '',
  organization: '',
}

function DocumentForm({ document, onClose, onSaved }) {
  const [form, setForm] = useState(() =>
    document ? Object.fromEntries(Object.keys(EMPTY).map((key) => [key, document[key] ?? ''])) : EMPTY,
  )
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const pickFile = ([chosen]) => {
    if (!chosen) return
    if (chosen.size > MAX_FILE_MB * 1024 * 1024) return notify.warning(`The file is over ${MAX_FILE_MB} MB`)
    setFile(chosen)
  }

  const save = async (event) => {
    event.preventDefault()
    if (!form.name.trim()) return notify.warning('Type the document name')
    if (!document && !file) return notify.warning('Choose the file')
    if (form.issueDate && form.expiryDate && form.expiryDate < form.issueDate)
      return notify.warning('Expiry date cannot be before the issue date')
    const body = new FormData()
    body.append('document', JSON.stringify(form))
    if (file) body.append('file', file)
    setSaving(true)
    try {
      if (document) await axiosInstance.put(`${URL}/${document.id}`, body)
      else await axiosInstance.post(URL, body)
      notify.success(document ? 'Document saved' : 'Document added', { description: form.name })
      onSaved()
    } catch (error) {
      notify.error('Not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{document ? 'Edit document' : 'Add document'}</DialogTitle>
          <DialogDescription>
            {document ? document.name : 'Licence or certificate with its file; * is required'}
          </DialogDescription>
        </DialogHeader>
        <form className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col" onSubmit={save}>
          <DialogBody>
            <div className={GRID}>
              <FormField label="Document name *" className="tw:sm:col-span-2">
                <Input value={form.name} onChange={set('name')} maxLength={100} required autoFocus />
              </FormField>
              <FormField label="Document no">
                <Input value={form.number} onChange={set('number')} maxLength={100} />
              </FormField>
              <FormField label="Reference no">
                <Input value={form.refNo} onChange={set('refNo')} maxLength={100} />
              </FormField>
              <FormField label="Issued to">
                <Input value={form.issueTo} onChange={set('issueTo')} maxLength={100} />
              </FormField>
              <FormField label="Issued by">
                <Input value={form.issueFrom} onChange={set('issueFrom')} maxLength={100} />
              </FormField>
              <FormField label="Issue date">
                <DateInput
                  value={form.issueDate}
                  onValueChange={(value) => setForm((f) => ({ ...f, issueDate: value || '' }))}
                />
              </FormField>
              <FormField label="Expiry date">
                <DateInput
                  value={form.expiryDate}
                  onValueChange={(value) => setForm((f) => ({ ...f, expiryDate: value || '' }))}
                />
              </FormField>
              <FormField label="Organization" className="tw:sm:col-span-2">
                <Input value={form.organization} onChange={set('organization')} maxLength={100} />
              </FormField>
              <FormField label={document ? 'Replace file' : 'File *'} className="tw:sm:col-span-2">
                <div className="tw:flex tw:min-w-0 tw:items-center tw:gap-2">
                  <FileButton variant="outline" onFiles={pickFile}>
                    <Paperclip /> Choose file
                  </FileButton>
                  <span className="tw:truncate tw:text-[12px] tw:text-muted-foreground">
                    {file ? file.name : document ? 'Keeps the current file' : `Up to ${MAX_FILE_MB} MB`}
                  </span>
                </div>
              </FormField>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="default" disabled={saving}>
              {saving ? <LoaderCircle className="tw:animate-spin" /> : <Save />}
              {document ? 'Update' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const daysLeftText = (row) =>
  row.daysLeft == null ? '' : row.daysLeft < 0 ? `${-row.daysLeft} days ago` : `${row.daysLeft}`
const updatedText = (row) =>
  row.updatedBy ? `${row.updatedBy} · ${row.updated}` : row.createdBy ? `${row.createdBy} · ${row.created}` : ''

export default function CompanyDocs() {
  const canEdit = useAuthStore((state) => state.pages.includes(PAGES.masterCompanyDocs))
  const [rows, reload] = useMasterList(URL, 'Company documents')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [popup, setPopup] = useState(null)
  const [armedId, setArmedId] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const documents = useMemo(() => (rows ? rows.map(withStatus) : null), [rows])
  const typeOptions = useMemo(
    () => [...new Set((documents || []).map((row) => row.type))].sort().map((value) => ({ value, label: value })),
    [documents],
  )
  const expiringCount = documents?.filter((row) => row.status === 'expiring').length ?? 0
  const expiredCount = documents?.filter((row) => row.status === 'expired').length ?? 0

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (documents || []).filter(
      (row) =>
        (!type || row.type === type) &&
        (status === 'all' || row.status === status) &&
        (!needle ||
          ['name', 'number', 'refNo', 'issueTo', 'issueFrom', 'organization', 'type'].some((key) =>
            String(row[key] ?? '')
              .toLowerCase()
              .includes(needle),
          )),
    )
  }, [documents, type, status, query])
  const { pageRows, offset, pager, resetPage } = usePagedRows(shown)

  const openFile = async (row) => {
    try {
      await openBlobInNewTab(async () => {
        const { data } = await axiosInstance.get(`${URL}/${row.id}/file`, { responseType: 'blob' })
        return data
      }, row.name || 'document')
    } catch (error) {
      notify.error('File not opened', { description: await blobErrorMessage(error) })
    }
  }

  const remove = async (row) => {
    if (armedId !== row.id) return setArmedId(row.id)
    setBusyId(row.id)
    try {
      await axiosInstance.delete(`${URL}/${row.id}`)
      notify.success('Document deleted', { description: row.name })
      reload()
    } catch (error) {
      notify.error('Not deleted', { description: errorMessage(error) })
    } finally {
      setBusyId(null)
      setArmedId(null)
    }
  }

  const columns = [
    { key: 'sn', header: 'S.No', cell: (row, index) => offset + index + 1, export: false },
    {
      key: 'actions',
      header: 'Action',
      export: false,
      cell: (row) => {
        const armed = armedId === row.id
        return (
          <div className="tw:flex tw:items-center tw:gap-0.5">
            <IconButton
              icon={FileText}
              label={row.hasFile ? 'Open the file' : 'No file saved'}
              size="icon-sm"
              className="tw:text-primary"
              disabled={!row.hasFile}
              onClick={() => openFile(row)}
            />
            {canEdit && (
              <>
                <IconButton
                  icon={Pencil}
                  label="Edit"
                  size="icon-sm"
                  className="tw:text-primary"
                  onClick={() => setPopup({ document: row })}
                />
                <IconButton
                  icon={busyId === row.id ? LoaderCircle : armed ? Check : Trash2}
                  iconClassName={busyId === row.id ? 'tw:animate-spin' : ''}
                  label={armed ? 'Click again to delete' : 'Delete'}
                  size="icon-sm"
                  variant={armed ? 'danger' : 'ghost'}
                  className={armed ? '' : 'tw:text-red-600 tw:hover:bg-red-500/10'}
                  disabled={busyId === row.id}
                  onClick={() => remove(row)}
                />
              </>
            )}
          </div>
        )
      },
    },
    { key: 'name', header: 'Document', maxWidth: 280 },
    { key: 'type', header: 'Type' },
    { key: 'number', header: 'Document no' },
    { key: 'refNo', header: 'Reference no' },
    { key: 'issueTo', header: 'Issued to' },
    { key: 'issueFrom', header: 'Issued by' },
    {
      key: 'issueDate',
      header: 'Issue date',
      cell: (row) => dmy(row.issueDate),
      exportValue: (row) => dmy(row.issueDate),
    },
    {
      key: 'expiryDate',
      header: 'Expiry date',
      cell: (row) => dmy(row.expiryDate),
      exportValue: (row) => dmy(row.expiryDate),
    },
    {
      key: 'daysLeft',
      header: 'Days left',
      align: 'right',
      cell: (row) => (
        <span
          className={
            row.status === 'expired'
              ? 'tw:text-destructive'
              : row.status === 'expiring'
                ? 'tw:font-semibold tw:text-warning'
                : undefined
          }
        >
          {daysLeftText(row)}
        </span>
      ),
      exportValue: daysLeftText,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <Badge variant={STATUS[row.status].variant}>{STATUS[row.status].label}</Badge>,
      exportValue: (row) => STATUS[row.status].label,
    },
    { key: 'organization', header: 'Organization', maxWidth: 220 },
    { key: 'updated', header: 'Updated by / at', cell: updatedText, exportValue: updatedText },
  ]

  const download = () =>
    exportCsv(
      `company-documents-${today()}.csv`,
      columns
        .filter((column) => column.export !== false)
        .map((column) => ({
          header: column.header,
          value: (row) => (column.exportValue ? column.exportValue(row) : row[column.key]),
        })),
      shown,
    )

  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      <SectionStrip icon={FileBadge} title="Company Documents" info="Masters · licences and certificates with expiry">
        {expiringCount > 0 && (
          <Hint text={`Expiring in the next ${EXPIRING_DAYS} days`}>
            <button type="button" onClick={() => setStatus('expiring')} className="tw:cursor-pointer">
              <Badge variant="warning">{expiringCount} expiring soon</Badge>
            </button>
          </Hint>
        )}
        {expiredCount > 0 && (
          <button type="button" onClick={() => setStatus('expired')} className="tw:cursor-pointer">
            <Badge variant="danger">{expiredCount} expired</Badge>
          </button>
        )}
        {canEdit && (
          <Button variant="default" onClick={() => setPopup({ document: null })}>
            <Plus /> Add document
          </Button>
        )}
      </SectionStrip>
      <div className="tw:flex tw:min-h-[320px] tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
          <div className="tw:w-56 tw:max-w-full">
            <Input
              leftIcon={ListFilter}
              placeholder="Filter this page"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                resetPage()
              }}
            />
          </div>
          <div className="tw:w-40">
            <SelectBox
              options={typeOptions}
              value={type}
              onValueChange={(value) => {
                setType(value || '')
                resetPage()
              }}
              placeholder="All types"
              clearable
              clearLabel="All types"
            />
          </div>
          <Tabs
            value={status}
            onValueChange={(value) => {
              setStatus(value)
              resetPage()
            }}
          >
            <TabsList>
              {STATUS_FILTERS.map(([value, label]) => (
                <TabsTrigger key={value} value={value}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Badge variant="info">{documents ? `${shown.length} of ${documents.length}` : '...'}</Badge>
          <div className="tw:ml-auto tw:flex tw:items-center tw:gap-1">
            <IconButton
              icon={RefreshCw}
              label="Reload"
              variant="outline"
              onClick={() => {
                clearApiCache()
                reload()
              }}
            />
            <Button variant="success" onClick={download} disabled={!shown.length}>
              <FileSpreadsheet /> Excel
            </Button>
          </div>
        </div>
        <div className="tw:min-h-0 tw:flex-1 tw:overflow-hidden">
          {!documents ? (
            <div className="tw:flex tw:flex-col tw:gap-1.5 tw:p-2">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="tw:h-6" />
              ))}
            </div>
          ) : (
            <DataTable
              columns={columns}
              rows={pageRows}
              emptyText="No document for these filters"
              rowClassName={(row) =>
                row.status === 'expired'
                  ? 'tw:bg-destructive/5'
                  : row.status === 'expiring'
                    ? 'tw:bg-warning/5'
                    : undefined
              }
              className="tw:whitespace-nowrap"
              containerClassName="tw:h-full"
            />
          )}
        </div>
        {pager}
      </div>
      {popup && (
        <DocumentForm
          key={popup.document?.id ?? 'new'}
          document={popup.document}
          onClose={() => setPopup(null)}
          onSaved={() => {
            setPopup(null)
            reload()
          }}
        />
      )}
    </div>
  )
}
