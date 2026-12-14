import { cn } from '@/lib/utils'

// A part of an entry / master screen as a card: a thin border, the title on a lightly tinted bar at the top with a line
// under it, and the boxes on white below (colours: --section-head-bg / --section-title in styles/tailwind.css).
function Section({ title, actions, className, bodyClassName, children }) {
  return (
    <section
      data-slot="section"
      className={cn(
        'tw:flex tw:min-w-0 tw:flex-col tw:rounded-md tw:border tw:border-border tw:bg-background',
        className,
      )}
    >
      {(title || actions) && (
        <div
          data-slot="section-head"
          className="tw:flex tw:min-h-8 tw:items-center tw:justify-between tw:gap-2 tw:rounded-t-[5px] tw:border-b tw:border-border tw:bg-(--section-head-bg) tw:px-3 tw:py-1"
        >
          <h4 className="tw:m-0 tw:text-[15px] tw:leading-5 tw:font-semibold tw:tracking-normal tw:normal-case tw:text-(--section-title)">
            {title}
          </h4>
          {actions && <div className="tw:flex tw:items-center tw:gap-1.5">{actions}</div>}
        </div>
      )}
      <div className={cn('tw:flex tw:min-w-0 tw:flex-col tw:gap-2 tw:px-3 tw:py-2.5', bodyClassName)}>{children}</div>
    </section>
  )
}

export { Section }
