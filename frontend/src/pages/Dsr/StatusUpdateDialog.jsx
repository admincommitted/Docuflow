import { useMemo, useState } from 'react'
import { Info, LoaderCircle, Save } from 'lucide-react'
import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Hint,
  SearchSelect,
  Switch,
  Textarea,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'
import axiosInstance, { errorMessage } from '@/utils/axiosInstance'
import { useDsrStatuses } from './dsrShared'
import { DsrFacts, DsrHistory, useDsrHistory } from './DsrHistory'

const MAX_TEXT = 350
// the history is one comma separated text: a comma would split a line in two
const noCommas = (value) => value.replace(/,/g, ';')

/** Old "Daily Updates" popup: history on the left, the next status on the right. id = dsrForm id (null = closed). */
export default function StatusUpdateDialog({ id, onClose, onSaved }) {
  return (
    <Dialog open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="tw:sm:max-w-3xl">
        {id && <StatusForm id={id} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  )
}

function StatusForm({ id, onClose, onSaved }) {
  const data = useDsrHistory(id, onClose)
  const statuses = useDsrStatuses(data?.recordType || (data ? 'Import' : ''))
  const [step, setStep] = useState('')
  const [text, setText] = useState('')
  const [priority, setPriority] = useState(null)
  const [allowBack, setAllowBack] = useState(false)
  const [saving, setSaving] = useState(false)

  const current = data?.statusStep ?? 0
  const isPriority = priority ?? Boolean(data?.isPriority)
  const options = useMemo(
    () =>
      statuses
        .filter((item) => allowBack || item.step >= current)
        .map((item) => ({ value: String(item.step), label: `${item.step}. ${item.text}` })),
    [statuses, allowBack, current],
  )

  const pick = (value) => {
    setStep(value)
    const chosen = statuses.find((item) => String(item.step) === value)
    if (chosen) setText(noCommas(chosen.text))
  }

  const toggleBack = (checked) => {
    setAllowBack(checked)
    if (!checked && step !== '' && Number(step) < current) {
      setStep('')
      setText('')
    }
  }

  const save = async (event) => {
    event.preventDefault()
    if (step === '') return notify.warning('Pick a status')
    if (!text.trim()) return notify.warning("Write today's update")
    setSaving(true)
    try {
      await axiosInstance.post(`/dsr/${id}/status`, {
        statusStep: Number(step),
        text: text.trim(),
        isPriority,
        allowBack,
      })
      notify.success('Status updated', { description: text.trim() })
      onSaved()
      onClose()
    } catch (error) {
      notify.error('Status not saved', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const open = data?.isOpen !== false

  return (
    <form onSubmit={save} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <DialogHeader>
        <DialogTitle>Daily update{data?.jobId ? ` · Job ${data.jobId}` : ''}</DialogTitle>
        <DialogDescription>
          {data
            ? [data.statusStep != null ? `Step ${data.statusStep}` : 'No step yet', data.boeStatus]
                .filter(Boolean)
                .join(' · ')
            : 'Loading...'}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <DsrFacts data={data} />
        <div className="tw:grid tw:gap-3 tw:md:grid-cols-[1fr_minmax(0,18rem)]">
          <FormField label="History">
            <DsrHistory data={data} />
          </FormField>
          <div className="tw:flex tw:flex-col tw:gap-2">
            <FormField label="Status">
              <SearchSelect
                options={options}
                value={step}
                onValueChange={pick}
                placeholder="Pick the next status"
                disabled={!data || !open}
                required
              />
            </FormField>
            <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-1.5 tw:text-[12px]">
              <Checkbox checked={allowBack} onCheckedChange={(checked) => toggleBack(checked === true)} />
              Allow going back (show earlier steps)
            </label>
            <FormField label="Today's update">
              <Textarea
                value={text}
                onChange={(event) => setText(noCommas(event.target.value))}
                rows={4}
                maxLength={MAX_TEXT}
                placeholder="Today's update..."
                disabled={!data || !open}
                required
              />
            </FormField>
            <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-1.5 tw:text-[12px]">
              <Switch size="sm" checked={isPriority} onCheckedChange={setPriority} disabled={!data || !open} />
              Priority plan
            </label>
            {!open && <p className="tw:m-0 tw:text-[12px] tw:text-destructive">This DSR is closed.</p>}
          </div>
        </div>
      </DialogBody>
      <DialogFooter>
        <Hint text="The client is not e-mailed from Ubiq 360 yet (the old app sent a status mail on every update)">
          <span className="tw:mr-auto tw:inline-flex tw:items-center tw:gap-1 tw:text-[11px] tw:text-muted-foreground">
            <Info className="tw:size-3.5" /> No client e-mail
          </span>
        </Hint>
        <Button variant="outline" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="default" disabled={saving || !data || !open}>
          {saving ? <LoaderCircle className="tw:animate-spin" /> : <Save />} Update
        </Button>
      </DialogFooter>
    </form>
  )
}
