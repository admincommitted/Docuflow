import axiosInstance from '@/utils/axiosInstance'

export async function fetchProfile() {
  const { data } = await axiosInstance.get('/profile')
  return data.data
}

export async function changePassword(passwords) {
  const { data } = await axiosInstance.put('/profile/password', passwords)
  return data
}
