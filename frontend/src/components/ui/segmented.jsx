import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

/**
 * Pick one of a few options in a single box (LCL / FCL, Receipted / Non-Receipted) - shadcn toggle group, one value.
 * options: strings or { value, label }; a click on the picked option keeps it picked.
 */
function Segmented({ options, value, onValueChange, disabled, className, 'aria-label': ariaLabel }) {
  const items = options.map((option) => (typeof option === 'string' ? { value: option, label: option } : option))
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value || ''}
      onValueChange={(next) => next && onValueChange?.(next)}
      disabled={disabled}
      aria-label={ariaLabel}
      data-slot="segmented"
      className={cn(
        'tw:flex tw:h-7 tw:w-full tw:min-w-0 tw:items-center tw:gap-0.5 tw:overflow-hidden tw:rounded-md tw:border tw:border-input tw:bg-muted tw:p-0.5 tw:max-md:overflow-x-auto',
        className,
      )}
    >
      {items.map((item) => (
        <ToggleGroupPrimitive.Item
          key={item.value}
          value={item.value}
          title={item.label}
          className="tw:h-full tw:min-w-0 tw:flex-auto tw:cursor-pointer tw:truncate tw:max-md:shrink-0 tw:rounded-[4px] tw:px-1.5 tw:text-[12px] tw:whitespace-nowrap tw:text-foreground tw:transition-colors tw:outline-none tw:hover:bg-accent tw:focus-visible:ring-2 tw:focus-visible:ring-ring/50 tw:disabled:cursor-not-allowed tw:disabled:opacity-50 tw:data-[state=on]:bg-primary tw:data-[state=on]:text-primary-foreground"
        >
          {item.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  )
}

export { Segmented }
