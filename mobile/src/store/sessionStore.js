import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { secureStorage } from './secureStorage'

/** The signed-in user: token, user and the pages they may open (same as the web app's session). */
export const useSessionStore = create(
  persist(
    (set) => ({
      token: null,
      user: null,
      pages: [],
      hydrated: false,
      setSession: ({ token, user, pages }) => set({ token, user, pages: pages ?? [] }),
      clearSession: () => set({ token: null, user: null, pages: [] }),
    }),
    {
      name: 'docuflow-session',
      storage: createJSONStorage(() => secureStorage),
      partialize: ({ token, user, pages }) => ({ token, user, pages }),
      // on the web preview the login is read at once, before the store exists, so mark it a moment later
      onRehydrateStorage: () => () => queueMicrotask(() => useSessionStore.setState({ hydrated: true })),
    },
  ),
)

export const canOpen = (pages, ...keys) => keys.some((key) => pages.includes(key))
