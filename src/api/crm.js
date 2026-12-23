import apiClient from './index'

// CRM na v2. As funções devolvem `{ data }` já sem o envelope.
const BASE = '/v2/crm'
const unwrap = async (request, pick = (data) => data) => ({ data: pick((await request).data.data) })
const template = (request) => unwrap(request, (data) => data.template)

export const getAppointmentConfirmationAccess = () => unwrap(apiClient.get(`${BASE}/appointment-confirmation/access`))

// --- Funções de Conexão WhatsApp (existentes) ---
export const initiateWhatsAppConnection = () => {
  return apiClient.post('/v2/whatsapp/connection')
}

export const checkWhatsAppStatus = () => {
  return apiClient.get('/v2/whatsapp/connection')
}

export const getWhatsAppQrCode = () => {
  return apiClient.get('/v2/whatsapp/connection/qr')
}

export const getWhatsAppProfile = () => {
  return apiClient.get('/v2/whatsapp/connection/profile')
}

export const logoutWhatsAppConnection = () => {
  return apiClient.post('/v2/whatsapp/connection/disconnect')
}

// Etapa 4: código de pareamento — conectar sem segundo dispositivo.
export const requestWhatsAppPairingCode = (phoneNumber) => {
  return apiClient.post('/v2/whatsapp/connection/pairing-code', { phoneNumber })
}

/** Envia uma mensagem avulsa: { number, message, patientId, templateId?, appointmentId? }. */
export const sendMessage = (data) => unwrap(apiClient.post(`${BASE}/messages`, data))

/** Envia o modelo como teste: { patientId, templateId }. */
export const sendTestMessage = (data) => unwrap(apiClient.post(`${BASE}/messages/test`, data))

// --- Modelos de mensagem ---

// A tela mostra todos os modelos, então busca página por página.
export const listMessageTemplates = async () => {
  const templates = []
  let page = 1
  let pages = 1
  do {
    const { data } = (await apiClient.get(`${BASE}/templates`, { params: { page, limit: 100 } })).data
    templates.push(...data.templates)
    pages = data.pagination.pages
    page += 1
  } while (page <= pages)
  return { data: templates }
}

export const createMessageTemplate = (templateData) => template(apiClient.post(`${BASE}/templates`, templateData))
export const getMessageTemplateById = (templateId) => template(apiClient.get(`${BASE}/templates/${templateId}`))
export const updateMessageTemplate = (templateId, templateData) => template(apiClient.put(`${BASE}/templates/${templateId}`, templateData))
/** Sem `unlink`, um modelo em uso responde 409 TEMPLATE_IN_USE dizendo onde. */
export const deleteMessageTemplate = (templateId, { unlink } = {}) =>
  apiClient.delete(`${BASE}/templates/${templateId}`, { params: { unlink: unlink || undefined } })
export const getTemplateVariables = () => unwrap(apiClient.get(`${BASE}/templates/variables`))

// --- Envios automáticos ---

export const getAvailableMessageTypes = () => unwrap(apiClient.get(`${BASE}/settings/types`))
/** { type, templateId, isActive? } */
export const upsertMessageSetting = (settingData) => unwrap(apiClient.post(`${BASE}/settings`, settingData), (data) => data.setting)
export const listMessageSettings = () => unwrap(apiClient.get(`${BASE}/settings`))
export const deleteMessageSetting = (messageType) => apiClient.delete(`${BASE}/settings/${encodeURIComponent(messageType)}`)

// --- Histórico ---

export const getLogFiltersOptions = () => unwrap(apiClient.get(`${BASE}/logs/status`))

/** params: limit, page, status, patientId. */
export const listMessageLogs = async (params = {}) => {
  // Garante que apenas parâmetros definidos sejam enviados
  const validParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== null && value !== undefined && value !== ''),
  )
  const { data } = (await apiClient.get(`${BASE}/logs`, { params: validParams })).data
  return { data: { logs: data.logs, total: data.pagination.total, page: data.pagination.page, limit: data.pagination.limit } }
}
