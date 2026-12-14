import { create } from 'zustand'
import { persist } from 'zustand/middleware'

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
    { name: 'docuflow-session' },
  ),
)

export const selectIsLoggedIn = (state) => Boolean(state.token)
export const selectCanOpen = (page) => (state) => state.pages.includes(page)
