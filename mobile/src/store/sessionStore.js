import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { secureStorage } from './secureStorage'
import { tokenExpired } from './token'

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
      // a kept session whose month is over is dropped first, so the app opens on the login page, not on errors
      onRehydrateStorage: () => (state) =>
        queueMicrotask(() =>
          useSessionStore.setState(
            state?.token && tokenExpired(state.token)
              ? { token: null, user: null, pages: [], hydrated: true }
              : { hydrated: true },
          ),
        ),
    },
  ),
)

export const canOpen = (pages, ...keys) => keys.some((key) => pages.includes(key))
