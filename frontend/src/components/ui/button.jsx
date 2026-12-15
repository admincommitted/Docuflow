import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { Slot } from 'radix-ui'
import { Hint } from '@/components/ui/hint'

// raised buttons lift a little on hover and sink back when pressed; flat ones (ghost, link, menu bar) only change colour
const RAISED = ''

const buttonVariants = cva(
  'tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:gap-1.5 tw:rounded-md tw:border tw:text-btn tw:font-semibold tw:whitespace-nowrap tw:filter-none tw:transition-[color,background-color,border-color,box-shadow,transform] tw:duration-150 tw:ease-out tw:outline-none tw:cursor-pointer tw:select-none tw:focus-visible:ring-2 tw:focus-visible:ring-ring/40 tw:focus-visible:ring-offset-1 tw:disabled:pointer-events-none tw:disabled:opacity-55 tw:[&_svg]:pointer-events-none tw:[&_svg]:shrink-0 tw:[&_svg:not([class*=size-])]:size-3.5',
  {
    variants: {
      variant: {
        default: `tw:border-primary tw:bg-primary tw:text-primary-foreground tw:hover:border-primary-dark tw:hover:bg-primary-dark ${RAISED}`,
        outline: `tw:border-border tw:bg-card tw:text-head tw:hover:border-input-hover tw:hover:bg-muted ${RAISED}`,
        success: `tw:border-border tw:bg-card tw:text-success tw:hover:border-success/50 tw:hover:bg-success/5 ${RAISED}`,
        danger: `tw:border-destructive tw:bg-destructive tw:text-white tw:hover:border-destructive/90 tw:hover:bg-destructive/90 ${RAISED}`,
        destructive: `tw:border-destructive/30 tw:bg-card tw:text-destructive tw:hover:border-destructive/60 tw:hover:bg-destructive/5 ${RAISED}`,
        warning: `tw:border-border tw:bg-card tw:text-warning tw:hover:border-warning/50 tw:hover:bg-warning/5 ${RAISED}`,
        secondary: `tw:border-border tw:bg-secondary tw:text-secondary-foreground tw:hover:bg-accent ${RAISED}`,
        ghost: 'tw:border-transparent tw:bg-transparent tw:text-head tw:hover:bg-muted',
        link: 'tw:border-transparent tw:bg-transparent tw:px-0 tw:text-primary tw:underline-offset-2 tw:hover:underline tw:active:scale-100',
        header:
          'tw:border-transparent tw:bg-transparent tw:text-white tw:hover:bg-white/20 tw:focus-visible:ring-white/50 tw:focus-visible:ring-offset-0 tw:data-[state=open]:bg-white/20',
      },
      size: {
        default: 'tw:h-7 tw:px-2.5',
        sm: 'tw:h-6 tw:px-2',
        lg: 'tw:h-8 tw:px-3.5 tw:text-[13px]',
        icon: 'tw:size-7 tw:p-0',
        'icon-sm': 'tw:size-6 tw:p-0',
        block:
          'tw:h-auto tw:w-full tw:justify-start tw:px-2.5 tw:py-2 tw:text-left tw:text-entry tw:font-normal tw:whitespace-normal tw:hover:translate-y-0 tw:active:scale-100',
      },
    },
    defaultVariants: {
      variant: 'outline',
      size: 'default',
    },
  },
)

/** disabledHint: shown on hover while the button is disabled, to say why and what to do. */
function Button({
  className,
  variant = 'outline',
  size = 'default',
  asChild = false,
  type = 'button',
  disabledHint,
  ...props
}) {
  const Comp = asChild ? Slot.Root : 'button'
  const button = (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
  if (!props.disabled || !disabledHint) return button
  // a disabled button gets no mouse events, so the hint sits on a wrapper
  return (
    <Hint text={disabledHint}>
      <span className="tw:inline-flex tw:cursor-not-allowed" tabIndex={0}>
        {button}
      </span>
    </Hint>
  )
}

export { Button, buttonVariants }
