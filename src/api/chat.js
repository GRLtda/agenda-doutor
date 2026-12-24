import apiClient from './index'

// Chat do WhatsApp. Contrato: api-clinic/docs/chat/ROTAS.md · front: docs/chat-whatsapp.md
const base = '/v2/chat'

export const getChatSummary = () => apiClient.get(`${base}/summary`)

export const listConversations = (params = {}, config = {}) => apiClient.get(`${base}/conversations`, { params, ...config })
export const createConversation = (payload) => apiClient.post(`${base}/conversations`, payload)
export const getConversation = (id) => apiClient.get(`${base}/conversations/${id}`)
export const updateConversation = (id, payload) => apiClient.patch(`${base}/conversations/${id}`, payload)
export const assumeConversation = (id) => apiClient.post(`${base}/conversations/${id}/assume`)
export const releaseConversation = (id) => apiClient.post(`${base}/conversations/${id}/release`)
export const transferConversation = (id, userId) => apiClient.post(`${base}/conversations/${id}/transfer`, { userId })
export const resolveConversation = (id) => apiClient.post(`${base}/conversations/${id}/resolve`)
export const reopenConversation = (id) => apiClient.post(`${base}/conversations/${id}/reopen`)
export const markConversationRead = (id, seq) => apiClient.post(`${base}/conversations/${id}/read`, seq ? { seq } : {})

export const listMessages = (id, params = {}) => apiClient.get(`${base}/conversations/${id}/messages`, { params })
/** Pede ao celular da clínica as mensagens anteriores; elas chegam em tempo real. */
export const requestOlderMessages = id => apiClient.post(`${base}/conversations/${id}/messages/older`)
export const sendTextMessage = (id, payload) => apiClient.post(`${base}/conversations/${id}/messages`, payload)
export const sendInteractiveMessage = (id, payload) => apiClient.post(`${base}/conversations/${id}/interactive`, payload)
export const getConversationAppointments = (id) => apiClient.get(`${base}/conversations/${id}/appointments`)
export const sendMediaMessage = (id, formData, onUploadProgress) =>
  apiClient.post(`${base}/conversations/${id}/media`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  })
export const retryMessage = (messageId) => apiClient.post(`${base}/messages/${messageId}/retry`)
export const getMessageMediaUrl = (messageId, variant = 'original') =>
  apiClient.get(`${base}/messages/${messageId}/media`, { params: { variant } })

export const getContact = (id) => apiClient.get(`${base}/contacts/${id}`)
export const updateContact = (id, payload) => apiClient.patch(`${base}/contacts/${id}`, payload)
export const linkContactPatient = (id, patientId) => apiClient.post(`${base}/contacts/${id}/patient`, { patientId })
export const unlinkContactPatient = (id) => apiClient.delete(`${base}/contacts/${id}/patient`)
export const setContactTags = (id, tagIds) => apiClient.put(`${base}/contacts/${id}/tags`, { tagIds })
export const listContactNotes = (id) => apiClient.get(`${base}/contacts/${id}/notes`)
export const createContactNote = (id, text) => apiClient.post(`${base}/contacts/${id}/notes`, { text })
export const deleteContactNote = (id, noteId) => apiClient.delete(`${base}/contacts/${id}/notes/${noteId}`)

export const listTags = () => apiClient.get(`${base}/tags`)
export const createTag = (payload) => apiClient.post(`${base}/tags`, payload)
export const updateTag = (id, payload) => apiClient.patch(`${base}/tags/${id}`, payload)
export const deleteTag = (id) => apiClient.delete(`${base}/tags/${id}`)

export const listQuickReplies = () => apiClient.get(`${base}/quick-replies`)
export const createQuickReply = (payload) => apiClient.post(`${base}/quick-replies`, payload)
export const updateQuickReply = (id, payload) => apiClient.patch(`${base}/quick-replies/${id}`, payload)
export const deleteQuickReply = (id) => apiClient.delete(`${base}/quick-replies/${id}`)

// Depuração da sincronização (só o dono). Contrato: api-clinic/docs/chat/DEBUG.md
export const getDebugOverview = () => apiClient.get(`${base}/debug/overview`)
export const getDebugTraces = (params = {}) => apiClient.get(`${base}/debug/traces`, { params })
export const getDebugEvent = eventId => apiClient.get(`${base}/debug/events/${encodeURIComponent(eventId)}`)
export const getDebugContacts = (params = {}) => apiClient.get(`${base}/debug/contacts`, { params })
export const getDebugMessages = (params = {}) => apiClient.get(`${base}/debug/messages`, { params })
export const getDebugMessageText = id => apiClient.get(`${base}/debug/messages/${id}/text`)
