import axiosInstance from '@/utils/axiosInstance'

export async function fetchAppearance() {
  const { data } = await axiosInstance.get('/settings/appearance')
  return data.data
}

export async function saveAppearance(appearance) {
  const { data } = await axiosInstance.put('/settings/appearance', appearance)
  return data.data
}
