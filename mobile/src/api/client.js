import axios from 'axios'
import { useSessionStore } from '../store/sessionStore'
import { tokenExpired } from '../store/token'

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '')

export const api = axios.create({ baseURL: `${API_URL}/api`, timeout: 30000 })

api.interceptors.request.use((config) => {
  const { token } = useSessionStore.getState()
  // the month ran out while the app was open: back to the login page, and this call never goes out
  if (token && tokenExpired(token)) {
    useSessionStore.getState().clearSession()
    return new Promise(() => {})
  }
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

const NO_CONNECTION = 'Ubiq 360 could not be reached. Check the internet on the phone and try again.'

// answers come as { success, data, message }; errors as plain words the user can act on
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error.response?.status
    // the server no longer takes the session: back to login quietly, no error box on the way out
    if (status === 401 && useSessionStore.getState().token) {
      useSessionStore.getState().clearSession()
      return new Promise(() => {})
    }
    const message = !error.response
      ? NO_CONNECTION
      : error.response.data?.error || error.response.data?.message || 'Something went wrong. Please try again.'
    return Promise.reject(Object.assign(new Error(message), { status }))
  },
)

export const authApi = {
  // 'mobile': the server gives the phone a month-long session (renewed each time the app opens)
  login: (email, password) => api.post('/auth/login', { email, password, app: 'mobile' }).then((answer) => answer.data),
  me: () => api.get('/auth/me').then((answer) => answer.data),
}

export const settingsApi = {
  appearance: () => api.get('/settings/appearance').then((answer) => answer.data),
  saveAppearance: (appearance) => api.put('/settings/appearance', appearance).then((answer) => answer.data),
}

export const profileApi = {
  get: () => api.get('/profile').then((answer) => answer.data),
}
