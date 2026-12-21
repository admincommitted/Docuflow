import { useEffect } from 'react'
import { fetchSession } from '@/services/authApi'
import { useAuthStore } from '@/store'
import { clearApiCache } from '@/utils/axiosInstance'
import { tokenEndsAt, tokenExpired } from '@/utils/session'

const LONGEST_TIMER_MS = 2 ** 31 - 1
const HOUR_MS = 60 * 60 * 1000

/**
 * Keeps the open page in step with the login: at the minute the token runs out (or when a tab left open overnight
 * is looked at again) it goes to the login page by itself, instead of failing on the next click. Someone who comes
 * back to the tab with under half the session left gets a fresh token quietly, so a working day is never cut short.
 */
export function useSessionWatch() {
  const token = useAuthStore((state) => state.token)

  useEffect(() => {
    if (!token) return undefined
    const endsAt = tokenEndsAt(token)
    if (!endsAt) return undefined

    const end = () => {
      clearApiCache()
      useAuthStore.getState().logout()
    }
    const check = () => {
      if (document.visibilityState === 'hidden') return
      const current = useAuthStore.getState().token
      if (!current) return
      if (tokenExpired(current)) return end()
      // the web session is a day: past its middle, renew it (a 401 here ends the session in the axios client)
      const left = tokenEndsAt(current) - Date.now()
      if (left < 12 * HOUR_MS && left > 0) {
        fetchSession()
          .then((session) => useAuthStore.getState().setSession(session))
          .catch(() => {})
      }
    }

    // a sleeping laptop stops timers: the tab and window events catch that case
    const timer = setTimeout(end, Math.min(Math.max(endsAt - Date.now() - 5000, 0), LONGEST_TIMER_MS))
    const lastCheck = { at: 0 }
    const onReturn = () => {
      if (Date.now() - lastCheck.at < HOUR_MS / 60) return // at most once a minute
      lastCheck.at = Date.now()
      check()
    }
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
    }
  }, [token])
}
