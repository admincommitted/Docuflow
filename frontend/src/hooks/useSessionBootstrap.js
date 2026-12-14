import { useEffect, useRef, useState } from 'react'
import { fetchSession } from '@/services/authApi'
import { fetchAppearance } from '@/services/settingsApi'
import { useAppearanceStore, useAuthStore } from '@/store'

/**
 * After a reload: asks the server who the token belongs to (pages may have changed) and loads the user's saved
 * appearance. Returns true once that is done (or there is no token).
 */
export function useSessionBootstrap() {
  const token = useAuthStore((state) => state.token)
  const [ready, setReady] = useState(!token)
  const loadedForToken = useRef(null)

  useEffect(() => {
    if (!token || loadedForToken.current === token) {
      setReady(true)
      return
    }
    loadedForToken.current = token

    async function load() {
      try {
        const [session, appearance] = await Promise.all([fetchSession(), fetchAppearance()])
        // the fresh token must not start this effect again
        if (session.token) loadedForToken.current = session.token
        useAuthStore.getState().setSession(session)
        useAppearanceStore.getState().setAppearance(appearance)
      } catch {
        // a 401 already ended the session in the axios interceptor; other errors keep the stored session
      } finally {
        setReady(true)
      }
    }
    setReady(false)
    load()
  }, [token])

  return ready
}
