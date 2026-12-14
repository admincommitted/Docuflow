import { cn } from '@/lib/utils'

/** shadcn/ui Skeleton: a pulsing grey block that stands in for content while it loads. */
function Skeleton({ className, ...props }) {
  return (
    <div
      data-slot="skeleton"
      className={cn('tw:animate-pulse tw:rounded-md tw:bg-foreground/10', className)}
      {...props}
    />
  )
}

export { Skeleton }
