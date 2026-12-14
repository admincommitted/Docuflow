import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_APPEARANCE } from '@/theme/appearanceOptions'
import { applyAppearance } from '@/theme/applyAppearance'

/**
 * The signed-in user's appearance (font, colour theme, size, dark / light, sidebar). Kept in localStorage so the page
 * opens in the right look at once; the server copy (df_user_settings) is loaded after login and saved on change.
 */
export const useAppearanceStore = create(
  persist(
    (set, get) => ({
      ...DEFAULT_APPEARANCE,
      setAppearance: (changes) => {
        set(changes)
        applyAppearance(get())
      },
      resetAppearance: () => {
        set(DEFAULT_APPEARANCE)
        applyAppearance(DEFAULT_APPEARANCE)
      },
    }),
    {
      name: 'docuflow-appearance',
      onRehydrateStorage: () => (state) => applyAppearance(state || DEFAULT_APPEARANCE),
    },
  ),
)

export const selectAppearance = ({ themeMode, colorTheme, fontFamily, fontSize, sidebarCollapsed }) => ({
  themeMode,
  colorTheme,
  fontFamily,
  fontSize,
  sidebarCollapsed,
})
