import { Platform } from 'react-native'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { api } from '../api/client'
import { openDocument } from '../api/docs'

const queryOf = (params) =>
  Object.entries(params)
    .filter(([, value]) => value !== '' && value != null)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')

/**
 * The server's Excel (the same file the web downloads): on the phone it goes to the share sheet, where the user
 * opens it in Excel / Sheets or sends it on; in the browser it downloads. path is after /api.
 */
export async function downloadExcel(path, params, fileName) {
  const query = queryOf(params)
  const full = query ? `${path}?${query}` : path
  if (Platform.OS !== 'web') return openDocument(full, fileName)
  const blob = await api.get(full, { responseType: 'blob' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  return undefined
}

const cell = (value) => {
  const text = value == null ? '' : String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * Rows already on screen as a CSV file (opens in Excel), like the web Jobs list's Excel button.
 * columns: [{ header, value: (row) => any }]
 */
export async function shareCsv(fileName, columns, rows) {
  // the BOM makes Excel read ₹ and Hindi names right
  const text = `﻿${[columns.map((column) => cell(column.header)).join(','), ...rows.map((row) => columns.map((column) => cell(column.value(row))).join(','))].join('\r\n')}`
  if (Platform.OS === 'web') {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
    link.download = fileName
    link.click()
    return
  }
  const file = new File(Paths.cache, fileName.replace(/[^\w.\- ]+/g, '_'))
  file.create({ overwrite: true })
  await file.write(text)
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.')
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: fileName, UTI: 'public.comma-separated-values-text' })
}
