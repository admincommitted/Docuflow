import { errorMessage } from './axiosInstance'

const REVOKE_AFTER_MS = 60000

/** Saves a Blob as a file. */
export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS)
}

function openInTab(blob) {
  const url = URL.createObjectURL(blob)
  const tab = window.open(url, '_blank')
  if (!tab) window.location.assign(url)
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS)
}

const mimeOf = (blob) =>
  String(blob?.type || '')
    .split(';')[0]
    .trim()
    .toLowerCase()

// a blob: URL runs with the app's origin, so only types that cannot run script open in a tab (svg can)
const isViewable = (type) => type === 'application/pdf' || (type.startsWith('image/') && type !== 'image/svg+xml')

const EXTENSION = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/msword': '.doc',
}

/**
 * Opens an uploaded file (behind login) in a new tab. The file is loaded first and the tab opens only when it
 * arrived, so a missing file shows just the error, with no tab flashing open and shut. The browser still counts the
 * click as the user's for a few seconds, so the tab is not blocked; if it is, the file opens in this tab.
 * Only a PDF or an image opens; any other file is saved as fileName instead.
 */
export async function openBlobInNewTab(loadBlob, fileName = 'file') {
  const blob = await loadBlob()
  const type = mimeOf(blob)
  if (isViewable(type)) return openInTab(blob)
  const extension = EXTENSION[type] || ''
  saveBlob(blob, extension && !fileName.toLowerCase().endsWith(extension) ? `${fileName}${extension}` : fileName)
}

/** Opens a page the app itself builds (print pages, rate card, proforma: HTML or PDF) in a new tab. */
export async function openPrintPage(loadBlob) {
  const blob = await loadBlob()
  const type = mimeOf(blob)
  if (type === 'text/html' || isViewable(type)) return openInTab(blob)
  saveBlob(blob, 'page')
}

/** errorMessage for calls made with responseType 'blob' (the JSON error then arrives as a Blob). */
export async function blobErrorMessage(error) {
  const data = error.response?.data
  if (data instanceof Blob) {
    try {
      const json = JSON.parse(await data.text())
      return json.error || json.message || errorMessage(error)
    } catch {
      return errorMessage(error)
    }
  }
  return errorMessage(error)
}

const csvCell = (value) => {
  const text = value == null ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Downloads rows as a CSV file that Excel opens directly. columns: [{ header, value: (row) => any }] */
export function exportCsv(fileName, columns, rows) {
  const lines = [columns.map((column) => csvCell(column.header)).join(',')]
  for (const row of rows) lines.push(columns.map((column) => csvCell(column.value(row))).join(','))
  // the byte-order mark makes Excel read the file as UTF-8
  saveBlob(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), fileName)
}
