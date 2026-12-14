import { useEffect, useRef } from 'react'
import { notify } from '@/components/ui/notify'
import { useShallow } from 'zustand/react/shallow'
import { saveAppearance } from '@/services/settingsApi'
import { selectAppearance, useAppearanceStore, useAuthStore } from '@/store'
import { errorMessage } from '@/utils/axiosInstance'

const SAVE_DELAY_MS = 700

/** Saves the appearance to the server a moment after the user stops changing it (one call for a slider drag). */
export function useAppearanceAutosave() {
  const token = useAuthStore((state) => state.token)
  const appearance = useAppearanceStore(useShallow(selectAppearance))
  const lastSaved = useRef(null)

  useEffect(() => {
    if (!token) return undefined
    const serialized = JSON.stringify(appearance)
    if (lastSaved.current === null) {
      lastSaved.current = serialized
      return undefined
    }
    if (serialized === lastSaved.current) return undefined

    const timer = setTimeout(async () => {
      try {
        await saveAppearance(appearance)
        lastSaved.current = serialized
        // a small 'saved' note on the settings page only (not for the sidebar / theme buttons in the frame); the same
        // id makes quick changes update one card instead of stacking many
        if (window.location.pathname.startsWith('/profile')) {
          notify.success('Appearance saved', {
            id: 'appearance-saved',
            description: 'Saved to your account, used on every device',
          })
        }
      } catch (error) {
        notify.error('Settings not saved', { description: errorMessage(error) })
      }
    }, SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [token, appearance])
}
