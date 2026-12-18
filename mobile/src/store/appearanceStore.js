import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DEFAULT_APPEARANCE } from '../theme/options'

/** Theme, colour, font and text size; kept on the phone and on the server, so the web app shows the same choice. */
export const useAppearanceStore = create(
  persist(
    (set) => ({
      ...DEFAULT_APPEARANCE,
      setAppearance: (changes) => set(changes),
    }),
    {
      name: 'docuflow-appearance',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ themeMode, colorTheme, fontFamily, fontSize, sidebarCollapsed }) => ({
        themeMode,
        colorTheme,
        fontFamily,
        fontSize,
        sidebarCollapsed,
      }),
    },
  ),
)

export const appearanceOf = ({ themeMode, colorTheme, fontFamily, fontSize, sidebarCollapsed }) => ({
  themeMode,
  colorTheme,
  fontFamily,
  fontSize,
  sidebarCollapsed,
})
