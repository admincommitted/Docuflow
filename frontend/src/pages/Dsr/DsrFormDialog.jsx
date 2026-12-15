import { useEffect, useRef, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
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
  Skeleton,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import DsrForm, { fieldErrorsOf, firstFieldError } from './DsrForm'
import { emptyDsr } from './dsrFields'

// Edit one DSR in a wide popup (Review tab > Edit): the Checklist form, saved with PUT. Only the boxes the user
// changed are sent, so an old value the form cannot show (a free-text time) is never wiped by accident.
// The status history is read-only here; it is changed with the Review tab's status update.

const changedFields = (original, current) =>
  Object.fromEntries(
    Object.entries(current).filter(([key, value]) => String(value ?? '') !== String(original[key] ?? '')),
  )

function DsrEditor({ id, onClose, onSaved }) {
  const [dsr, setDsr] = useState(null)
  const [fields, setFields] = useState(emptyDsr)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        const { data } = await axiosInstance.get(`/dsr/checklist/${id}`)
        if (!live) return
        const loaded = data.data
        const values = {
          ...emptyDsr(),
          ...loaded.fields,
          clientId: loaded.fields.clientId ? String(loaded.fields.clientId) : '',
        }
        setDsr({ ...loaded, fields: values })
        setFields(values)
      } catch (error) {
        if (!live) return
        notify.error('DSR not opened', { description: errorMessage(error) })
        closeRef.current?.()
      }
    }
    load()
    return () => {
      live = false
    }
  }, [id])

  const change = (key, value) => {
    setFields((current) => ({ ...current, [key]: value }))
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current))
  }

  const save = async (event) => {
    event.preventDefault()
    const changes = changedFields(dsr.fields, fields)
    delete changes.totalDay
    if (!Object.keys(changes).length) {
      notify.info('Nothing changed')
      return
    }
    setSaving(true)
    try {
      const { data } = await axiosInstance.put(`/dsr/checklist/${id}`, { fields: changes })
      notify.success(data.message || `DSR #${id} saved`)
      onSaved?.(id)
      onClose()
    } catch (error) {
      const found = fieldErrorsOf(error)
      setErrors(found)
      notify.error('DSR not saved', { description: firstFieldError(found) || errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <DialogHeader>
        <DialogTitle className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
          DSR #{id}
          {dsr && (
            <Badge variant={dsr.status === 'open' ? 'success' : 'neutral'} className="tw:bg-white/90">
              {dsr.status}
            </Badge>
          )}
        </DialogTitle>
        <DialogDescription>
          {dsr
            ? `Job ${dsr.fields.jobId || '-'} · BE ${dsr.fields.boeNo || '-'}${dsr.fields.boeFilled ? ` of ${dsr.fields.boeFilled}` : ''} · created by ${dsr.createdBy || '-'} ${dsr.created || ''}${dsr.updated ? ` · last saved by ${dsr.updatedBy || '-'} ${dsr.updated}` : ''}`
            : 'Loading...'}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {dsr ? (
          <DsrForm
            fields={fields}
            onChange={change}
            errors={errors}
            currentStatus={dsr.boeStatus}
            history={dsr.history}
            disabled={saving}
          />
        ) : (
          <div className="tw:flex tw:flex-col tw:gap-2">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="tw:h-24" />
            ))}
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="default" disabled={!dsr || saving}>
          {saving ? <Loader2 className="tw:animate-spin" /> : <Save />} Save
        </Button>
      </DialogFooter>
    </form>
  )
}

/** <DsrFormDialog id={dsrId | null} open onClose={() => {}} onSaved={(id) => {}} />: edit one DSR in a wide popup. */
export default function DsrFormDialog({ id, open, onClose, onSaved }) {
  return (
    <Dialog open={Boolean(open && id)} onOpenChange={(next) => !next && onClose?.()}>
      <DialogContent className="tw:sm:max-w-6xl" onInteractOutside={(event) => event.preventDefault()}>
        {open && id && <DsrEditor key={id} id={id} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  )
}
