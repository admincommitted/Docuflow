import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/** One part of the Settings tab: a title bar that opens / closes it (accordion style). */
export default function SettingsSection({ icon: Icon, title, info, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="tw:rounded-md tw:border tw:border-border tw:bg-background">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'tw:flex tw:w-full tw:cursor-pointer tw:items-center tw:gap-2 tw:rounded-md tw:bg-(--section-head-bg) tw:px-3 tw:py-2 tw:text-left',
          open && 'tw:rounded-b-none tw:border-b tw:border-border',
        )}
      >
        {Icon && <Icon className="tw:size-4 tw:shrink-0 tw:text-(--section-title)" />}
        <span className="tw:text-[14px] tw:font-semibold tw:text-(--section-title)">{title}</span>
        {info && <span className="tw:truncate tw:text-[11px] tw:text-muted-foreground">{info}</span>}
        <ChevronDown
          className={cn('tw:ml-auto tw:size-4 tw:shrink-0 tw:transition-transform', open && 'tw:rotate-180')}
        />
      </button>
      {open && <div className="tw:p-3">{children}</div>}
    </section>
  )
}
