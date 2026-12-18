import { Platform } from 'react-native'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { api } from './client'
import { useSessionStore } from '../store/sessionStore'

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '')
const rowUrl = (type, id) => `/operations/${type}/${id}`

/** the job's own documents (the web list's c / f / b / g links), in this order */
export const MAIN_DOCS = [
  { kind: 'custom-copy', label: 'Customs copy' },
  { kind: 'first-copy', label: 'First copy' },
  { kind: 'final-copy', label: 'Final BOE / SB' },
  { kind: 'gatepass', label: 'Gatepass' },
]

/**
 * What a new upload is. The server counts a supporting document by its file name (Invoice, Packing list, AWB / BL), so
 * the file is named after the type; the docket has its own upload.
 */
export const UPLOAD_TYPES = [
  { value: 'Invoice', label: 'Invoice' },
  { value: 'Packing list', label: 'Packing list' },
  { value: 'AWB BL', label: 'AWB / BL' },
  { value: 'docket', label: 'Docket' },
  { value: 'Document', label: 'Other' },
]

export const docsApi = {
  list: (type, id) => api.get(`${rowUrl(type, id)}/supporting-docs/list`).then((answer) => answer.data),
}

export const docsQuery = (type, id) => ({
  queryKey: ['docs', type, String(id)],
  queryFn: () => docsApi.list(type, id),
  staleTime: 60 * 1000,
})

/** the path (after /api) of a main document or of one supporting file */
export const mainDocPath = (type, id, kind) => `${rowUrl(type, id)}/documents/${kind}`
export const supportingDocPath = (type, id, docId) => `${rowUrl(type, id)}/supporting-docs/${docId}/file`

const safeFileName = (name) => String(name || 'document').replace(/[^\w.\- ]+/g, '_').slice(-80)

const NOT_FOUND = 'File not found.'

/**
 * Opens a document: on the phone it is downloaded (with the sign-in) and handed to the share sheet, where the user
 * picks a viewer (PDF / photos) or WhatsApp / mail. In the browser it opens in a new tab.
 */
export async function openDocument(path, fileName) {
  if (Platform.OS === 'web') {
    // a blob answer hides the server's words: say it from the status
    const blob = await api.get(path, { responseType: 'blob' }).catch((error) => {
      throw new Error(error.status === 404 ? NOT_FOUND : error.message)
    })
    window.open(URL.createObjectURL(blob), '_blank', 'noopener')
    return
  }
  const { token } = useSessionStore.getState()
  const target = new File(Paths.cache, safeFileName(fileName))
  let file
  try {
    file = await File.downloadFileAsync(`${API_URL}/api${path}`, target, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      idempotent: true,
    })
  } catch (error) {
    const status = Number(String(error?.message || '').match(/\b(4\d\d|5\d\d)\b/)?.[1])
    throw new Error(
      status === 404 ? NOT_FOUND : status ? 'The file could not be opened. Please try again.' : 'Ubiq 360 could not be reached.',
    )
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.')
  await Sharing.shareAsync(file.uri, { dialogTitle: fileName })
}

// "Invoice 17-12-2026 14-05.jpg"
function uploadName(typeValue, asset, index) {
  const stamp = new Date(Date.now() + 330 * 60 * 1000).toISOString()
  const day = `${stamp.slice(8, 10)}-${stamp.slice(5, 7)}-${stamp.slice(0, 4)}`
  const time = `${stamp.slice(11, 13)}-${stamp.slice(14, 16)}`
  const fromName = String(asset.name || asset.fileName || asset.uri || '').match(/\.(\w{1,5})(\?|$)/)?.[1]
  const fromType = String(asset.mimeType || asset.type || '').includes('pdf') ? 'pdf' : null
  const extension = (fromName || fromType || 'jpg').toLowerCase()
  const label = typeValue === 'docket' ? 'Docket File' : typeValue
  return `${label} ${day} ${time}${index ? ` (${index + 1})` : ''}.${extension}`
}

/** assets: from the camera / photo / file picker. typeValue: one of UPLOAD_TYPES. */
export async function uploadDocuments(type, id, typeValue, assets) {
  const form = new FormData()
  assets.forEach((asset, index) => {
    const name = uploadName(typeValue, asset, index)
    const mimeType = asset.mimeType || (name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')
    if (Platform.OS === 'web' && asset.file) form.append('files', asset.file, name)
    else form.append('files', { uri: asset.uri, name, type: mimeType })
  })
  const path = typeValue === 'docket' ? 'docket' : 'supporting-docs'
  // no Content-Type here: axios / the phone add it with the form's boundary
  return api.post(`${rowUrl(type, id)}/${path}`, form, { timeout: 120000 })
}
