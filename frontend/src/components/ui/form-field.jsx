import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** A label above its control, one grid column wide unless className widens it. */
function FormField({ label, className, children }) {
  return (
    <div className={cn('tw:flex tw:min-w-0 tw:flex-col tw:gap-1', className)}>
      <Label className="tw:text-[11px] tw:font-medium tw:text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}

export { FormField }
