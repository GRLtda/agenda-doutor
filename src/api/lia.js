import apiClient from './index'
import { sendLiaMessageStream } from './liaStream'

// A v2 responde `{ success, data, meta }`; a store e os componentes recebem só o `data`.
const unwrap = async (request) => {
  const response = await request
  return { ...response, data: response.data?.data ?? response.data }
}

export const getLiaAccess = () => unwrap(apiClient.get('/v2/lia/access'))

export const createLiaConversation = () => unwrap(apiClient.post('/v2/lia/conversations'))

export const listLiaConversations = ({ limit = 30, cursor, search } = {}, { signal } = {}) =>
  unwrap(apiClient.get('/v2/lia/conversations', { params: { limit, ...(cursor ? { cursor } : {}), ...(search !== undefined ? { search } : {}) }, ...(signal ? { signal } : {}) }))

export const updateLiaConversation = (conversationId, changes) =>
  unwrap(apiClient.patch(`/v2/lia/conversations/${conversationId}`, changes))

export const getLiaConversation = (conversationId) =>
  unwrap(apiClient.get(`/v2/lia/conversations/${conversationId}`))

export const getLiaMessages = (conversationId, params = {}) =>
  unwrap(apiClient.get(`/v2/lia/conversations/${conversationId}/messages`, { params }))

export const getLiaReportPage = (conversationId, reportId, page, signal) =>
  unwrap(apiClient.get(`/v2/lia/conversations/${conversationId}/reports/${reportId}`, { params: { page }, signal }))

/** Resposta em arquivo, sem envelope. */
export const downloadLiaReport = (conversationId, reportId, format) =>
  apiClient.get(`/v2/lia/conversations/${conversationId}/reports/${reportId}/export`, { params: { format }, responseType: 'blob', timeout: 60000 })

export const transcribeLiaAudio = (audio, signal) => {
  const form = new FormData(); form.append('audio', audio, 'mensagem.wav')
  return unwrap(apiClient.post('/v2/lia/transcriptions', form, { signal, headers: { 'Content-Type': undefined }, timeout: 35000 }))
}

export const sendLiaMessage = (conversationId, message, options = {}, transport = {}) =>
  sendLiaMessageStream(conversationId, message, options, transport)

export const submitLiaFeedback = (conversationId, messageId, feedback) =>
  unwrap(apiClient.post(`/v2/lia/conversations/${conversationId}/messages/${messageId}/feedback`, feedback))

export const confirmLiaAction = (conversationId, actionId) =>
  unwrap(apiClient.post(`/v2/lia/conversations/${conversationId}/actions/${actionId}/confirm`))

export const cancelLiaAction = (conversationId, actionId) =>
  unwrap(apiClient.post(`/v2/lia/conversations/${conversationId}/actions/${actionId}/cancel`))

export const deleteLiaConversation = (conversationId) =>
  unwrap(apiClient.delete(`/v2/lia/conversations/${conversationId}`))
