import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Textarea,
} from '@/components/ui'
import { notify } from '@/components/ui/notify'

/** A popup that needs a written reason (reject a line, send a bill back). onConfirm(text) may be async. */
export default function ReasonDialog({
  open,
  title,
  description,
  label,
  placeholder,
  confirmLabel,
  confirmIcon,
  onConfirm,
  onClose,
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="tw:sm:max-w-md">
        {open && (
          <ReasonForm
            title={title}
            description={description}
            label={label}
            placeholder={placeholder}
            confirmLabel={confirmLabel}
            confirmIcon={confirmIcon}
            onConfirm={onConfirm}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

const MAX_TEXT = 500

function ReasonForm({ title, description, label, placeholder, confirmLabel, confirmIcon: Icon, onConfirm, onClose }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (!text.trim()) return notify.warning(`Write the ${label.toLowerCase()}`)
    setBusy(true)
    try {
      await onConfirm(text.trim())
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FormField label={`${label} *`}>
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={4}
            maxLength={MAX_TEXT}
            placeholder={placeholder}
            required
          />
        </FormField>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" variant="danger" disabled={busy || !text.trim()}>
          {busy ? <LoaderCircle className="tw:animate-spin" /> : Icon && <Icon />} {confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}
