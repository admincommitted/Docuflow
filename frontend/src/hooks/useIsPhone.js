import { useSyncExternalStore } from 'react'

// the same width as the md: breakpoint; print keeps the computer layout
const media = window.matchMedia('screen and (max-width: 767.98px)')

const subscribe = (onChange) => {
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** true while the window is as narrow as a phone. */
export const useIsPhone = () => useSyncExternalStore(subscribe, () => media.matches)
