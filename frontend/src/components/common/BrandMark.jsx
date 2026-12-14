import { FileStack } from 'lucide-react'
import { cn } from '@/lib/utils'

/** The app's icon tile: theme colour, white icon. */
export default function BrandMark({ icon: Icon = FileStack, className, iconClassName }) {
  return (
    <span
      className={cn(
        'tw:flex tw:size-9 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-md tw:bg-primary tw:text-white',
        className,
      )}
    >
      <Icon className={cn('tw:size-4.5', iconClassName)} />
    </span>
  )
}
