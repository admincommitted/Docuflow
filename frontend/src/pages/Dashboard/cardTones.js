/**
 * Light colour sets for the dashboard cards (each card gets the next one). Full class names are written out so
 * Tailwind finds them. Light mode: pale gradient + coloured border; dark mode: a faint tint on black.
 */
export const CARD_TONES = [
  {
    card: 'tw:border-blue-200 tw:from-blue-50 tw:to-indigo-100/70 tw:dark:border-blue-500/30 tw:dark:from-blue-500/12 tw:dark:to-indigo-500/5',
    icon: 'tw:bg-blue-500 tw:text-white',
    label: 'tw:text-blue-700 tw:dark:text-blue-300',
    ring: 'tw:border-blue-300/50 tw:dark:border-blue-400/15',
  },
  {
    card: 'tw:border-emerald-200 tw:from-emerald-50 tw:to-teal-100/70 tw:dark:border-emerald-500/30 tw:dark:from-emerald-500/12 tw:dark:to-teal-500/5',
    icon: 'tw:bg-emerald-500 tw:text-white',
    label: 'tw:text-emerald-700 tw:dark:text-emerald-300',
    ring: 'tw:border-emerald-300/50 tw:dark:border-emerald-400/15',
  },
  {
    card: 'tw:border-cyan-200 tw:from-cyan-50 tw:to-sky-100/70 tw:dark:border-cyan-500/30 tw:dark:from-cyan-500/12 tw:dark:to-sky-500/5',
    icon: 'tw:bg-cyan-500 tw:text-white',
    label: 'tw:text-cyan-700 tw:dark:text-cyan-300',
    ring: 'tw:border-cyan-300/50 tw:dark:border-cyan-400/15',
  },
  {
    card: 'tw:border-orange-200 tw:from-orange-50 tw:to-amber-100/70 tw:dark:border-orange-500/30 tw:dark:from-orange-500/12 tw:dark:to-amber-500/5',
    icon: 'tw:bg-orange-500 tw:text-white',
    label: 'tw:text-orange-700 tw:dark:text-orange-300',
    ring: 'tw:border-orange-300/50 tw:dark:border-orange-400/15',
  },
  {
    card: 'tw:border-violet-200 tw:from-violet-50 tw:to-purple-100/70 tw:dark:border-violet-500/30 tw:dark:from-violet-500/12 tw:dark:to-purple-500/5',
    icon: 'tw:bg-violet-500 tw:text-white',
    label: 'tw:text-violet-700 tw:dark:text-violet-300',
    ring: 'tw:border-violet-300/50 tw:dark:border-violet-400/15',
  },
  {
    card: 'tw:border-rose-200 tw:from-rose-50 tw:to-pink-100/70 tw:dark:border-rose-500/30 tw:dark:from-rose-500/12 tw:dark:to-pink-500/5',
    icon: 'tw:bg-rose-500 tw:text-white',
    label: 'tw:text-rose-700 tw:dark:text-rose-300',
    ring: 'tw:border-rose-300/50 tw:dark:border-rose-400/15',
  },
  {
    card: 'tw:border-teal-200 tw:from-teal-50 tw:to-emerald-100/70 tw:dark:border-teal-500/30 tw:dark:from-teal-500/12 tw:dark:to-emerald-500/5',
    icon: 'tw:bg-teal-500 tw:text-white',
    label: 'tw:text-teal-700 tw:dark:text-teal-300',
    ring: 'tw:border-teal-300/50 tw:dark:border-teal-400/15',
  },
  {
    card: 'tw:border-amber-200 tw:from-amber-50 tw:to-yellow-100/70 tw:dark:border-amber-500/30 tw:dark:from-amber-500/12 tw:dark:to-yellow-500/5',
    icon: 'tw:bg-amber-500 tw:text-white',
    label: 'tw:text-amber-700 tw:dark:text-amber-300',
    ring: 'tw:border-amber-300/50 tw:dark:border-amber-400/15',
  },
]
