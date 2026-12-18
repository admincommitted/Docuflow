import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Eye, LoaderCircle, Search } from 'lucide-react'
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
  Hint,
  IconButton,
  Input,
  Pagination,
  SelectBox,
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { errorMessage } from '@/utils/axiosInstance'
import { daysAgo, today } from '@/utils/dates'
import { blobErrorMessage, openBlobInNewTab, saveBlob } from '@/utils/fileDownload'
import { fetchMailDocument, fetchMailDocuments, mailDocsForNumber, mailDocsForWeek } from './operationApi'

const KINDS = [
  { value: 'first-copy', label: 'First copy' },
  { value: 'final-copy', label: 'Final BOE / SB' },
  { value: 'gatepass', label: 'Gatepass' },
  { value: 'custom-copy', label: 'Customs copy' },
]
const KIND_LABEL = Object.fromEntries(KINDS.map(({ value, label }) => [value, label]))
const DEFAULT_PAGE_SIZE = 25

const receivedText = (iso) =>
  iso
    ? new Date(iso)
        .toLocaleString('en-GB', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
        .replaceAll('/', '-')
        .replace(',', '')
    : ''
const sizeText = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`)

function MailDocs({ beNo, onClose }) {
  const [filters, setFilters] = useState(() => ({ kind: '', from: daysAgo(6), to: today(), search: beNo || '' }))
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [problem, setProblem] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [busy, setBusy] = useState('') // `${view | save}-${row id}`
  const running = useRef(0)
  const set = (name) => (value) => setFilters((current) => ({ ...current, [name]: value }))

  // only the newest search fills the table
  const load = useCallback(async (params) => {
    const turn = ++running.current
    setLoading(true)
    setProblem('')
    try {
      const fresh = await fetchMailDocuments(params)
      if (turn !== running.current) return
      setResult(fresh)
      setPage(1)
    } catch (error) {
      if (turn === running.current) setProblem(errorMessage(error))
    } finally {
      if (turn === running.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(beNo ? mailDocsForNumber(beNo) : mailDocsForWeek())
    return () => {
      running.current += 1
    }
  }, [beNo, load])

  const search = filters.search.trim()
  const tooShort = search.length > 0 && search.length < 3
  const submit = (event) => {
    event.preventDefault()
    const kind = filters.kind || undefined
    load(search ? { ...mailDocsForNumber(search), kind } : { from: filters.from, to: filters.to, kind })
  }

  const getFile = async (action, row) => {
    setBusy(`${action}-${row.id}`)
    try {
      if (action === 'view') await openBlobInNewTab(() => fetchMailDocument(row), row.name)
      else saveBlob(await fetchMailDocument(row), row.name)
    } catch (error) {
      notify.error('Document not opened', { description: await blobErrorMessage(error) })
    } finally {
      setBusy('')
    }
  }

  const rows = result?.rows || []
  const columns = [
    { key: 'receivedAt', header: 'Received', cell: (row) => receivedText(row.receivedAt) },
    { key: 'kind', header: 'Document', cell: (row) => <Badge variant="info">{KIND_LABEL[row.kind]}</Badge> },
    { key: 'name', header: 'File', cell: (row) => row.name },
    { key: 'subject', header: 'Mail subject', maxWidth: 320, cell: (row) => row.subject },
    { key: 'size', header: 'Size', cell: (row) => sizeText(row.size) },
    {
      key: 'action',
      header: 'Action',
      cell: (row) => (
        <div className="tw:flex tw:items-center tw:gap-0.5">
          {/\.pdf$/i.test(row.name) && (
            <IconButton
              icon={busy === `view-${row.id}` ? LoaderCircle : Eye}
              iconClassName={busy === `view-${row.id}` ? 'tw:animate-spin' : ''}
              label="View"
              size="icon-sm"
              onClick={() => getFile('view', row)}
            />
          )}
          <IconButton
            icon={busy === `save-${row.id}` ? LoaderCircle : Download}
            iconClassName={busy === `save-${row.id}` ? 'tw:animate-spin' : ''}
            label="Download"
            size="icon-sm"
            onClick={() => getFile('save', row)}
          />
        </div>
      ),
    },
  ]

  return (
    <>
      <DialogBody>
        <form onSubmit={submit} className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
          <div className="tw:w-52 tw:max-w-full">
            <Input
              leftIcon={Search}
              placeholder="BE / SB no (any date)"
              aria-label="BE / SB no"
              maxLength={60}
              value={filters.search}
              onChange={(event) => set('search')(event.target.value)}
            />
          </div>
          {!search && (
            <>
              <Hint text="From date">
                <div className="tw:w-28">
                  <DateInput value={filters.from} onValueChange={set('from')} maxDate={filters.to} required />
                </div>
              </Hint>
              <Hint text="To date">
                <div className="tw:w-28">
                  <DateInput value={filters.to} onValueChange={set('to')} minDate={filters.from} required />
                </div>
              </Hint>
            </>
          )}
          <SelectBox
            className="tw:w-36"
            options={KINDS}
            value={filters.kind}
            onValueChange={(value) => set('kind')(value || '')}
            placeholder="All documents"
            clearable
            clearLabel="All documents"
          />
          <Button
            type="submit"
            variant="default"
            disabled={loading || tooShort}
            disabledHint={tooShort ? 'Type at least 3 characters' : 'Searching the mailbox, please wait'}
          >
            {loading ? <LoaderCircle className="tw:animate-spin" /> : <Search />} Search
          </Button>
        </form>

        <div className="tw:h-[52vh] tw:overflow-auto tw:rounded-md tw:border tw:border-border">
          {loading && !result ? (
            <div className="tw:flex tw:flex-col tw:gap-1.5 tw:p-2">
              {[1, 2, 3, 4, 5, 6].map((line) => (
                <Skeleton key={line} className="tw:h-7" />
              ))}
            </div>
          ) : problem ? (
            <p className="tw:m-0 tw:p-3 tw:text-[12px] tw:text-destructive">{problem}</p>
          ) : (
            <div className={loading ? 'tw:opacity-50' : undefined}>
              <DataTable
                columns={columns}
                rows={rows.slice((page - 1) * pageSize, page * pageSize)}
                emptyText="No documents found. Try another number or dates."
              />
            </div>
          )}
        </div>
        {result?.truncated && (
          <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
            Only the newest mails are shown. Search a BE / SB no or pick fewer days to see the rest.
          </p>
        )}
        {rows.length > 0 && (
          <Pagination
            page={page}
            pageSize={pageSize}
            total={rows.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(1)
            }}
          />
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      </DialogFooter>
    </>
  )
}

/** BOE / SB documents straight from the mailbox: view and download only. request: null | { beNo? }. */
export default function MailDocsDialog({ request, onClose }) {
  return (
    <Dialog open={Boolean(request)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Mail documents</DialogTitle>
          <DialogDescription>First copy, final, gatepass and customs copy received by e-mail</DialogDescription>
        </DialogHeader>
        {request && <MailDocs key={request.beNo || 'week'} beNo={request.beNo} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
