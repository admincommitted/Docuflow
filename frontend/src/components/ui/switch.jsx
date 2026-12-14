import { cn } from '@/lib/utils'
import { Switch as SwitchPrimitive } from 'radix-ui'

function Switch({ className, size = 'default', ...props }) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        'tw:peer tw:group/switch tw:inline-flex tw:shrink-0 tw:items-center tw:rounded-full tw:border-2 tw:border-transparent tw:p-0 tw:shadow-xs tw:filter-none tw:transition-colors tw:outline-none tw:cursor-pointer tw:focus-visible:ring-2 tw:focus-visible:ring-ring/50 tw:focus-visible:ring-offset-1 tw:focus-visible:ring-offset-background tw:disabled:cursor-not-allowed tw:disabled:opacity-50 tw:data-[size=default]:h-5 tw:data-[size=default]:w-9 tw:data-[size=sm]:h-4 tw:data-[size=sm]:w-7 tw:data-[state=checked]:bg-primary tw:data-[state=unchecked]:bg-input',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'tw:pointer-events-none tw:block tw:rounded-full tw:bg-background tw:shadow-sm tw:ring-0 tw:transition-transform tw:group-data-[size=default]/switch:size-4 tw:group-data-[size=sm]/switch:size-3 tw:data-[state=checked]:translate-x-full tw:data-[state=unchecked]:translate-x-0',
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
