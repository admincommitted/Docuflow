import axiosInstance from '@/utils/axiosInstance'

// id + name lists for dropdowns, kept for the session (they change rarely)
const cache = new Map()

/** kind: 'clients' | 'users' | 'cargo-types' -> [{ value, label }] for SearchSelect */
export function fetchOptions(kind) {
  if (!cache.has(kind)) {
    const request = (async () => {
      try {
        const { data } = await axiosInstance.get(`/lookups/${kind}`)
        return data.data.map((item) => ({ value: String(item.id), label: item.name }))
      } catch (error) {
        cache.delete(kind)
        throw error
      }
    })()
    cache.set(kind, request)
  }
  return cache.get(kind)
}
