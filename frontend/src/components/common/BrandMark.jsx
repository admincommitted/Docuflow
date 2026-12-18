import { cn } from '@/lib/utils'

/** The app's icon tile: the Ubiq 360 icon, or (with `icon`) a theme-colour tile with that white icon. */
export default function BrandMark({ icon: Icon, className, iconClassName }) {
  if (!Icon) {
    return (
      <img
        src="/brand-icon.png"
        alt=""
        draggable={false}
        className={cn('tw:size-9 tw:shrink-0 tw:rounded-md tw:object-contain', className)}
      />
    )
  }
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
