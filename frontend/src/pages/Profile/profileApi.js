import axiosInstance from '@/utils/axiosInstance'

export async function fetchProfile() {
  const { data } = await axiosInstance.get('/profile')
  return data.data
}

export async function changePassword(passwords) {
  const { data } = await axiosInstance.put('/profile/password', passwords)
  return data
}

// ---- Settings > WhatsApp (admin): the company number that sends documents to agents, linked by QR ----
/** { enabled, status: disconnected | starting | qr | connecting | connected, qr, number, error } */
export async function fetchWhatsappLink() {
  const { data } = await axiosInstance.get('/settings/whatsapp', { cache: false })
  return data.data
}

export async function linkWhatsapp(force = false) {
  const { data } = await axiosInstance.post('/settings/whatsapp/connect', { force })
  return data.data
}

export async function unlinkWhatsapp() {
  const { data } = await axiosInstance.post('/settings/whatsapp/disconnect')
  return data.data
}

// ---- Settings > E-mail mailboxes (admin): searched for a shipment's e-mail conversation ----
/** { cha: { email, label, fixed } | null, mailboxes: [{ id, email, label, host, active, lastOkAt, lastError }] } */
export async function fetchMailboxes() {
  const { data } = await axiosInstance.get('/settings/mailboxes', { cache: false })
  return data.data
}

/** Starts reading the mailboxes now; the list (with the sync state) comes back at once. */
export async function syncMailboxes() {
  const { data } = await axiosInstance.post('/settings/mailboxes/sync')
  return data.data
}

export async function addMailbox(body) {
  const { data } = await axiosInstance.post('/settings/mailboxes', body)
  return data.data
}

export async function updateMailbox(id, body) {
  const { data } = await axiosInstance.put(`/settings/mailboxes/${id}`, body)
  return data.data
}

export async function testMailbox(id) {
  const { data } = await axiosInstance.post(`/settings/mailboxes/${id}/test`)
  return data.data
}

export async function removeMailbox(id) {
  const { data } = await axiosInstance.delete(`/settings/mailboxes/${id}`)
  return data.data
}

// ---- Settings > Switches (admin): company-wide on / off and numbers, kept in the database instead of .env ----
/** { ready, settings: [{ name, type: switch | number | date, group, label, hint, min, max, value, source, updatedAt }] } */
export async function fetchAppSettings() {
  const { data } = await axiosInstance.get('/settings/app', { cache: false })
  return data.data
}

/** values: { name: value } */
export async function saveAppSettings(values) {
  const { data } = await axiosInstance.put('/settings/app', values)
  return data.data
}
