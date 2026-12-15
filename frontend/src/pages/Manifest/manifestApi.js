import axiosInstance from '@/utils/axiosInstance'

const URL = '/manifests'
const ofMawb = (mawbNo, part) => `${URL}/${encodeURIComponent(mawbNo)}/${part}`

const fileNameOf = (response, fallback) =>
  /filename="?([^";]+)"?/i.exec(response.headers['content-disposition'] || '')?.[1] || fallback

/** -> { rows, total, page, pageSize } */
export async function fetchManifests(params) {
  const { data } = await axiosInstance.get(URL, { params })
  return data.data
}

export async function fetchManifestReport(params) {
  const { data } = await axiosInstance.get(`${URL}/report`, { params, responseType: 'blob' })
  return data
}

/** -> { blob, fileName, summary } (summary: houses saved, new / updated, holds kept, warnings) */
export async function uploadManifest(upsFile, dataFile) {
  const form = new FormData()
  form.append('upsFile', upsFile)
  form.append('dataFile', dataFile)
  const response = await axiosInstance.post(`${URL}/upload`, form, { responseType: 'blob' })
  const summaryText = response.headers['x-manifest-summary']
  return {
    blob: response.data,
    fileName: fileNameOf(response, 'manifest.zip'),
    summary: summaryText ? JSON.parse(decodeURIComponent(summaryText)) : null,
  }
}

export async function fetchHouses(mawbNo) {
  const { data } = await axiosInstance.get(ofMawb(mawbNo, 'houses'), { cache: false })
  return data.data
}

/** level 'master' (every house of the MAWB) or 'house' */
export async function setHold(houseId, level, hold) {
  const { data } = await axiosInstance.patch(`${URL}/houses/${houseId}/hold`, { level, hold })
  return data
}

export async function fetchManifestZip(mawbNo) {
  const response = await axiosInstance.get(ofMawb(mawbNo, 'zip'), { responseType: 'blob' })
  return { blob: response.data, fileName: fileNameOf(response, `${mawbNo}.zip`) }
}

/** kind: 'tp-letter' | 'mawb' | 'tr6' | 'bill/print' -> the print page (HTML) as a Blob */
export async function fetchPrintPage(mawbNo, kind) {
  const { data } = await axiosInstance.get(ofMawb(mawbNo, kind), { responseType: 'blob' })
  return data
}

/** -> { summary, lines: [{ name, basis, quantity, rate, amount }], total, amendments } */
export async function fetchBill(mawbNo) {
  const { data } = await axiosInstance.get(ofMawb(mawbNo, 'bill'), { cache: false })
  return data.data
}
