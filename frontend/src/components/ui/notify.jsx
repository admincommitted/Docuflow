import { Toaster, toast } from 'sonner'
import { X } from 'lucide-react'

/*
 * The app's toasts (sonner underneath, our own card on top). One call per kind:
 *   notify.success('Password changed', { description: 'Use it next time you sign in' })
 *   notify.error('Not saved', { description: errorMessage(error) })
 *   notify.warning(...)  notify.info(...)
 *   const id = notify.loading('Saving...');  notify.success('Saved', { id })   // the same card turns into the result
 *   notify.promise(savePromise, { loading: 'Saving...', success: 'Saved', error: (e) => errorMessage(e) })
 *   notify(title, { action: { label: 'Undo', onClick } })   // any kind can carry one action button
 */

const DURATION = { success: 3500, info: 4000, warning: 5000, error: 6000, loading: Infinity }

const KINDS = {
  success: { colour: '#16a34a', label: 'Success' },
  error: { colour: '#dc2626', label: 'Error' },
  warning: { colour: '#d97706', label: 'Warning' },
  info: { colour: '#2563eb', label: 'Information' },
  loading: { colour: '#64748b', label: 'Working' },
}

// the icons draw themselves (stroke animation) when the card comes in
function KindIcon({ kind }) {
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.6,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }
  if (kind === 'loading') {
    return (
      <svg viewBox="0 0 24 24" className="tw:size-4 tw:animate-spin" aria-hidden="true">
        <circle cx="12" cy="12" r="9" {...stroke} strokeOpacity="0.25" />
        <path d="M21 12a9 9 0 0 0-9-9" {...stroke} />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className="tw:size-4" aria-hidden="true">
      {kind === 'success' && <path className="toast-draw" pathLength="1" d="M5 12.5l4.5 4.5L19 7.5" {...stroke} />}
      {kind === 'error' && (
        <>
          <path className="toast-draw" pathLength="1" d="M7 7l10 10" {...stroke} />
          <path className="toast-draw toast-draw-late" pathLength="1" d="M17 7L7 17" {...stroke} />
        </>
      )}
      {kind === 'warning' && (
        <>
          <path className="toast-draw" pathLength="1" d="M12 6v8" {...stroke} />
          <path className="toast-draw toast-draw-late" pathLength="1" d="M12 18h.01" {...stroke} strokeWidth="3.2" />
        </>
      )}
      {kind === 'info' && (
        <>
          <path className="toast-draw toast-draw-late" pathLength="1" d="M12 11v7" {...stroke} />
          <path className="toast-draw" pathLength="1" d="M12 6.5h.01" {...stroke} strokeWidth="3.2" />
        </>
      )}
    </svg>
  )
}

function ToastCard({ id, kind, title, description, action, duration }) {
  const { colour, label } = KINDS[kind]
  return (
    <div
      role={kind === 'error' || kind === 'warning' ? 'alert' : 'status'}
      aria-label={label}
      style={{ '--toast-colour': colour }}
      className="tw:group tw:relative tw:flex tw:w-[356px] tw:max-w-[calc(100vw-24px)] tw:items-start tw:gap-2.5 tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card tw:py-2.5 tw:pr-8 tw:pl-3 tw:text-foreground tw:shadow-lg tw:shadow-black/5"
    >
      {/* coloured edge on the left */}
      <span className="tw:absolute tw:inset-y-0 tw:left-0 tw:w-[3px] tw:bg-(--toast-colour)" />
      <span className="toast-pop tw:mt-px tw:flex tw:size-7 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-full tw:bg-[color-mix(in_srgb,var(--toast-colour)_14%,transparent)] tw:text-(--toast-colour)">
        <KindIcon kind={kind} />
      </span>
      <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-0.5 tw:pt-0.5">
        <p className="tw:text-[13px] tw:leading-snug tw:font-semibold">{title}</p>
        {description && (
          <p className="tw:text-[12px] tw:leading-snug tw:break-words tw:text-muted-foreground">{description}</p>
        )}
        {action && (
          <button
            type="button"
            onClick={() => {
              action.onClick?.()
              toast.dismiss(id)
            }}
            className="tw:mt-1 tw:self-start tw:rounded-md tw:border tw:border-(--toast-colour)/40 tw:px-2 tw:py-0.5 tw:text-[12px] tw:font-semibold tw:text-(--toast-colour) tw:transition-colors tw:hover:bg-[color-mix(in_srgb,var(--toast-colour)_10%,transparent)]"
          >
            {action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Close"
        onClick={() => toast.dismiss(id)}
        className="tw:absolute tw:top-2 tw:right-2 tw:rounded tw:p-0.5 tw:text-muted-foreground tw:opacity-60 tw:transition tw:hover:bg-muted tw:hover:text-foreground tw:hover:opacity-100"
      >
        <X className="tw:size-3.5" />
      </button>
      {/* time left: the bar shrinks and stops while the mouse is over the toasts */}
      {Number.isFinite(duration) && (
        <span
          className="toast-progress tw:absolute tw:bottom-0 tw:left-0 tw:h-[2px] tw:w-full tw:origin-left tw:bg-(--toast-colour)/60"
          style={{ animationDuration: `${duration}ms` }}
        />
      )}
    </div>
  )
}

function show(kind, title, options = {}) {
  const { description, action, id, duration = DURATION[kind] } = options
  return toast.custom(
    (toastId) => (
      <ToastCard id={toastId} kind={kind} title={title} description={description} action={action} duration={duration} />
    ),
    { id, duration },
  )
}

const textOf = (value, arg) => (typeof value === 'function' ? value(arg) : value)

export const notify = Object.assign((title, options) => show('info', title, options), {
  success: (title, options) => show('success', title, options),
  error: (title, options) => show('error', title, options),
  warning: (title, options) => show('warning', title, options),
  info: (title, options) => show('info', title, options),
  loading: (title, options) => show('loading', title, options),
  dismiss: (id) => toast.dismiss(id),
  /** one card: "loading" while the promise runs, then success or error. Returns the promise's own result. */
  async promise(promise, { loading, success, error, description }) {
    const id = show('loading', loading, { description })
    try {
      const result = await promise
      show('success', textOf(success, result), { id })
      return result
    } catch (problem) {
      show('error', textOf(error, problem) || 'Something went wrong', { id })
      throw problem
    }
  },
})

/** Put once in App: the toasts come in at the top right and stack (hover spreads them out). */
export function NotifyHost() {
  return <Toaster position="top-right" offset={14} gap={8} visibleToasts={4} toastOptions={{ unstyled: true }} />
}
