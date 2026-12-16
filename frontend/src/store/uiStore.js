import { create } from 'zustand'

/**
 * Layout state that is not saved: the phone menu drawer and the global job search (Ctrl+K). (The collapsed sidebar is
 * part of the appearance settings.)
 */
export const useUiStore = create((set) => ({
  mobileMenuOpen: false,
  setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),
  jobSearchOpen: false,
  setJobSearchOpen: (open) => set({ jobSearchOpen: open }),
}))
