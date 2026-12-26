// Anamneses na v2 (API: src/v2/pacientes/anamnesis). As funções devolvem `{ data }` já sem o envelope.
import apiClient from './index'

const BASE = '/v2/anamneses'
const TEMPLATES = '/v2/anamnesis-templates'
const PUBLIC = { skipAuth: true }

const payload = async (request) => (await request).data.data
const pick = async (request, key) => ({ data: (await payload(request))[key] })
// Formato que as listas usam: { data, total, page, pages, limit }.
const list = async (path, params) => {
  const { anamneses, pagination } = await payload(apiClient.get(path, { params }))
  return { data: { ...pagination, pages: pagination.pages || 1, data: anamneses } }
}

// Busca a lista de todos os modelos
export const getAnamnesisTemplates = () => pick(apiClient.get(TEMPLATES), 'templates')

// Cria um novo modelo
export const createAnamnesisTemplate = (templateData) => pick(apiClient.post(TEMPLATES, templateData), 'template')

// Deleta um modelo pelo ID
export const deleteAnamnesisTemplate = (templateId) => apiClient.delete(`${TEMPLATES}/${templateId}`)

// Busca um modelo completo pelo ID
export const getAnamnesisTemplateById = (templateId) => pick(apiClient.get(`${TEMPLATES}/${templateId}`), 'template')

// Atualiza um modelo pelo ID
export const updateAnamnesisTemplate = (templateId, templateData) =>
  pick(apiClient.put(`${TEMPLATES}/${templateId}`, templateData), 'template')

// Atribui uma anamnese (cria uma resposta pendente): { templateId, mode, tokenTtlDays, sendNotification }
export const assignAnamnesis = (patientId, body) =>
  pick(apiClient.post(`${BASE}/patient/${patientId}`, body), 'anamnesis')

// Enviar de novo: o mesmo link volta a valer por 7 dias.
export const resendAnamnesis = (patientId, responseId, body) =>
  pick(apiClient.post(`${BASE}/patient/${patientId}/${responseId}/resend`, body), 'anamnesis')

// Busca o formulário público usando o token do paciente
export const getPublicAnamnesis = (token) => pick(apiClient.get(`${BASE}/public/${token}`, PUBLIC), 'form')

export const submitPublicAnamnesis = async (token, body) => ({
  data: await payload(apiClient.put(`${BASE}/public/${token}`, body, PUBLIC)),
})

// Todas as anamneses do paciente, página por página.
export const getAnamnesisForPatient = async (patientId) => {
  const anamneses = []
  let page = 1
  let pages = 1
  do {
    const { data } = await list(`${BASE}/patient/${patientId}`, { page, limit: 100 })
    anamneses.push(...data.data)
    pages = data.pages
    page += 1
  } while (page <= pages)
  return { data: anamneses }
}

// Profissional preenche as respostas
export const updateAnamnesisResponse = (patientId, responseId, { answers }) =>
  pick(apiClient.put(`${BASE}/patient/${patientId}/${responseId}`, { answers }), 'anamnesis')

// Busca todas as anamneses pendentes da clínica com paginação
export const getPendingAnamneses = (page = 1, limit = 20) => list(`${BASE}/pending`, { page, limit })

// Busca TODAS as anamneses da clínica com paginação, filtro de status e busca
export const getAllAnamneses = (page = 1, limit = 20, status = 'Todos', search = '') =>
  list(BASE, { page, limit, status: status || undefined, search: search || undefined })

// Download do PDF de uma anamnese respondida (arquivo, sem envelope)
export const downloadAnamnesisPdf = (patientId, anamnesisId) =>
  apiClient.get(`${BASE}/patient/${patientId}/${anamnesisId}/pdf`, { responseType: 'blob', timeout: 60000 })
