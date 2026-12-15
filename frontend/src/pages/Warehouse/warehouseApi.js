import axiosInstance from '@/utils/axiosInstance'

// Every /api/warehouse call of the 4 tabs. The answers go through the small mappers below, so a change of the
// server's field names is fixed here only. Each mapper also reads the old SP / table column names.

const first = (source, ...names) => {
  for (const name of names) {
    const value = source?.[name]
    if (value !== undefined && value !== null && value !== '') return value
  }
  return ''
}

const flag = (value) => value === true || value === 1 || value === '1' || value === 'true'

/** whole days from an in date-time ('yyyy-MM-dd HH:mm[:ss]', IST wall clock) to now */
export function daysSince(dateTime) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateTime || ''))
  if (!match) return null
  const start = new Date(+match[1], +match[2] - 1, +match[3])
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(0, Math.round((today - start) / 86400000))
}

export const mapOpenEntry = (raw) =>
  raw
    ? {
        id: first(raw, 'id'),
        inDateTime: first(raw, 'inDateTime', 'in_DateTime'),
        createdBy: first(raw, 'createdBy', 'created_By'),
      }
    : null

export const mapShipment = (raw) => ({
  emailConfigId: first(raw, 'shipmentId', 'emailConfigId', 'Email_Configuration_Id', 'emailConfigurationId'),
  beNo: first(raw, 'beNo', 'BE_Or_SE_No', 'beOrSENo'),
  beDate: first(raw, 'beDate', 'BE_Or_SE_Date', 'beOrSEDate'),
  recordType: first(raw, 'supplyMode', 'recordType', 'Record_Type'),
  consignee: first(raw, 'consignee', 'consigneeShipper', 'importerExporterName', 'ImporterExporter_Name'),
  agent: first(raw, 'agentName', 'clientName'),
  mawb: first(raw, 'mawbNo', 'MAWB_NO'),
  hawb: first(raw, 'hawbNo', 'HAWB_No'),
  boxes: String(first(raw, 'pkg', 'PKG', 'nosBox')),
  description: first(raw, 'description', 'Description'),
  openEntry: mapOpenEntry(raw?.openEntry),
})

export const mapVehicle = (raw) => ({
  vehicleNo: first(raw, 'vehicleNo', 'VehicleNo'),
  driverName: first(raw, 'driverName', 'DriverName'),
  driverMob: String(first(raw, 'driverMob', 'DriverMob')),
})

/** a Warehouse row (Items list, Report) */
export const mapEntry = (raw) => {
  const inDateTime = first(raw, 'inDateTime', 'in_DateTime')
  const emailConfigId = first(raw, 'shipmentId', 'emailConfigId', 'email_config_id')
  const linkedValue = raw?.isLinked ?? raw?.isUpdated ?? raw?.linked
  return {
    id: first(raw, 'id'),
    emailConfigId,
    beNo: first(raw, 'beNo', 'beOrSENo', 'BE_Or_SE_No'),
    beDate: first(raw, 'beDate', 'BE_Or_SE_Date'),
    supplyType: first(raw, 'supplyType', 'supply_Type'),
    supplyMode: first(raw, 'supplyMode', 'recordType', 'supply_Mode'),
    consignee: first(raw, 'consigneeShipper', 'consignee', 'consignee_shipper'),
    agent: first(raw, 'agentName', 'agent_Name'),
    mawb: first(raw, 'mawbNo', 'MAWB_NO'),
    hawb: first(raw, 'hawbNo', 'HAWB_No'),
    boxes: String(first(raw, 'nosBox')),
    transportMode: first(raw, 'modeTransport', 'mode_Transport'),
    transporterName: first(raw, 'transporterName', 'transporter_Name'),
    vehicleNo: first(raw, 'vehicleNo', 'vehicle_No'),
    driverName: first(raw, 'driverName', 'driver_Name'),
    driverMob: String(first(raw, 'driverMob', 'driver_Mob')),
    inDateTime,
    outDateTime: first(raw, 'outDateTime', 'out_DateTime'),
    description: first(raw, 'description'),
    remark: first(raw, 'remark'),
    createdBy: first(raw, 'createdBy', 'created_By'),
    created: first(raw, 'created'),
    daysIn: raw?.daysIn ?? daysSince(inDateTime),
    // inward rows: isUpdated 0 = manual entry not linked to its BE / SB yet
    linked: linkedValue == null ? Boolean(emailConfigId) : flag(linkedValue),
  }
}

const mapPage = (data) => ({
  rows: (data?.rows || []).map(mapEntry),
  total: Number(data?.total || 0),
  totalBoxes: data?.totalBoxes ?? null,
})

const IN_FILE = /\sIN\s+\d+\s/i

export const mapPhoto = (raw, kind) => {
  const path = first(raw, 'path', 'filePath', 'docsUrl', 'Docs_Url')
  const name = first(raw, 'name', 'fileName', 'docsName', 'Docs_Name') || String(path).split('/').pop()
  return {
    path,
    name,
    kind: (first(raw, 'kind') || kind || (IN_FILE.test(path) ? 'IN' : 'OUT')).toUpperCase(),
    isImage: /\.(jpe?g|png|gif|webp|bmp)$/i.test(name || path),
    isPdf: /\.pdf$/i.test(name || path),
  }
}

/** { in: [...], out: [...] } or [{ kind, ... }] -> { in, out } with duplicates (same path) dropped */
export const mapPhotos = (data) => {
  const all = Array.isArray(data)
    ? data.map((item) => mapPhoto(item))
    : [
        ...(data?.in || []).map((item) => mapPhoto(item, 'IN')),
        ...(data?.out || []).map((item) => mapPhoto(item, 'OUT')),
      ]
  const seen = new Set()
  const unique = all.filter((photo) => photo.path && !seen.has(photo.path) && seen.add(photo.path))
  return { in: unique.filter((photo) => photo.kind === 'IN'), out: unique.filter((photo) => photo.kind === 'OUT') }
}

/** fields as separate multipart fields (empty ones left out) + each file as "files" */
const multipart = (fields, files = []) => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) if (value !== '' && value != null) form.append(name, value)
  for (const file of files) form.append('files', file)
  return form
}

/** the form's datetime-local value ('yyyy-MM-ddTHH:mm') as the server takes it */
const sendDateTime = (value) => (value ? `${value.replace('T', ' ')}:00` : '')

// ---------- calls ----------

/** beDate 'yyyy-MM-dd'. null when no shipment has that BE / SB No + date (404). */
export async function fetchShipment(beNo, beDate) {
  try {
    const { data } = await axiosInstance.get('/warehouse/shipment', { params: { beNo, beDate } })
    return mapShipment(data.data)
  } catch (error) {
    if (error.response?.status === 404) return null
    throw error
  }
}

export async function fetchVehicles() {
  const { data } = await axiosInstance.get('/warehouse/vehicles')
  return (data.data || []).map(mapVehicle)
}

const transportFields = (values) => ({
  supplyMode: values.supplyMode,
  modeTransport: values.transportMode,
  transporterName: values.transporterName.trim(),
  vehicleNo: values.vehicleNo.trim(),
  driverName: values.driverName.trim(),
  driverMob: values.driverMob.trim(),
  nosBox: values.boxes.trim(),
  description: values.description.trim(),
  remark: values.remark.trim(),
})

const stockInFields = (values) => ({
  ...transportFields(values),
  consigneeShipper: values.consignee.trim(),
  agentName: values.agent.trim(),
  inDateTime: sendDateTime(values.inDateTime),
})

/** Stock In against a BE / SB: the server takes the shipment id and reads its BE / SB itself */
export async function stockIn(shipment, beDate, values, files) {
  const fields = { ...stockInFields(values), shipmentId: shipment.emailConfigId }
  const { data } = await axiosInstance.post('/warehouse/stock-in', multipart(fields, files))
  return data.data
}

export async function manualStockIn(values, files) {
  const { data } = await axiosInstance.post('/warehouse/manual-stock-in', multipart(stockInFields(values), files))
  return data.data
}

/** params { search, page, pageSize } */
export async function fetchItems(params) {
  const { data } = await axiosInstance.get('/warehouse/items', { params })
  return mapPage(data.data)
}

export async function linkItem(id, beNo, beDate) {
  const { data } = await axiosInstance.put(`/warehouse/items/${id}/link`, { beNo, beDate })
  return data.data
}

export async function stockOut(id, values, files) {
  const fields = { ...transportFields(values), outDateTime: sendDateTime(values.outDateTime) }
  const { data } = await axiosInstance.post(`/warehouse/items/${id}/stock-out`, multipart(fields, files))
  return data.data
}

/** IN / OUT condition photos of a warehouse row (by Warehouse.id) */
export async function fetchPhotos(id) {
  const { data } = await axiosInstance.get(`/warehouse/items/${id}/photos`)
  return mapPhotos(data.data)
}

/** one stored file (behind login, so as a blob) */
export async function fetchFile(path) {
  const { data } = await axiosInstance.get('/warehouse/files', { params: { path }, responseType: 'blob' })
  return data
}

/** params { from, to, type: 'All' | 'Inward' | 'Outward', search, page, pageSize } */
export async function fetchReport(params) {
  const { data } = await axiosInstance.get('/warehouse/report', { params })
  return mapPage(data.data)
}

export async function exportReport(params) {
  const response = await axiosInstance.get('/warehouse/report/export', { params, responseType: 'blob' })
  const disposition = response.headers['content-disposition'] || ''
  const fileName =
    /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `warehouse-report-${params.from}-to-${params.to}.xlsx`
  return { blob: response.data, fileName }
}
