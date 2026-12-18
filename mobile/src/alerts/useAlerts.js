import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useSessionStore } from '../store/sessionStore'
import { useAlertsStore } from './alertsStore'
import { refreshCounts } from './checkAlerts'

// coming back to the app looks again only if the last look is older than this (switching apps is not a new look)
const MIN_GAP_MS = 2 * 60 * 1000

/**
 * The bell's counts: one look when the app opens (or after sign-in) and when it comes back to the front.
 * No timer and nothing in the background; the Alerts page and pull-down look again on demand.
 */
export function useAlerts() {
  const signedIn = useSessionStore((state) => Boolean(state.token))
  const userId = useSessionStore((state) => state.user?.id)

  useEffect(() => {
    if (!signedIn) return undefined
    refreshCounts()
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - useAlertsStore.getState().at > MIN_GAP_MS) refreshCounts()
    })
    return () => appState.remove()
  }, [signedIn, userId])
}
