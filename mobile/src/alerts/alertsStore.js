import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/**
 * Work waiting for the user, as counts: { expenses, bills, accounts, myPlan } (null = not for this user). Read once
 * when the app opens or comes back; kept on the phone so the bell shows the last number at once on the next start.
 */
export const useAlertsStore = create(
  persist(
    (set) => ({
      userId: null,
      counts: null,
      at: 0,
      setCounts: (userId, counts) => set({ userId, counts, at: Date.now() }),
      reset: () => set({ userId: null, counts: null, at: 0 }),
    }),
    { name: 'docuflow-alerts-v2', storage: createJSONStorage(() => AsyncStorage) },
  ),
)

/** everything waiting, for the bell's red number */
export const totalOf = (counts) => Object.values(counts ?? {}).reduce((sum, value) => sum + (Number(value) || 0), 0)
