import { XIcon } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

/**
 * A sheet that slides up from the bottom, as the phone app's filters (filters and the like).
 * open / onOpenChange as a Dialog; footer: the buttons at the bottom (Reset, Apply).
 */
function Drawer({ open, onOpenChange, title, description, footer, className, children }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="tw:fixed tw:inset-0 tw:z-[3000] tw:bg-slate-900/40 tw:backdrop-blur-[2px] tw:data-[state=closed]:animate-out tw:data-[state=closed]:fade-out-0 tw:data-[state=open]:animate-in tw:data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className={cn(
            'tw:fixed tw:inset-x-0 tw:bottom-0 tw:z-[3000] tw:mx-auto tw:flex tw:max-h-[85vh] tw:w-full tw:max-w-xl tw:flex-col tw:rounded-t-xl tw:border tw:border-b-0 tw:border-border tw:bg-background tw:text-entry tw:text-foreground tw:shadow-xl tw:outline-none tw:duration-200 tw:data-[state=closed]:animate-out tw:data-[state=closed]:slide-out-to-bottom tw:data-[state=open]:animate-in tw:data-[state=open]:slide-in-from-bottom',
            className,
          )}
        >
          {/* the grab bar of a bottom sheet */}
          <div className="tw:mx-auto tw:mt-1.5 tw:h-1 tw:w-10 tw:rounded-full tw:bg-border" />
          <div className="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-3 tw:py-2">
            <div className="tw:min-w-0 tw:flex-1">
              <DialogPrimitive.Title className="tw:m-0 tw:text-[14px] tw:font-semibold">{title}</DialogPrimitive.Title>
              <DialogPrimitive.Description
                className={cn('tw:m-0 tw:text-[12px] tw:text-muted-foreground', !description && 'tw:sr-only')}
              >
                {description || title}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close className="tw:inline-flex tw:size-7 tw:cursor-pointer tw:items-center tw:justify-center tw:rounded-md tw:border-0 tw:bg-transparent tw:text-muted-foreground tw:hover:bg-muted tw:hover:text-foreground">
              <XIcon className="tw:size-4" />
              <span className="tw:sr-only">Close</span>
            </DialogPrimitive.Close>
          </div>
          <div className="tw:min-h-0 tw:flex-1 tw:overflow-y-auto tw:p-3">{children}</div>
          {footer && (
            <div className="tw:flex tw:justify-end tw:gap-2 tw:border-t tw:border-border tw:px-3 tw:py-2">{footer}</div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export { Drawer }
