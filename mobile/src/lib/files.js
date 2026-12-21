import { Platform } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import * as DocumentPicker from 'expo-document-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as Print from 'expo-print'

// every photo is made smaller once, here, before it is sent: 1600 px wide is enough to read small print, and JPEG at
// 60 % keeps it sharp while a 3–5 MB camera photo becomes ~200–400 KB (fast on mobile data, small on the server).
// The pickers hand over the full photo (quality 1) so it is not compressed twice.
const PAGE_WIDTH_PX = 1600
const JPEG_QUALITY = 0.6
const PICK_QUALITY = 1
// A4 in PDF points
const A4 = { width: 595, height: 842 }
export const MAX_PAGES = 20

export const isPdf = (asset) => String(asset?.mimeType || asset?.name || asset?.uri || '').toLowerCase().includes('pdf')

/**
 * Files from the camera (one photo a tap, so a document is shot page by page), the gallery or the phone's files
 * (several at once). Answers a list (empty when the user cancelled); throws a plain message when it cannot.
 */
export async function pickFiles(source, { many = true } = {}) {
  try {
    let result
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync()
      if (!permission.granted) throw new Error('Allow the camera for Ubiq 360 in the phone settings.')
      result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: PICK_QUALITY })
    } else if (source === 'photos') {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: PICK_QUALITY,
        allowsMultipleSelection: many,
        selectionLimit: many ? MAX_PAGES : 1,
        orderedSelection: true,
      })
    } else {
      result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
        multiple: many,
      })
    }
    return result.canceled ? [] : (result.assets ?? [])
  } catch (error) {
    if (error.message?.startsWith('Allow')) throw error
    throw new Error('The file could not be picked. Please try again.', { cause: error })
  }
}

/** A photo made smaller (1600 px wide at most, JPEG 60 %); with base64 for a page of the PDF. */
async function compressed(asset, base64 = false) {
  const context = ImageManipulator.manipulate(asset.uri)
  if (!asset.width || asset.width > PAGE_WIDTH_PX) context.resize({ width: PAGE_WIDTH_PX })
  const image = await context.renderAsync()
  return image.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64 })
}

const pageOf = async (asset) => (await compressed(asset, true)).base64

/** Photos in order, one A4 page each, as one PDF file on the phone. */
async function photosToPdf(assets) {
  const pages = []
  for (const asset of assets) pages.push(await pageOf(asset)) // one at a time: keeps memory low on older phones
  const html = `<html><head><style>
    @page { margin: 0; size: A4; }
    body { margin: 0; }
    .page { width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; page-break-after: always; }
    .page:last-child { page-break-after: auto; }
    img { max-width: 100%; max-height: 100%; object-fit: contain; }
  </style></head><body>${pages.map((data) => `<div class="page"><img src="data:image/jpeg;base64,${data}" /></div>`).join('')}</body></html>`
  const { uri } = await Print.printToFileAsync({ html, ...A4, margins: { left: 0, top: 0, right: 0, bottom: 0 } })
  return { uri, name: 'scan.pdf', mimeType: 'application/pdf' }
}

/**
 * The one file the server takes: a PDF as it is, one photo made smaller, several photos joined into one PDF (a scan).
 * Answers null for an empty list. The web preview sends its file as picked.
 */
export async function oneFileOf(files, { pdf = false } = {}) {
  if (!files?.length) return null
  const [first] = files
  if (Platform.OS === 'web' || (files.length === 1 && isPdf(first))) return first
  try {
    // pdf: the server takes only a PDF (a bill), so even one photo becomes a one-page PDF
    if (files.length === 1 && !pdf) {
      const photo = await compressed(first)
      return { uri: photo.uri, name: 'photo.jpg', mimeType: 'image/jpeg' }
    }
    return await photosToPdf(files)
  } catch (error) {
    const what = files.length === 1 ? 'The photo could not be made ready' : 'The photos could not be joined into a PDF'
    throw new Error(`${what}. Please try again.`, { cause: error })
  }
}

/**
 * Each photo made smaller on its own and kept as its own file (Warehouse condition photos, supporting docs);
 * PDFs and the web preview's files go as picked.
 */
export async function compressPhotos(files) {
  if (Platform.OS === 'web') return files
  const out = []
  for (const file of files) {
    if (isPdf(file)) {
      out.push(file)
      continue
    }
    try {
      const photo = await compressed(file)
      out.push({ uri: photo.uri, name: 'photo.jpg', mimeType: 'image/jpeg' })
    } catch (error) {
      throw new Error('A photo could not be made ready. Please try again.', { cause: error })
    }
  }
  return out
}

/** Adds a file to a form under `field`, named `baseName.pdf` / `.jpg` (web sends the real File). */
export function appendFile(form, field, asset, baseName) {
  const name = `${baseName}.${isPdf(asset) ? 'pdf' : 'jpg'}`.replace(/[^\w. -]+/g, '_')
  if (Platform.OS === 'web' && asset.file) form.append(field, asset.file, name)
  else form.append(field, { uri: asset.uri, name, type: isPdf(asset) ? 'application/pdf' : 'image/jpeg' })
}
