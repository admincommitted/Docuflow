import { LoaderCircle, TriangleAlert } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'

/**
 * A small yes / no popup: thin header, the message, Cancel + confirm (spinner while busy).
 * message: plain line in the body (default "Are you sure?"); warning: amber box instead (confirm turns red);
 * danger: red confirm button.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  message,
  warning,
  danger,
  confirmLabel,
  confirmIcon: Icon,
  busy,
  onConfirm,
  onClose,
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="tw:sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogBody>
          {warning ? (
            <p className="tw:m-0 tw:flex tw:items-start tw:gap-2 tw:rounded-md tw:border tw:border-warning/30 tw:bg-warning/10 tw:p-2 tw:text-[12px] tw:text-warning">
              <TriangleAlert className="tw:mt-px tw:size-4 tw:shrink-0" />
              {warning}
            </p>
          ) : (
            <p className="tw:m-0 tw:text-[12px] tw:text-muted-foreground">{message || 'Are you sure?'}</p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={warning || danger ? 'danger' : 'default'}
            onClick={onConfirm}
            disabled={busy}
            disabledHint="Wait: this is being saved"
          >
            {busy ? <LoaderCircle className="tw:animate-spin" /> : Icon && <Icon />} {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default ConfirmDialog
