import apiClient from './index'

/**
 * Cria um novo registro de prontuário.
 * Rota: POST /api/records
 * @param {object} recordData - Dados do prontuário (patientId, content, etc).
 */
export const createRecord = (recordData) => {
  return apiClient.post('/records', recordData)
}

/**
 * Busca um prontuário pelo ID do agendamento.
 * Rota: GET /api/records/appointment/:appointmentId
 * @param {string} appointmentId - O ID do agendamento.
 */
export const getByAppointmentId = (appointmentId) => {
  return apiClient.get(`/records/appointment/${appointmentId}`)
}

/**
 * Atualiza um registro de prontuário existente.
 * Rota: PUT /api/records/:recordId
 * @param {string} recordId - O ID do prontuário a ser atualizado.
 * @param {object} recordData - Os dados a serem atualizados (content, durationInSeconds, etc).
 */
export const updateRecord = (recordId, recordData) => {
  return apiClient.put(`/records/${recordId}`, recordData)
}

/**
 * Faz upload de uma imagem e anexa a um prontuário existente.
 * Rota: POST /api/records/:recordId/attachments/image
 * @param {string} recordId - O ID do prontuário.
 * @param {File} file - O arquivo de imagem.
 */
export const uploadImageAttachment = (recordId, file) => {
  const formData = new FormData()
  formData.append('image', file)

  return apiClient.post(`/records/${recordId}/attachments/image`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  })
}

/**
 * Lista todos os prontuários de um paciente com paginação.
 * Rota: GET /api/records/patient/:patientId
 * @param {string} patientId - O ID do paciente.
 * @param {object} params - Parâmetros de paginação (ex: { page: 1, limit: 10 }).
 */
export const listRecordsByPatient = (patientId, params) => {
  return apiClient.get(`/records/patient/${patientId}`, { params })
}

/**
 * Remove um anexo de um prontuário.
 * Rota: DELETE /api/records/:recordId/attachments/:uploadId
 * @param {string} recordId - O ID do prontuário.
 * @param {string} uploadId - O ID do anexo a ser removido.
 */
export const removeAttachment = (recordId, uploadId) => {
  return apiClient.delete(`/records/${recordId}/attachments/${uploadId}`)
}

/**
 * Adiciona um procedimento ao prontuário do atendimento.
 * Rota: POST /api/records/procedures
 * @param {object} procedureData - Dados do procedimento (appointmentId, procedureId, discountPercentage, quantity).
 */
export const addProcedureToRecord = (procedureData) => {
  return apiClient.post('/records/procedures', procedureData)
}

/**
 * Remove um procedimento do prontuário.
 * Rota: DELETE /api/records/:recordId/procedures/:procedureId
 * @param {string} recordId - O ID do prontuário.
 * @param {string} procedureId - O ID do procedimento (subdocumento).
 */
export const removeProcedureFromRecord = (recordId, procedureId) => {
  return apiClient.delete(`/records/${recordId}/procedures/${procedureId}`)
}

/**
 * Detalhes da aba Procedimentos: lotes baixados, quem adicionou e categoria por item.
 * Rota: GET /records/:recordId/procedures/details
 */
export const getProcedureDetails = (recordId) => {
  return apiClient.get(`/records/${recordId}/procedures/details`)
}

/**
 * Remove anexos em massa (Bulk Delete)
 * Rota: POST /api/records/:recordId/attachments/bulk-delete
 */
export const removeAttachmentsBulk = (recordId, uploadIds) => {
  return apiClient.post(`/records/${recordId}/attachments/bulk-delete`, { uploadIds })
}

/**
 * Pede à Lia uma sugestão de melhoria da redação. Nada é gravado no prontuário.
 * Rota: POST /api/records/:recordId/refine
 */
export const refineRecord = (recordId) => apiClient.post(`/records/${recordId}/refine`, {}, { timeout: 60000 })

/**
 * Aceita a sugestão: aplica o texto e guarda a versão anterior de forma oculta.
 * Rota: POST /api/records/:recordId/refinements/:refinementId/accept
 */
export const acceptRecordRefinement = (recordId, refinementId) => apiClient.post(`/records/${recordId}/refinements/${refinementId}/accept`, {})

/**
 * Recusa a sugestão; o prontuário continua como estava.
 * Rota: POST /api/records/:recordId/refinements/:refinementId/reject
 */
export const rejectRecordRefinement = (recordId, refinementId) => apiClient.post(`/records/${recordId}/refinements/${refinementId}/reject`, {})
