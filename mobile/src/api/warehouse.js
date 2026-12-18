import { Platform } from 'react-native'
import { api } from './client'
import { compressPhotos, isPdf } from '../lib/files'

// /api/warehouse, the same calls as the web Warehouse page (frontend/src/pages/Warehouse/warehouseApi.js)

export const SUPPLY_MODES = ['Air Import', 'Sea Import', 'Air Export', 'Sea Export']
export const OWN_VEHICLE = 'Own Vehicle'
export const TRANSPORTER = 'Transporter'
export const SELF_TRANSPORTER = 'Committed {Self}'
// the server takes at most 10 photos a time
export const MAX_PHOTOS = 10
export const ITEMS_PAGE_SIZE = 25

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000
/** now in India time as 'yyyy-MM-dd HH:mm' */
export const nowIst = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ')

/** an empty transport part; Own Vehicle with the company as transporter, like the web */
export const emptyTransport = () => ({
  transportMode: OWN_VEHICLE,
  transporterName: SELF_TRANSPORTER,
  vehicleNo: '',
  driverName: '',
  driverMob: '',
  boxes: '',
  description: '',
  remark: '',
})

/** what is still missing in the transport part, as plain words (empty list = fine) */
export function transportMissing(values) {
  const digits = String(values.driverMob || '').replace(/\D/g, '')
  return [
    [!values.supplyMode, 'Sub type'],
    [!values.transporterName.trim(), 'Transporter name'],
    [!values.vehicleNo.trim(), 'Vehicle no'],
    [!values.driverName.trim(), 'Driver name'],
    [digits.length < 10, 'Driver mobile (10 digits)'],
    [!/^\d+$/.test(values.boxes.trim()) || Number(values.boxes) < 1, 'No. of boxes'],
  ]
    .filter(([wrong]) => wrong)
    .map(([, what]) => what)
}

const transportFields = (values) => ({
  supplyMode: values.supplyMode,
  modeTransport: values.transportMode,
  transporterName: values.transporterName.trim(),
  vehicleNo: values.vehicleNo.trim().toUpperCase(),
  driverName: values.driverName.trim(),
  driverMob: values.driverMob.trim(),
  nosBox: values.boxes.trim(),
  description: values.description.trim(),
  remark: values.remark.trim(),
})

/** the fields as multipart fields (empty ones left out) and each photo, made smaller first, as "files" */
async function multipart(fields, photos) {
  const form = new FormData()
  Object.entries(fields).forEach(([name, value]) => {
    if (value !== '' && value != null) form.append(name, String(value))
  })
  const ready = await compressPhotos(photos)
  ready.forEach((file, index) => {
    // the server adds the time and IN / OUT to the name itself
    const name = `Photo ${index + 1}.${isPdf(file) ? 'pdf' : 'jpg'}`
    if (Platform.OS === 'web' && file.file) form.append('files', file.file, name)
    else form.append('files', { uri: file.uri, name, type: isPdf(file) ? 'application/pdf' : 'image/jpeg' })
  })
  return form
}

const SEND = { timeout: 180000 }
// the report needs dates; a search looks through every year (2000 to today) so it finds the exact entry
export const EVER_FROM = '2000-01-01'
export const reportParams = ({ from, to, type, search }) => ({
  from: search ? EVER_FROM : from,
  to: search ? nowIst().slice(0, 10) : to,
  type: type || 'All',
  search: search || undefined,
})

export const warehouseApi = {
  /** BE / SB no + date (yyyy-MM-dd) -> the shipment and its open entry; null when there is none */
  shipment: (beNo, beDate) =>
    api
      .get('/warehouse/shipment', { params: { beNo, beDate } })
      .then((answer) => answer.data)
      .catch((error) => {
        if (error.status === 404) return null
        throw error
      }),
  vehicles: () => api.get('/warehouse/vehicles').then((answer) => answer.data),
  /** shipmentId: from shipment(); without it the entry is Manual (no BE / SB yet) */
  stockIn: async (shipmentId, values, photos) => {
    const fields = {
      ...transportFields(values),
      consigneeShipper: values.consignee.trim(),
      agentName: values.agent.trim(),
      inDateTime: values.dateTime,
      ...(shipmentId ? { shipmentId } : {}),
    }
    const form = await multipart(fields, photos)
    return api.post(shipmentId ? '/warehouse/stock-in' : '/warehouse/manual-stock-in', form, SEND)
  },
  /** in-date range only without a search: a search finds the entry whatever its date */
  items: ({ search, from, to }, page) =>
    api
      .get('/warehouse/items', {
        params: { search: search || undefined, from: search ? undefined : from || undefined, to: search ? undefined : to || undefined, page, pageSize: ITEMS_PAGE_SIZE },
      })
      .then((answer) => answer.data),
  report: (filters, page) =>
    api.get('/warehouse/report', { params: { ...reportParams(filters), page, pageSize: ITEMS_PAGE_SIZE } }).then((answer) => answer.data),
  item: (id) => api.get(`/warehouse/items/${id}`).then((answer) => answer.data),
  stockOut: async (id, values, photos) => {
    const form = await multipart({ ...transportFields(values), outDateTime: values.dateTime }, photos)
    return api.post(`/warehouse/items/${id}/stock-out`, form, SEND)
  },
}

/** the path (after /api) that sends one stored photo / PDF */
export const warehouseFilePath = (path) => `/warehouse/files?path=${encodeURIComponent(path)}`

export const vehiclesQuery = { queryKey: ['warehouse', 'vehicles'], queryFn: warehouseApi.vehicles, staleTime: 60 * 60 * 1000 }
export const itemQuery = (id) => ({
  queryKey: ['warehouse', 'item', String(id)],
  queryFn: () => warehouseApi.item(id),
  staleTime: 30 * 1000,
})
