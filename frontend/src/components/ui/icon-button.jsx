import { Button } from '@/components/ui/button'
import { Hint } from '@/components/ui/hint'

/** An icon-only button: the label shows as a tooltip and is read out by screen readers. */
function IconButton({ icon: Icon, label, variant = 'ghost', size = 'icon', side, iconClassName, ...props }) {
  return (
    <Hint text={label} side={side}>
      {props.disabled ? (
        // a disabled button gets no mouse events, so the tooltip sits on a wrapper
        <span className="tw:inline-flex tw:cursor-not-allowed" tabIndex={0}>
          <Button variant={variant} size={size} aria-label={label} {...props}>
            <Icon className={iconClassName} />
          </Button>
        </span>
      ) : (
        <Button variant={variant} size={size} aria-label={label} {...props}>
          <Icon className={iconClassName} />
        </Button>
      )}
    </Hint>
  )
}

export { IconButton }
