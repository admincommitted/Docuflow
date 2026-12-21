import { Platform } from 'react-native'
import { api } from './client'
import { isPdf } from '../lib/files'

/** /api/masters/* - the same calls as the web Masters pages (each one checks its own page right on the server). */
export const mastersApi = {
  list: (url, params) => api.get(url, { params }).then((answer) => answer.data),
  create: (url, body) => api.post(url, body).then((answer) => answer.data),
  update: (url, id, body) => api.put(`${url}/${id}`, body).then((answer) => answer.data),
  setActive: (url, id, active) => api.patch(`${url}/${id}/active`, { active }),
  remove: (url, id) => api.delete(`${url}/${id}`),

  agent: (id) => api.get(`/masters/agents/${id}`).then((answer) => answer.data),
  saveAddress: (agentId, addressId, body) =>
    addressId
      ? api.put(`/masters/agents/${agentId}/addresses/${addressId}`, body)
      : api.post(`/masters/agents/${agentId}/addresses`, body),
  removeAddress: (agentId, addressId) => api.delete(`/masters/agents/${agentId}/addresses/${addressId}`),
  addKyc: (agentId, files) => {
    const form = new FormData()
    files.forEach((file, index) => appendAs(form, 'files', file, `KYC ${index + 1}`))
    return api.post(`/masters/agents/${agentId}/kyc`, form, SEND)
  },
  removeKyc: (agentId, kycId) => api.delete(`/masters/agents/${agentId}/kyc/${kycId}`),

  userOptions: () => api.get('/masters/users/options').then((answer) => answer.data),
  permissions: (id) => api.get(`/masters/users/${id}/permissions`).then((answer) => answer.data),
  savePermissions: (id, values) => api.put(`/masters/users/${id}/permissions`, { values }),

  emailTypes: () => api.get('/masters/email-notifications/types').then((answer) => answer.data),
  clients: () => api.get('/lookups/clients').then((answer) => answer.data),

  /** Company document: the fields as JSON in "document" and the file (needed when adding) in "file" */
  saveCompanyDoc: (id, document, file) => {
    const form = new FormData()
    form.append('document', JSON.stringify(document))
    if (file) appendAs(form, 'file', file, document.name || 'Document')
    return id ? api.put(`/masters/company-docs/${id}`, form, SEND) : api.post('/masters/company-docs', form, SEND)
  },
}

const SEND = { timeout: 180000 }

function appendAs(form, field, asset, baseName) {
  const name = `${baseName}.${isPdf(asset) ? 'pdf' : 'jpg'}`.replace(/[^\w. -]+/g, '_')
  if (Platform.OS === 'web' && asset.file) form.append(field, asset.file, name)
  else form.append(field, { uri: asset.uri, name, type: isPdf(asset) ? 'application/pdf' : 'image/jpeg' })
}

/** the query of one master's list; params (Status master: Import / Export) are part of the key */
export const masterListQuery = (master, params) => ({
  queryKey: ['masters', master.key, params ?? null],
  queryFn: () => mastersApi.list(master.url, params),
  staleTime: 60 * 1000,
})

/** option lists the forms need (branches, users, notification types, agents) */
export const optionQueries = {
  branches: { queryKey: ['masters', 'branch', null], queryFn: () => mastersApi.list('/masters/branches'), staleTime: 60 * 1000 },
  userOptions: { queryKey: ['masters', 'user-options'], queryFn: mastersApi.userOptions, staleTime: 60 * 1000 },
  emailTypes: { queryKey: ['masters', 'email-types'], queryFn: mastersApi.emailTypes, staleTime: 5 * 60 * 1000 },
  clients: { queryKey: ['masters', 'lookup-clients'], queryFn: mastersApi.clients, staleTime: 5 * 60 * 1000 },
  agents: { queryKey: ['masters', 'agents', null], queryFn: () => mastersApi.list('/masters/agents'), staleTime: 60 * 1000 },
}

export const agentQuery = (id) => ({
  queryKey: ['masters', 'agent', String(id)],
  queryFn: () => mastersApi.agent(id),
  enabled: Boolean(id),
})
