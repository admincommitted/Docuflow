import { useState } from 'react'
import { Eraser, FilePlus2, FileUp, Loader2, Save, Search } from 'lucide-react'
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FileButton,
  Input,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import DsrForm, { fieldErrorsOf, firstFieldError } from './DsrForm'
import { DSR_FIELD_MAP, emptyDsr } from './dsrFields'

// DSR > Checklist: read an ICEGATE BE checklist PDF into the form (or type it), check, save. A save first asks the
// server which DSR it would update and lets the user confirm (the old page merged into it without a word).

const REQUIRED = ['jobId', 'recordType', 'clientId']
const MAX_PDF_BYTES = 10 * 1024 * 1024
const MATCH_TEXT = {
  be: 'has the same BE No, BE date and record type',
  job: 'has the same Job Id',
  boeNo: 'has the same BE No',
}

const fieldsFromDsr = (fields) => ({
  ...emptyDsr(),
  ...fields,
  clientId: fields.clientId ? String(fields.clientId) : '',
})

function requiredErrors(fields) {
  const errors = {}
  for (const key of REQUIRED) if (!String(fields[key] ?? '').trim()) errors[key] = 'Required'
  if (Boolean(fields.boeNo?.trim()) !== Boolean(fields.boeFilled)) {
    errors[fields.boeNo?.trim() ? 'boeFilled' : 'boeNo'] = 'BE No and BE date go together'
  }
  return errors
}

function ReadSummary({ result, onClose }) {
  const [showMissing, setShowMissing] = useState(false)
  if (!result) return null
  const label = (key) => DSR_FIELD_MAP[key]?.label || key
  return (
    <div className="tw:flex tw:flex-col tw:gap-1 tw:rounded-md tw:border tw:border-border tw:bg-muted/40 tw:px-2.5 tw:py-1.5 tw:text-[12px]">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-1">
        <span>
          Read <b>{result.found.length}</b> fields from <b className="tw:break-all">{result.fileName}</b>
          {result.missing.length > 0 && `, ${result.missing.length} not found`}
        </span>
        {result.missing.length > 0 && (
          <Button variant="link" size="sm" onClick={() => setShowMissing((value) => !value)}>
            {showMissing ? 'Hide' : 'Show which'}
          </Button>
        )}
        <Button variant="link" size="sm" className="tw:ml-auto" onClick={onClose}>
          Dismiss
        </Button>
      </div>
      {showMissing && (
        <div className="tw:flex tw:flex-wrap tw:gap-1">
          {result.missing.map((key) => (
            <Badge key={key} variant="neutral">
              {label(key)}
            </Badge>
          ))}
        </div>
      )}
      {result.warnings?.length > 0 && <span className="tw:text-warning">{result.warnings.join(' · ')}</span>}
    </div>
  )
}

function MatchDialog({ match, onUpdate, onNew, onClose }) {
  if (!match) return null
  const [row] = match.rows
  const canSaveNew = match.matchedBy !== 'be'
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{canSaveNew ? 'A DSR may already exist' : 'Update the existing DSR?'}</DialogTitle>
          <DialogDescription>
            DSR #{row.id} {MATCH_TEXT[match.matchedBy]}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="tw:gap-1.5 tw:text-[12px]">
          <p className="tw:m-0">
            This will update <b>DSR #{row.id}</b> (Job {row.jobId || '-'}, created by {row.createdBy || '-'} on{' '}
            {row.created || '-'}).
          </p>
          <div className="tw:grid tw:grid-cols-[auto_1fr] tw:gap-x-3 tw:gap-y-0.5 tw:rounded-md tw:border tw:border-border tw:p-2">
            <span className="tw:text-muted-foreground">BE</span>
            <span>
              {row.boeNo || '-'} {row.boeFilled && `· ${row.boeFilled}`} {row.recordType && `· ${row.recordType}`}
            </span>
            <span className="tw:text-muted-foreground">Party</span>
            <span>{row.clientName || row.importer || '-'}</span>
            <span className="tw:text-muted-foreground">Status</span>
            <span className="tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
              {row.boeStatus || '-'}
              <Badge variant={row.status === 'open' ? 'success' : 'neutral'}>{row.status}</Badge>
            </span>
          </div>
          <p className="tw:m-0 tw:text-muted-foreground">
            Only the boxes you filled are written; the rest of that DSR stays as it is.
            {match.rows.length > 1 && ` ${match.rows.length - 1} more DSR(s) match too.`}
          </p>
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Cancel</Button>
          {canSaveNew && <Button onClick={onNew}>Save as new</Button>}
          <Button variant="default" onClick={() => onUpdate(row.id)}>
            Update existing
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PickDialog({ rows, onPick, onClose }) {
  if (!rows) return null
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Pick a DSR</DialogTitle>
          <DialogDescription>{rows.length} DSRs match</DialogDescription>
        </DialogHeader>
        <DialogBody className="tw:gap-1">
          {rows.map((row) => (
            <Button key={row.id} size="block" onClick={() => onPick(row.id)}>
              <span className="tw:flex tw:w-full tw:flex-col tw:gap-0.5">
                <span className="tw:flex tw:items-center tw:gap-2 tw:font-semibold">
                  #{row.id} · Job {row.jobId || '-'}
                  <Badge variant={row.status === 'open' ? 'success' : 'neutral'}>{row.status}</Badge>
                </span>
                <span className="tw:text-[11px] tw:text-muted-foreground">
                  BE {row.boeNo || '-'} {row.boeFilled} · {row.recordType || '-'} · {row.clientName || '-'} ·{' '}
                  {row.created}
                </span>
              </span>
            </Button>
          ))}
        </DialogBody>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}

export default function ChecklistTab() {
  const [fields, setFields] = useState(emptyDsr)
  const [fromPdf, setFromPdf] = useState(() => new Set())
  const [statusStep, setStatusStep] = useState(null)
  const [errors, setErrors] = useState({})
  const [loaded, setLoaded] = useState(null) // { id, history, status } of the DSR shown in the form
  const [readResult, setReadResult] = useState(null)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [match, setMatch] = useState(null)
  const [findText, setFindText] = useState('')
  const [finding, setFinding] = useState(false)
  const [pickRows, setPickRows] = useState(null)
  const [formKey, setFormKey] = useState(0)

  const change = (key, value) => {
    setFields((current) => ({ ...current, [key]: value }))
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current))
    setFromPdf((current) => {
      if (!current.has(key)) return current
      const next = new Set(current)
      next.delete(key)
      return next
    })
  }

  const changeStatus = (step) => {
    setStatusStep(step)
    setErrors((current) => ({ ...current, status: undefined }))
  }

  const clear = () => {
    setFields(emptyDsr())
    setFromPdf(new Set())
    setStatusStep(null)
    setErrors({})
    setLoaded(null)
    setReadResult(null)
    setFormKey((value) => value + 1)
  }

  const readPdf = async ([file]) => {
    if (!file) return
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
      notify.error('Choose a PDF file')
      return
    }
    if (file.size > MAX_PDF_BYTES) {
      notify.error('The PDF is larger than 10 MB')
      return
    }
    const body = new FormData()
    body.append('file', file)
    setReading(true)
    try {
      const { data } = await axiosInstance.post('/dsr/checklist/read', body)
      const result = data.data
      setFields((current) => ({ ...current, ...result.fields }))
      setFromPdf(new Set(Object.keys(result.fields)))
      setErrors({})
      setReadResult({ ...result, fileName: file.name })
    } catch (error) {
      notify.error('Checklist not read', { description: errorMessage(error) })
    } finally {
      setReading(false)
    }
  }

  const openDsr = async (id) => {
    setPickRows(null)
    try {
      const { data } = await axiosInstance.get(`/dsr/checklist/${id}`)
      const dsr = data.data
      setFields(fieldsFromDsr(dsr.fields))
      setFromPdf(new Set())
      setStatusStep(null)
      setErrors({})
      setReadResult(null)
      setLoaded({ id: dsr.id, history: dsr.history, status: dsr.status })
      setFormKey((value) => value + 1)
    } catch (error) {
      notify.error('DSR not opened', { description: errorMessage(error) })
    }
  }

  const find = async (event) => {
    event.preventDefault()
    const text = findText.trim()
    if (!text) return
    setFinding(true)
    try {
      const { data } = await axiosInstance.get('/dsr/checklist/lookup', { params: { boeNo: text, jobId: text } })
      const { rows } = data.data
      if (!rows.length) notify.info('No DSR found', { description: `Nothing with BE No or Job Id "${text}"` })
      else if (rows.length === 1) await openDsr(rows[0].id)
      else setPickRows(rows)
    } catch (error) {
      notify.error('Search failed', { description: errorMessage(error) })
    } finally {
      setFinding(false)
    }
  }

  const send = async (targetId) => {
    setMatch(null)
    setSaving(true)
    try {
      const { data } = await axiosInstance.post('/dsr/checklist', {
        fields,
        statusStep: statusStep || null,
        targetId: targetId || null,
      })
      const { id, created } = data.data
      notify.success(created ? `DSR #${id} saved` : `DSR #${id} updated`, {
        description: 'The form now shows the saved DSR',
        action: { label: 'New checklist', onClick: clear },
      })
      await openDsr(id)
    } catch (error) {
      const found = fieldErrorsOf(error)
      setErrors(found)
      notify.error('DSR not saved', { description: firstFieldError(found) || errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const saveNew = () => {
    setMatch(null)
    if (!statusStep) {
      setErrors({ status: 'Pick the current status' })
      notify.error('Pick the current status', { description: 'A new DSR starts with a status' })
      return
    }
    send(null)
  }

  const save = async () => {
    const problems = requiredErrors(fields)
    if (Object.keys(problems).length) {
      setErrors(problems)
      notify.error('Fill the required boxes', { description: firstFieldError(problems) })
      return
    }
    if (loaded) {
      await send(loaded.id)
      return
    }
    setSaving(true)
    let existing
    try {
      const { data } = await axiosInstance.get('/dsr/checklist/lookup', {
        params: {
          boeNo: fields.boeNo || undefined,
          boeFilled: fields.boeFilled || undefined,
          recordType: fields.recordType || undefined,
          jobId: fields.jobId || undefined,
        },
      })
      existing = data.data
    } catch (error) {
      notify.error('Could not check for an existing DSR', { description: errorMessage(error) })
      return
    } finally {
      setSaving(false)
    }
    if (existing.rows.length) setMatch(existing)
    else saveNew()
  }

  const busy = saving || reading
  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-md tw:border tw:border-border tw:bg-background tw:px-2.5 tw:py-1.5">
        <FileButton variant="default" accept="application/pdf,.pdf" onFiles={readPdf} disabled={busy}>
          {reading ? <Loader2 className="tw:animate-spin" /> : <FileUp />}
          {reading ? 'Reading...' : 'Upload checklist PDF'}
        </FileButton>
        <Button onClick={clear} disabled={busy}>
          <Eraser /> Clear
        </Button>
        {loaded && (
          <span className="tw:flex tw:items-center tw:gap-1.5 tw:text-[12px]">
            Editing <b>DSR #{loaded.id}</b>
            <Badge variant={loaded.status === 'open' ? 'success' : 'neutral'}>{loaded.status}</Badge>
          </span>
        )}
        <form onSubmit={find} className="tw:flex tw:w-full tw:items-center tw:gap-1.5 tw:sm:ml-auto tw:sm:w-auto">
          <Input
            value={findText}
            onChange={(event) => setFindText(event.target.value)}
            placeholder="Find DSR: BE No / Job Id"
            className="tw:sm:w-52"
            maxLength={100}
            aria-label="Find DSR by BE No or Job Id"
          />
          <Button type="submit" disabled={finding || !findText.trim()}>
            {finding ? <Loader2 className="tw:animate-spin" /> : <Search />} Find
          </Button>
        </form>
      </div>

      <ReadSummary key={readResult?.fileName} result={readResult} onClose={() => setReadResult(null)} />

      <DsrForm
        key={formKey}
        fields={fields}
        onChange={change}
        errors={errors}
        fromPdf={fromPdf}
        statusStep={statusStep}
        onStatusChange={changeStatus}
        statusRequired={!loaded}
        history={loaded?.history}
        disabled={saving}
      />

      <div className="tw:sticky tw:bottom-0 tw:z-10 tw:flex tw:flex-wrap tw:items-center tw:justify-end tw:gap-2 tw:rounded-md tw:border tw:border-border tw:bg-background tw:px-2.5 tw:py-1.5">
        <span className="tw:mr-auto tw:text-[11px] tw:text-muted-foreground">
          {loaded
            ? `Save writes the filled boxes into DSR #${loaded.id}${statusStep ? ' and adds the status' : ''}`
            : 'Job Id, record type, party and status are required'}
        </span>
        <Button onClick={clear} disabled={saving}>
          {loaded ? <FilePlus2 /> : <Eraser />} {loaded ? 'New checklist' : 'Clear'}
        </Button>
        <Button variant="default" onClick={save} disabled={busy}>
          {saving ? <Loader2 className="tw:animate-spin" /> : <Save />} Save
        </Button>
      </div>

      <MatchDialog match={match} onUpdate={send} onNew={saveNew} onClose={() => setMatch(null)} />
      <PickDialog rows={pickRows} onPick={openDsr} onClose={() => setPickRows(null)} />
    </div>
  )
}
