import axiosInstance from '@/utils/axiosInstance'

export async function loginRequest(credentials) {
  const { data } = await axiosInstance.post('/auth/login', credentials)
  return data.data
}

export async function fetchSession() {
  const { data } = await axiosInstance.get('/auth/me')
  return data.data
}
