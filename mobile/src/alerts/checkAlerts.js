import { api } from '../api/client'
import { canOpen, useSessionStore } from '../store/sessionStore'
import { useAlertsStore } from './alertsStore'

/** What the bell counts, each from an API the app already uses, and the list a tap opens. */
export const SOURCES = [
  {
    key: 'expenses',
    pages: ['approvals', 'approval-expense'],
    label: (count) => `${count} expense${count === 1 ? '' : 's'} to approve`,
    to: { pathname: '/work-queue', params: { kind: 'expenses', status: 'pending' } },
  },
  {
    key: 'bills',
    pages: ['approvals', 'approval-bill'],
    label: (count) => `${count} bill${count === 1 ? '' : 's'} to approve`,
    to: { pathname: '/work-queue', params: { kind: 'bills', status: 'pending' } },
  },
  {
    key: 'accounts',
    pages: ['account-pay'],
    label: (count) => `${count} job${count === 1 ? '' : 's'} to pay`,
    to: { pathname: '/work-queue', params: { kind: 'accounts', status: 'toPay' } },
  },
  {
    key: 'myPlan',
    pages: ['dsr-plan'],
    label: (count) => `${count} DSR${count === 1 ? '' : 's'} in your plan`,
    to: { pathname: '/dsr', params: { view: 'mine' } },
  },
]

let running = null

/**
 * One look at the counts (two calls at most: the work counts and "my DSR plan"), saved for the bell.
 * A check already on its way is shared. Answers the counts, or the last ones when the server cannot be reached.
 */
export function refreshCounts() {
  running ??= (async () => {
    try {
      if (!useSessionStore.persist.hasHydrated()) await useSessionStore.persist.rehydrate()
      const { token, pages, user } = useSessionStore.getState()
      if (!token) return null
      const wanted = SOURCES.filter((source) => canOpen(pages, ...source.pages))
      if (!wanted.length) {
        useAlertsStore.getState().setCounts(user?.id, {})
        return {}
      }
      const needWork = wanted.some((source) => source.key !== 'myPlan')
      const needPlan = wanted.some((source) => source.key === 'myPlan')
      // each on its own: one that fails does not stop the other
      const [work, plan] = (
        await Promise.allSettled([
          needWork ? api.get('/approvals/counts').then((answer) => answer.data) : null,
          needPlan
            ? api.get('/dsr/open', { params: { page: 1, pageSize: 10, planned: 'mine', searchIn: 'all' } }).then((answer) => answer.data.total)
            : null,
        ])
      ).map((answer) => (answer.status === 'fulfilled' ? answer.value : null))
      const last = useAlertsStore.getState()
      const lastCounts = last.userId === user?.id ? last.counts : null
      const counts = Object.fromEntries(
        wanted.map((source) => [source.key, (source.key === 'myPlan' ? plan : work?.[source.key]) ?? lastCounts?.[source.key] ?? null]),
      )
      useAlertsStore.getState().setCounts(user?.id, counts)
      return counts
    } catch {
      return useAlertsStore.getState().counts // no network: keep the last numbers, quietly
    } finally {
      running = null
    }
  })()
  return running
}
