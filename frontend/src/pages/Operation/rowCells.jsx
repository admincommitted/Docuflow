import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlignLeft,
  Barcode,
  Boxes,
  CircleCheck,
  CircleX,
  FolderDown,
  LoaderCircle,
  Mail,
  MessagesSquare,
  Paperclip,
  Printer,
  Settings,
  Trash2,
  Upload,
} from 'lucide-react'
import { FileButton, Hint, IconButton } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/utils/axiosInstance'
import { blobErrorMessage, openBlobInNewTab, openPrintPage, saveBlob } from '@/utils/fileDownload'
import { preloadFilling } from '@/pages/Expense/preloadFilling'
import { BOE_TYPE_OPTIONS } from './operationConfig'
import {
  fetchChallan,
  fetchDocument,
  fetchSupportingZip,
  mailDocsForNumber,
  prefetchMailContacts,
  prefetchMailDocuments,
  uploadDocket,
  uploadSupportingDocs,
  prefetchConversation,
} from './operationApi'

// The action columns of the old BOE / SB master grid: Info icons, Docs, Upload, Docket, BOE links, Expense.

const ICON = 'tw:size-6 tw:rounded-md'

/** Info: the old row icons. onAction(kind) opens that popup on the page. */
export function InfoCell({ row, recordType, canDelete, canMakeConsole, onAction }) {
  // delivery challan: an HTML page (two copies on A4) that opens in a new tab, ready to print
  const printChallan = async () => {
    try {
      await openPrintPage(() => fetchChallan(recordType, row.id))
    } catch (error) {
      notify.error('Challan not opened', { description: await blobErrorMessage(error) })
    }
  }
  return (
    <div className="tw:flex tw:items-center tw:gap-0.5">
      <IconButton
        icon={Settings}
        label="Update shipment details"
        size="icon-sm"
        className={cn(ICON, 'tw:text-rose-600 tw:hover:bg-rose-500/10')}
        onClick={() => onAction('details', row)}
      />
      <IconButton
        icon={MessagesSquare}
        label="E-mail conversation"
        size="icon-sm"
        className={cn(ICON, 'tw:text-emerald-600 tw:hover:bg-emerald-500/10')}
        onMouseEnter={() => prefetchConversation(recordType, row.id)}
        onFocus={() => prefetchConversation(recordType, row.id)}
        onClick={() => onAction('conversation', row)}
      />
      <IconButton
        icon={AlignLeft}
        label={row.status ? `Daily status: ${row.status}` : 'Daily status (DSR)'}
        size="icon-sm"
        className={cn(ICON, 'tw:text-sky-600 tw:hover:bg-sky-500/10')}
        onClick={() => onAction('status', row)}
      />
      <IconButton
        icon={Barcode}
        label="Airport barcode label"
        size="icon-sm"
        className={cn(ICON, 'tw:text-teal-600 tw:hover:bg-teal-500/10')}
        onClick={() => onAction('barcode', row)}
      />
      <IconButton
        icon={Printer}
        label="Print delivery challan"
        size="icon-sm"
        className={cn(ICON, 'tw:text-indigo-600 tw:hover:bg-indigo-500/10')}
        onClick={printChallan}
      />
      {canMakeConsole && (
        <IconButton
          icon={Boxes}
          label="Make console from this job"
          size="icon-sm"
          className={cn(ICON, 'tw:text-amber-600 tw:hover:bg-amber-500/10')}
          onClick={() => onAction('makeConsole', row)}
        />
      )}
      {canDelete && (
        <IconButton
          icon={Trash2}
          label="Delete this shipment"
          size="icon-sm"
          className={cn(ICON, 'tw:text-red-600 tw:hover:bg-red-500/10')}
          onClick={() => onAction('delete', row)}
        />
      )}
    </div>
  )
}

const Missing = ({ label }) => (
  <Hint text={label}>
    <span className="tw:inline-flex">
      <CircleX className="tw:size-4 tw:text-red-500" aria-label={label} />
    </span>
  </Hint>
)

const Done = ({ label }) => (
  <Hint text={label}>
    <span className="tw:inline-flex">
      <CircleCheck className="tw:size-4 tw:text-emerald-600" aria-label={label} />
    </span>
  </Hint>
)

/** Docs: the uploaded supporting documents as one zip. */
export function DocsCell({
  row,
  recordType,
  hasDocs = row.hasSupportingDocs,
  fetchZip = () => fetchSupportingZip(recordType, row.id),
}) {
  const [zipping, setZipping] = useState(false)
  if (!hasDocs) return <Missing label="No supporting documents yet" />
  const download = async () => {
    setZipping(true)
    try {
      const { blob, fileName } = await fetchZip()
      saveBlob(blob, fileName)
      notify.success('Download started', { description: fileName })
    } catch (error) {
      notify.error('Documents not downloaded', { description: await blobErrorMessage(error) })
    } finally {
      setZipping(false)
    }
  }
  return (
    <IconButton
      icon={zipping ? LoaderCircle : FolderDown}
      iconClassName={zipping ? 'tw:animate-spin' : ''}
      label="Download all supporting documents (zip)"
      size="icon-sm"
      className={cn(ICON, 'tw:text-emerald-600 tw:hover:bg-emerald-500/10')}
      disabled={zipping}
      onClick={download}
    />
  )
}

export function UploadButton({ label, icon, multiple, upload, onDone, successTitle }) {
  const [busy, setBusy] = useState(false)
  const send = async (files) => {
    if (!files.length) return
    setBusy(true)
    try {
      await upload(files)
      notify.success(successTitle, { description: files.map((file) => file.name).join(', ') })
      onDone()
    } catch (error) {
      notify.error('Upload failed', { description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }
  const Icon = busy ? LoaderCircle : icon
  return (
    <Hint text={label}>
      <span className="tw:inline-flex">
        <FileButton
          variant="outline"
          size="sm"
          multiple={multiple}
          disabled={busy}
          onFiles={send}
          aria-label={label}
          className="tw:h-6 tw:px-2"
        >
          <Icon className={busy ? 'tw:animate-spin' : ''} /> {busy ? 'Uploading' : 'Upload'}
        </FileButton>
      </span>
    </Hint>
  )
}

/** Upload: add supporting documents (any number of files). */
export function UploadCell({ row, recordType, onChanged }) {
  return (
    <UploadButton
      label="Choose files to add to the supporting documents"
      icon={Upload}
      multiple
      upload={(files) => uploadSupportingDocs(recordType, row.id, files)}
      onDone={onChanged}
      successTitle="Documents uploaded"
    />
  )
}

/** Docket: a tick once uploaded, otherwise the upload button. */
export function DocketCell({ row, recordType, onChanged }) {
  if (row.hasDocket) return <Done label="Docket uploaded" />
  return (
    <UploadButton
      label="Upload the docket file"
      icon={Paperclip}
      upload={(files) => uploadDocket(recordType, row.id, files)}
      onDone={onChanged}
      successTitle="Docket uploaded"
    />
  )
}

// BOE column letters of the old grid: c = customs copy, f = first copy, b = BOE (final), g = gatepass
// the old app's round letters and colours: c blue (yellow on Export), f / b green (b is L on Export), g red
const BLUE = '#428bca'
const GREEN = '#3c990b'
const RED = '#e5343d'
const YELLOW = '#ffb61e'
const LETTERS = [
  { kind: 'custom-copy', letter: 'c', label: 'Customs copy', color: BLUE, exportColor: YELLOW },
  { kind: 'first-copy', letter: 'f', label: 'First copy', color: GREEN },
  { kind: 'final-copy', letter: 'b', exportLetter: 'L', label: 'Final BOE / SB', color: GREEN },
  { kind: 'gatepass', letter: 'g', label: 'Gatepass', color: RED },
]
const ROUND =
  'tw:inline-flex tw:size-6 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-full tw:text-[12px] tw:font-bold'
const TYPE_LABEL = Object.fromEntries(BOE_TYPE_OPTIONS.map((option) => [option.value, option.label]))

/** onMail(row) opens the mailbox window on this BE / SB no. */
export function BoeLinksCell({ row, recordType, onMail }) {
  const prefetchMail = () => {
    prefetchMailDocuments(mailDocsForNumber(row.beNo))
    prefetchMailContacts(row.beNo, recordType)
  }
  const open = async (kind) => {
    try {
      await openBlobInNewTab(() => fetchDocument(recordType, row.id, kind))
    } catch (error) {
      notify.error('Document not opened', { description: await blobErrorMessage(error) })
    }
  }
  return (
    <div className="tw:flex tw:items-center tw:gap-0.5">
      {row.beType?.length === 1 && (
        <Hint text={TYPE_LABEL[row.beType] || `Type ${row.beType}`}>
          <span className={ROUND} style={{ backgroundColor: YELLOW, color: '#000000', border: '1px solid #e1a21e' }}>
            {row.beType}
          </span>
        </Hint>
      )}
      {LETTERS.filter(({ kind }) => row.documents.includes(kind)).map(
        ({ kind, letter, exportLetter, label, color, exportColor }) => {
          const exporting = recordType === 'export'
          const background = (exporting && exportColor) || color
          return (
            <Hint key={kind} text={`Open ${label}`}>
              <button
                type="button"
                aria-label={`Open ${label}`}
                onClick={() => open(kind)}
                className={`${ROUND} tw:cursor-pointer tw:transition-opacity tw:hover:opacity-80`}
                style={{ backgroundColor: background, color: background === YELLOW ? '#000000' : '#ffffff' }}
              >
                {(exporting && exportLetter) || letter}
              </button>
            </Hint>
          )
        },
      )}
      {onMail && row.beNo?.length >= 3 && (
        <IconButton
          icon={Mail}
          label="Find its documents in the mailbox"
          size="icon-sm"
          className={ICON}
          onMouseEnter={prefetchMail}
          onFocus={prefetchMail}
          onClick={() => onMail(row)}
        />
      )}
    </div>
  )
}

/** Expense: opens the expense filling page of this shipment; tick / cross = already filled or not. */
export function ExpenseCell({ row, recordType, hasExpense = row.hasExpense }) {
  return (
    <div className="tw:flex tw:items-center tw:gap-1">
      <Hint text="Open expense filling">
        <Link
          to={`/expense-filling?type=${recordType}&id=${row.id}`}
          onMouseEnter={() => preloadFilling(recordType, row.id)}
          onFocus={() => preloadFilling(recordType, row.id)}
          onTouchStart={() => preloadFilling(recordType, row.id)}
          className="tw:text-[12px] tw:font-medium tw:text-primary tw:underline-offset-2 tw:hover:underline"
        >
          Filling
        </Link>
      </Hint>
      {hasExpense ? <Done label="Expenses filled" /> : <Missing label="Expenses not filled yet" />}
    </div>
  )
}
