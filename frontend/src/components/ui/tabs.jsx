import { useEffect, useRef } from 'react'
import { Tabs as TabsPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

// shadcn/ui Tabs with the app's segmented look: a soft card holding the triggers, the open one filled with the theme

function Tabs({ className, ...props }) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn('tw:flex tw:flex-col tw:gap-2', className)} {...props} />
}

function TabsList({ className, ...props }) {
  const ref = useRef(null)
  // a list too wide for a phone scrolls sideways: keep the open tab in sight (the page itself does not move)
  useEffect(() => {
    const list = ref.current
    const open = list?.querySelector('[data-state="active"]')
    if (!open || list.scrollWidth <= list.clientWidth) return
    list.scrollLeft = open.offsetLeft - list.offsetLeft - (list.clientWidth - open.offsetWidth) / 2
  })
  return (
    <TabsPrimitive.List
      ref={ref}
      data-slot="tabs-list"
      className={cn(
        'tw:inline-flex tw:h-8 tw:w-fit tw:items-center tw:gap-0.5 tw:rounded-md tw:border tw:border-input tw:bg-muted tw:p-0.5 tw:text-foreground',
        className,
      )}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'tw:inline-flex tw:h-full tw:cursor-pointer tw:items-center tw:justify-center tw:gap-1.5 tw:rounded-[4px] tw:border-0 tw:bg-transparent tw:px-2.5 tw:text-[12px] tw:font-semibold tw:whitespace-nowrap tw:text-foreground tw:transition-all tw:hover:bg-card tw:focus-visible:ring-2 tw:focus-visible:ring-ring/40 tw:focus-visible:outline-none tw:disabled:pointer-events-none tw:disabled:opacity-50 tw:data-[state=active]:bg-primary tw:data-[state=active]:text-primary-foreground tw:[&_svg]:pointer-events-none tw:[&_svg]:shrink-0 tw:[&_svg:not([class*=size-])]:size-3.5',
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }) {
  return (
    <TabsPrimitive.Content data-slot="tabs-content" className={cn('tw:flex-1 tw:outline-none', className)} {...props} />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
