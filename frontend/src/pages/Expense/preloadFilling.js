import { prefetchApi } from '@/utils/axiosInstance'

/** Load the Expense Filling page code and this shipment's data early (on hover/focus), so the click opens at once. */
export function preloadFilling(recordType, id) {
  import('@/pages/Expense/ExpenseFilling').catch(() => {})
  prefetchApi(`/expense/${recordType}/${id}`)
}
