import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { tokenExpired } from '@/utils/session'

/** The signed-in user: the JWT, the user the server answered with, and the pages they may open. */
export const useAuthStore = create(
  persist(
    (set) => ({
      token: null,
      user: null,
      pages: [],
      setSession: ({ token, user, pages }) => set((state) => ({ token: token ?? state.token, user, pages })),
      logout: () => set({ token: null, user: null, pages: [] }),
    }),
    {
      name: 'docuflow-session',
      // a session kept from earlier whose time is over is dropped before the first page draws: straight to login
      onRehydrateStorage: () => (state) => {
        if (state?.token && tokenExpired(state.token)) state.logout()
      },
    },
  ),
)

export const selectIsLoggedIn = (state) => Boolean(state.token)
export const selectCanOpen = (page) => (state) => state.pages.includes(page)
