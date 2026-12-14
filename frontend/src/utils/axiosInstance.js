import axios from 'axios'
import { useAuthStore } from '@/store/authStore'

const READ_TIMEOUT_MS = 120000

/** The one HTTP client of the app: baseURL /api, the JWT on every call, a 401 ends the session. */
export function createAxiosInstance(baseURL = import.meta.env.VITE_API_BASE_URL || '/api') {
  const instance = axios.create({ baseURL })

  instance.interceptors.request.use((config) => {
    const { token } = useAuthStore.getState()
    if (token) config.headers.Authorization = `Bearer ${token}`
    if (String(config.method || 'get').toLowerCase() === 'get' && !config.timeout) config.timeout = READ_TIMEOUT_MS
    return config
  })

  instance.interceptors.response.use(
    (response) => response,
    (error) => {
      const isLoginCall = error.config?.url?.startsWith('/auth/login')
      if (error.response?.status === 401 && !isLoginCall) {
        useAuthStore.getState().logout()
        if (window.location.pathname !== '/login') window.location.assign('/login')
      }
      return Promise.reject(error)
    },
  )

  return instance
}

const axiosInstance = createAxiosInstance()

/** The server's own message ({ error } / { message }) when it sent one, else the network text. */
export const errorMessage = (error) =>
  error.response?.data?.error ||
  error.response?.data?.message ||
  (error.code === 'ECONNABORTED' ? 'The server did not answer in time - please try again' : error.message)

export default axiosInstance
