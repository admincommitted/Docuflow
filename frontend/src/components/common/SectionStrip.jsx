import { cn } from '@/lib/utils'

/**
 * The strip heading at the top of a page / section: icon + title (+ a short info line) on the left, anything on the
 * right (buttons, search, counters). A light tint of the theme colour, so it also separates sections.
 *   <SectionStrip icon={CircleArrowLeft} title="BOE Master" info="Import">...right side...</SectionStrip>
 * As the page heading (default) it touches the top, left and right edges of the page area: the negative margins undo
 * the page padding of MainLayout's <main> (p-2.5, md:p-3) and only a line under it is kept. inset={false} keeps it a
 * boxed strip, for a section further down a page.
 */
export default function SectionStrip({ icon: Icon, title, info, children, className, inset = true, as: Tag = 'div' }) {
  return (
    <Tag
      data-slot="section-strip"
      className={cn(
        'tw:flex tw:min-h-10 tw:shrink-0 tw:flex-wrap tw:items-center tw:justify-between tw:gap-2 tw:border-strip-border tw:bg-strip tw:px-2.5 tw:py-1.5',
        inset
          ? 'tw:-mx-2.5 tw:-mt-2.5 tw:rounded-none tw:border-b tw:md:-mx-3 tw:md:-mt-3 tw:md:px-3'
          : 'tw:rounded-lg tw:border',
        className,
      )}
    >
      <div className="tw:flex tw:min-w-0 tw:items-center tw:gap-2">
        {Icon && (
          <span className="tw:flex tw:size-7 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-md tw:bg-primary tw:text-white">
            <Icon className="tw:size-4" />
          </span>
        )}
        <div className="tw:flex tw:min-w-0 tw:flex-col">
          <h2 className="tw:truncate tw:text-[14px] tw:leading-tight tw:font-semibold tw:text-strip-title">{title}</h2>
          {info && <p className="tw:truncate tw:text-[11px] tw:leading-tight tw:text-muted-foreground">{info}</p>}
        </div>
      </div>
      {children && <div className="strip-tools tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">{children}</div>}
    </Tag>
  )
}
