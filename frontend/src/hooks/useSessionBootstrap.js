import { useEffect, useRef, useState } from 'react'
import { fetchSession } from '@/services/authApi'
import { fetchAppearance } from '@/services/settingsApi'
import { useAppearanceStore, useAuthStore } from '@/store'

/**
 * After a reload: asks the server who the token belongs to (pages may have changed) and loads the user's saved
 * appearance. Returns true once that is done (or there is no token).
 */
export function useSessionBootstrap() {
  const signedIn = useAuthStore((state) => Boolean(state.token))
  const [ready, setReady] = useState(!signedIn)
  // once per sign-in: a token renewed later (useSessionWatch) must not show the loader again
  const loaded = useRef(false)

  useEffect(() => {
    if (!signedIn) loaded.current = false
    if (!signedIn || loaded.current) {
      setReady(true)
      return
    }
    loaded.current = true

    async function load() {
      try {
        const [session, appearance] = await Promise.all([fetchSession(), fetchAppearance()])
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
  }, [signedIn])

  return ready
}
