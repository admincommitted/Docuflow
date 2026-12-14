import { useEffect, useRef } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { DayPicker, getDefaultClassNames } from 'react-day-picker'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'

// shadcn Calendar (react-day-picker v9), compact: month / year dropdowns, week-day row, today in the theme colour,
// the picked day filled with the theme colour.

function CalendarChevron({ orientation, className, ...props }) {
  const Icon = orientation === 'left' ? ChevronLeft : orientation === 'right' ? ChevronRight : ChevronDown
  return <Icon className={cn('tw:size-4', className)} {...props} />
}

function CalendarDayButton({ className, day, modifiers, ...props }) {
  const ref = useRef(null)
  useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])
  return (
    <button
      ref={ref}
      type="button"
      data-day={day.date.toDateString()}
      data-selected={modifiers.selected || undefined}
      className={cn(
        'tw:flex tw:size-8 tw:cursor-pointer tw:items-center tw:justify-center tw:rounded-md tw:text-[12px] tw:transition-colors tw:outline-none tw:hover:bg-accent tw:focus-visible:ring-2 tw:focus-visible:ring-ring/50 tw:disabled:cursor-not-allowed tw:disabled:hover:bg-transparent tw:data-[selected]:bg-primary tw:data-[selected]:font-semibold tw:data-[selected]:text-primary-foreground',
        className,
      )}
      {...props}
    />
  )
}

function Calendar({ className, classNames, showOutsideDays = true, captionLayout = 'dropdown', ...props }) {
  const base = getDefaultClassNames()
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      className={cn('tw:p-2 tw:select-none', className)}
      classNames={{
        root: cn('tw:w-fit', base.root),
        months: cn('tw:relative tw:flex tw:flex-col', base.months),
        month: cn('tw:flex tw:w-full tw:flex-col tw:gap-2', base.month),
        nav: cn('tw:absolute tw:inset-x-0 tw:top-0 tw:flex tw:w-full tw:items-center tw:justify-between', base.nav),
        button_previous: cn(
          buttonVariants({ variant: 'ghost' }),
          'tw:size-7 tw:p-0 tw:aria-disabled:opacity-40',
          base.button_previous,
        ),
        button_next: cn(
          buttonVariants({ variant: 'ghost' }),
          'tw:size-7 tw:p-0 tw:aria-disabled:opacity-40',
          base.button_next,
        ),
        month_caption: cn('tw:flex tw:h-7 tw:w-full tw:items-center tw:justify-center tw:px-8', base.month_caption),
        dropdowns: cn(
          'tw:flex tw:h-7 tw:items-center tw:justify-center tw:gap-1.5 tw:text-[13px] tw:font-medium',
          base.dropdowns,
        ),
        dropdown_root: cn(
          'tw:relative tw:rounded-md tw:border tw:border-input tw:hover:border-input-hover tw:has-focus:border-ring',
          base.dropdown_root,
        ),
        dropdown: cn('tw:absolute tw:inset-0 tw:cursor-pointer tw:bg-popover tw:opacity-0', base.dropdown),
        caption_label: cn(
          'tw:font-semibold tw:text-[13px]',
          captionLayout !== 'label' &&
            'tw:flex tw:h-6 tw:items-center tw:gap-1 tw:rounded-md tw:pr-1 tw:pl-2 tw:[&>svg]:size-3.5',
          base.caption_label,
        ),
        month_grid: 'tw:w-full tw:border-collapse',
        weekdays: cn('tw:flex', base.weekdays),
        weekday: cn('tw:w-8 tw:text-[11px] tw:font-semibold tw:text-muted-foreground', base.weekday),
        week: cn('tw:mt-0.5 tw:flex tw:w-full', base.week),
        day: cn('tw:relative tw:size-8 tw:p-0 tw:text-center', base.day),
        today: cn('tw:font-bold tw:text-primary', base.today),
        outside: cn('tw:text-muted-foreground/45', base.outside),
        disabled: cn('tw:opacity-35', base.disabled),
        hidden: cn('tw:invisible', base.hidden),
        ...classNames,
      }}
      components={{ Chevron: CalendarChevron, DayButton: CalendarDayButton }}
      {...props}
    />
  )
}

export { Calendar, CalendarDayButton }
