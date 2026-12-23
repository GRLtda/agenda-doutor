// Prontuário na v2. As funções devolvem `{ data }` já sem o envelope.
import api from './index'

const BASE = '/v2/records'

const unwrap = async (request, pick = (data) => data) => {
  const response = await request
  return { data: pick(response.data.data), status: response.status }
}
const record = (request) => unwrap(request, (data) => data.record)

/** Cria o prontuário do atendimento (ou aproveita o que já existe sem texto). */
export const createRecord = ({ patientId, appointmentId, content }) =>
  record(api.post(BASE, { patientId, appointmentId: appointmentId || undefined, content }))

/** `data` é `null` quando o atendimento ainda não tem prontuário. */
export const getByAppointmentId = (appointmentId) => record(api.get(`${BASE}/appointment/${appointmentId}`))

/** Só o texto muda: o prontuário não troca de atendimento. */
export const updateRecord = (recordId, { content }) => record(api.patch(`${BASE}/${recordId}`, { content }))

export const uploadImageAttachment = (recordId, formData, { onUploadProgress } = {}) =>
  unwrap(api.post(`${BASE}/${recordId}/attachments/image`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  }))

/** Anexa fotos que já estão na galeria do paciente. */
export const attachGalleryFiles = (recordId, uploadIds) => record(api.post(`${BASE}/${recordId}/attachments`, { uploadIds }))

export const removeAttachment = (recordId, uploadId) => record(api.delete(`${BASE}/${recordId}/attachments/${uploadId}`))

export const removeAttachmentsBulk = (recordId, uploadIds) =>
  record(api.post(`${BASE}/${recordId}/attachments/bulk-delete`, { uploadIds }))

/** Resposta em arquivo, sem envelope. */
export const downloadAttachment = (recordId, uploadId) =>
  api.get(`${BASE}/${recordId}/attachments/${uploadId}/download`, { responseType: 'blob', timeout: 60000 })

/** `status` 200 indica que o mesmo envio já estava salvo. */
export const addProcedureToRecord = (procedureData) => record(api.post(`${BASE}/procedures`, procedureData))

/** `data` é o prontuário atualizado, com `stockReturn` (o que voltou ao estoque). */
export const removeProcedureFromRecord = (recordId, procedureId) =>
  unwrap(api.delete(`${BASE}/${recordId}/procedures/${procedureId}`), ({ record: updated, stockReturn }) => ({ ...updated, stockReturn }))

/** Lotes baixados, quem adicionou e categoria de cada procedimento. */
export const getProcedureDetails = (recordId) => unwrap(api.get(`${BASE}/${recordId}/procedures/details`))

/** Pede à Lia uma sugestão de redação. Nada é gravado no prontuário. */
export const refineRecord = (recordId) => unwrap(api.post(`${BASE}/${recordId}/refine`, {}, { timeout: 60000 }))

export const acceptRecordRefinement = (recordId, refinementId) =>
  record(api.post(`${BASE}/${recordId}/refinements/${refinementId}/accept`, {}))

export const rejectRecordRefinement = (recordId, refinementId) =>
  api.post(`${BASE}/${recordId}/refinements/${refinementId}/reject`, {})
