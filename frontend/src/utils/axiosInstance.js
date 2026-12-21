import axios from 'axios'
import { tokenExpired } from '@/utils/session'
import { useAuthStore } from '@/store/authStore'

const READ_TIMEOUT_MS = 120000
const CACHE_FRESH_MS = 5 * 60 * 1000
const CACHE_STALE_MS = 30 * 60 * 1000
const CACHE_MAX_ENTRIES = 150
export const API_REFRESHED_EVENT = 'docuflow:api-refreshed'

// Read calls are kept so going back to a page shows it at once:
// - up to 5 minutes old: answered from memory, no server call;
// - 5 to 30 minutes old: answered from memory at once, and fetched again quietly; when the answer changed,
//   API_REFRESHED_EVENT tells the page (useApiRefresh) to show the new data;
// - the same call already on its way (a prefetch on hover, React's double mount) is shared, not sent twice.
// Any write (POST / PUT / PATCH / DELETE) empties the cache, so the user's own changes always show; Refresh buttons
// call clearApiCache(). Files (blob), login calls and calls made with { cache: false } are never kept.
const cache = new Map()
const inFlight = new Map()
// bumped by every write: a read that started before a write may carry old data, so it is not kept, nor joined
let generation = 0

/** Forgets every kept read call (Refresh buttons, logout). */
export function clearApiCache() {
  generation += 1
  cache.clear()
  inFlight.clear()
}

function keep(key, response) {
  cache.delete(key)
  cache.set(key, { at: Date.now(), response })
  if (cache.size > CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value)
}

function withCache(adapter, instance) {
  const fetchOnce = (key, config) => {
    if (inFlight.has(key)) return inFlight.get(key)
    const startedIn = generation
    const request = adapter(config)
      .then((response) => {
        if (response.status >= 200 && response.status < 300 && startedIn === generation) keep(key, response)
        return response
      })
      .finally(() => {
        if (inFlight.get(key) === request) inFlight.delete(key)
      })
    inFlight.set(key, request)
    return request
  }

  return async (config) => {
    const method = String(config.method || 'get').toLowerCase()
    // { readOnly: true }: a POST that only reads (estimate): it changes nothing, so the kept reads stay
    if (method !== 'get' && config.readOnly) return adapter(config)
    if (method !== 'get') {
      generation += 1
      cache.clear()
      inFlight.clear()
      try {
        return await adapter(config)
      } finally {
        generation += 1
        cache.clear()
        inFlight.clear()
      }
    }
    const cacheable = config.cache !== false && config.responseType !== 'blob' && !config.url?.startsWith('/auth/')
    if (!cacheable) return adapter(config)
    const key = `${useAuthStore.getState().token || ''} ${instance.getUri(config)}`
    const kept = cache.get(key)
    const age = kept ? Date.now() - kept.at : Infinity
    if (age < CACHE_FRESH_MS) return { ...kept.response, config }
    if (age < CACHE_STALE_MS) {
      if (!inFlight.has(key))
        fetchOnce(key, config)
          .then((fresh) => {
            if (JSON.stringify(fresh.data) !== JSON.stringify(kept.response.data))
              window.dispatchEvent(new CustomEvent(API_REFRESHED_EVENT, { detail: { url: config.url } }))
          })
          .catch(() => {})
      return { ...kept.response, config }
    }
    const response = await fetchOnce(key, config)
    return { ...response, config }
  }
}

/** Ends the session and opens the login page; the promise never settles, so no page shows an error meanwhile. */
function endSession() {
  clearApiCache()
  useAuthStore.getState().logout()
  if (window.location.pathname !== '/login') window.location.assign('/login')
  return new Promise(() => {})
}

/** The one HTTP client of the app: baseURL /api, the JWT on every call, a 401 ends the session. */
export function createAxiosInstance(baseURL = import.meta.env.VITE_API_BASE_URL || '/api') {
  const instance = axios.create({ baseURL })
  instance.defaults.adapter = withCache(axios.getAdapter(axios.defaults.adapter), instance)

  instance.interceptors.request.use((config) => {
    const { token } = useAuthStore.getState()
    // the session ran out while the page was open: to login, and this call never goes out (no error on screen)
    if (token && tokenExpired(token)) return endSession()
    if (token) config.headers.Authorization = `Bearer ${token}`
    if (String(config.method || 'get').toLowerCase() === 'get' && !config.timeout) config.timeout = READ_TIMEOUT_MS
    return config
  })

  instance.interceptors.response.use(
    (response) => response,
    (error) => {
      const isLoginCall = error.config?.url?.startsWith('/auth/login')
      // a session the server no longer takes: to login quietly, without "not loaded" messages on the way out
      if (error.response?.status === 401 && !isLoginCall) return endSession()
      return Promise.reject(error)
    },
  )

  return instance
}

const axiosInstance = createAxiosInstance()

/** Loads a read call into the cache ahead of time (e.g. on hover), so the click finds it ready. Errors are ignored. */
export function prefetchApi(url, params) {
  axiosInstance.get(url, { params }).catch(() => {})
}

/** Props for a button/link: start loading these GETs on hover, focus or touch, so the click shows them at once. */
export function prefetchProps(...urls) {
  const start = () => urls.forEach((url) => prefetchApi(url))
  return { onMouseEnter: start, onFocus: start, onTouchStart: start }
}

/** The server's own message ({ error } / { message }) when it sent one, else the network text. */
export const errorMessage = (error) =>
  error.response?.data?.error ||
  error.response?.data?.message ||
  (error.code === 'ECONNABORTED' ? 'This is taking too long. Please try again.' : error.message)

export default axiosInstance
