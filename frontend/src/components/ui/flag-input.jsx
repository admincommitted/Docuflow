import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'

// A Y/N box that has a details window (popup): while it says Y (popupOn: the letter that opens it, N for a few),
// Tab out of it (or Enter) opens the window at once - no stop on the ⓘ button beside it. Once the window was shown
// for this Y (typed Y opened it, or Tab did), the next Tab moves on to the next box as usual, so closing the window
// and pressing Tab does not open it again. When the user comes back to the box (a click, Tab or Shift+Tab
// into it), Tab opens the window again.
const SHOWN = 'popupShown'
// set by a closing window (components/ui/modal.jsx) on the box it gives the cursor back to
const RETURNED = 'popupReturn'

// popupOn: the letter / word that opens the window, a list of them, or a test (value) => true
const says = (text, popupOn) => {
  const value = String(text || '')
    .trim()
    .toUpperCase()
  if (typeof popupOn === 'function') return Boolean(value) && popupOn(value)
  if (Array.isArray(popupOn)) return popupOn.includes(value)
  return value === popupOn
}

/** The box's onChange part: a Y typed into the box opened the window (the screen does that), a N clears the mark. */
function notePopupFlag(box, value = box.value, popupOn = 'Y') {
  if (says(value, popupOn)) box.dataset[SHOWN] = '1'
  else delete box.dataset[SHOWN]
}

/**
 * The box's onKeyDown part: Tab / Enter on a Y opens the window. value: what the box says now (a list box that has
 * just put a picked option in passes it, the box itself still shows the old text). onlyTab: Enter does not open it.
 */
function openPopupOnTab(event, onPopup, popupOn = 'Y', { value = event.currentTarget.value, onlyTab = false } = {}) {
  const box = event.currentTarget
  const tab = event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey
  if (!tab && (onlyTab || event.key !== 'Enter')) return
  if (!says(value, popupOn)) return
  if (tab && box.dataset[SHOWN]) return
  event.preventDefault()
  box.dataset[SHOWN] = '1'
  onPopup(
    String(value || '')
      .trim()
      .toUpperCase(),
  )
}

/**
 * The box's onFocus / onMouseDown part: the user came back to the box, so Tab may open the window again. The cursor a
 * closing window gives back keeps the mark (Tab then moves on).
 */
function rearmPopupFlag(event) {
  const box = event.currentTarget
  if (event.type === 'focus' && box.dataset[RETURNED]) {
    delete box.dataset[RETURNED]
    return
  }
  delete box.dataset[SHOWN]
}

/** For a box / switch that keeps the mark itself (a ref): true when this focus is the cursor a closing window gave back. */
function focusFromPopup(event) {
  const element = event.currentTarget
  if (!element.dataset[RETURNED]) return false
  delete element.dataset[RETURNED]
  return true
}

function FlagInput({
  allowed = 'YN',
  value,
  onValueChange,
  onChange,
  onKeyDown,
  onFocus,
  onMouseDown,
  onPopup,
  popupOn = 'Y',
  className,
  placeholder,
  ...props
}) {
  const ok = String(allowed).toUpperCase()
  const pick = (text) => {
    const letters = String(text || '')
      .toUpperCase()
      .split('')
      .filter((ch) => ok.includes(ch))
    return letters.length ? letters[letters.length - 1] : ''
  }

  return (
    <Input
      data-allow-text=""
      autoComplete="off"
      maxLength={2}
      value={value ?? ''}
      placeholder={placeholder ?? ok.split('').join('/')}
      title={props.title ?? `Type ${ok.split('').join(', ')}`}
      onFocus={(e) => {
        e.target.select()
        if (onPopup) rearmPopupFlag(e)
        onFocus?.(e)
      }}
      onMouseDown={(e) => {
        if (onPopup) rearmPopupFlag(e)
        onMouseDown?.(e)
      }}
      onKeyDown={(e) => {
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !ok.includes(e.key.toUpperCase()))
          e.preventDefault()
        if (onPopup) openPopupOnTab(e, onPopup, popupOn)
        onKeyDown?.(e)
      }}
      onChange={(e) => {
        const v = pick(e.target.value)
        onValueChange?.(v)
        if (onChange) {
          e.target.value = v
          onChange(e)
        }
        if (onPopup) notePopupFlag(e.target, v, popupOn)
      }}
      className={cn('tw:w-10 tw:px-0 tw:text-center tw:font-semibold tw:uppercase', className)}
      {...props}
    />
  )
}

export { FlagInput, focusFromPopup, notePopupFlag, openPopupOnTab, says as popupWants, rearmPopupFlag }
