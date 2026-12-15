import axiosInstance from '@/utils/axiosInstance'

const URL = '/masters/quotations'

const params = (filters) =>
  Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value != null))

export async function fetchQuotations(filters) {
  const { data } = await axiosInstance.get(URL, { params: params(filters) })
  return data.data
}

export async function fetchQuotation(id) {
  const { data } = await axiosInstance.get(`${URL}/${id}`)
  return data.data
}

export async function fetchQuotationOptions() {
  const { data } = await axiosInstance.get(`${URL}/options`)
  return data.data
}

/** The rate card page (HTML) as a Blob, to open in a new tab. */
export async function fetchRateCard(id) {
  const { data } = await axiosInstance.get(`${URL}/${id}/print`, { responseType: 'blob' })
  return data
}

export async function saveQuotation(id, body) {
  const { data } = id ? await axiosInstance.put(`${URL}/${id}`, body) : await axiosInstance.post(URL, body)
  return data
}

export async function setQuotationActive(id, active) {
  const { data } = await axiosInstance.patch(`${URL}/${id}/active`, { active })
  return data
}
