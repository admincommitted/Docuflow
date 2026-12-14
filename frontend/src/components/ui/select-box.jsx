import { useRef } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { focusFromPopup, popupWants } from '@/components/ui/flag-input'

const NONE = '__none__'

function SelectBox({
  options = [],
  value,
  onValueChange,
  placeholder = 'Select...',
  clearable = false,
  clearLabel = '(none)',
  name,
  id,
  required,
  disabled,
  className,
  contentClassName,
  size,
  onKeyDown,
  onFocus,
  onPointerDown,
  // a list with a details window: picking a value popupOn accepts opens it (the screen does that in onValueChange);
  // while the list says such a value, Tab out of it opens the window once, as on the Y/N boxes (flag-input.jsx).
  // Coming back to the list (a click, Tab / Shift+Tab into it) lets Tab open it again.
  onPopup,
  popupOn = 'Y',
}) {
  const v = value == null || value === '' ? undefined : String(value)
  const shown = useRef(false)
  const change = (picked) => {
    const next = picked === NONE ? '' : picked
    if (onPopup) shown.current = popupWants(next, popupOn)
    onValueChange?.(next)
  }
  const keyDown = (event) => {
    const tab = event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey
    if (onPopup && tab && !shown.current && popupWants(v, popupOn)) {
      event.preventDefault()
      shown.current = true
      onPopup(String(v).toUpperCase())
    }
    onKeyDown?.(event)
  }
  const focus = (event) => {
    // the cursor a closing window or the closing list gives back is not the user coming back
    if (onPopup && !(focusFromPopup(event) || event.relatedTarget?.closest?.('[role="listbox"]'))) shown.current = false
    onFocus?.(event)
  }
  const pointerDown = (event) => {
    if (onPopup) shown.current = false
    onPointerDown?.(event)
  }
  return (
    <Select value={v ?? ''} onValueChange={change} name={name} disabled={disabled}>
      <SelectTrigger
        id={id}
        required={required}
        className={className}
        size={size}
        onKeyDown={keyDown}
        onFocus={focus}
        onPointerDown={pointerDown}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className={contentClassName}>
        {clearable && (
          <SelectItem value={NONE} className="tw:italic tw:text-muted-foreground">
            {clearLabel}
          </SelectItem>
        )}
        {options.map((o) => {
          const val = String(typeof o === 'object' ? o.value : o)
          const label = typeof o === 'object' ? (o.label ?? o.value) : o
          return (
            <SelectItem key={val} value={val}>
              {label}
            </SelectItem>
          )
        })}
      </SelectContent>
    </Select>
  )
}

export { SelectBox }
