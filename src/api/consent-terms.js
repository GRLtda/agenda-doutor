// Termos na v2 (API: src/v2/pacientes/consent-terms). As funções devolvem `{ data }` já sem o envelope.
import apiClient from './index'

const BASE = '/v2/consent-terms'
const TEMPLATES = '/v2/consent-term-templates'
const PUBLIC = { skipAuth: true }
const patientPath = (patientId) => `${BASE}/patient/${patientId}`

const payload = async (request) => (await request).data.data
const unwrap = async (request, pick = (data) => data) => ({ data: pick(await payload(request)) })
// Formato que as listas usam: { data, total, page, pages, limit }.
const list = async (path, params) => {
    const { terms, pagination } = await payload(apiClient.get(path, { params }))
    return { data: { ...pagination, pages: pagination.pages || 1, data: terms } }
}
// Paciente e atendimento mostram todos os termos, então busca página por página.
const all = async (path, params = {}) => {
    const terms = []
    let page = 1
    let pages = 1
    do {
        const { data } = await list(path, { ...params, page, limit: 100 })
        terms.push(...data.data)
        pages = data.pages
        page += 1
    } while (page <= pages)
    return { data: terms }
}

// --- TEMPLATES ---

// Busca a lista de todos os modelos
export const getConsentTermTemplates = () => unwrap(apiClient.get(TEMPLATES), (data) => data.templates)

// Cria um novo modelo
export const createConsentTermTemplate = (templateData) =>
    unwrap(apiClient.post(TEMPLATES, templateData), (data) => data.template)

// Busca um modelo completo pelo ID
export const getConsentTermTemplateById = (templateId) =>
    unwrap(apiClient.get(`${TEMPLATES}/${templateId}`), (data) => data.template)

// Atualiza um modelo pelo ID
export const updateConsentTermTemplate = (templateId, templateData) =>
    unwrap(apiClient.put(`${TEMPLATES}/${templateId}`, templateData), (data) => data.template)

// Deleta um modelo pelo ID
export const deleteConsentTermTemplate = (templateId) => apiClient.delete(`${TEMPLATES}/${templateId}`)

// Duplica um modelo
export const duplicateConsentTermTemplate = (templateId) =>
    unwrap(apiClient.post(`${TEMPLATES}/${templateId}/duplicate`, {}), (data) => data.template)

// --- RESPOSTAS (PACIENTE/CLÍNICA) ---

// Atribui um termo a um paciente: { templateId, channel, appointmentId? }
export const assignConsentTerm = (patientId, body) =>
    unwrap(apiClient.post(patientPath(patientId), body), (data) => data.term)

// Busca todos os termos de um paciente
export const getConsentTermsForPatient = (patientId, params) => all(patientPath(patientId), params)

// Busca um termo específico do paciente (com assinatura)
export const getConsentTermById = (patientId, termId) =>
    unwrap(apiClient.get(`${patientPath(patientId)}/${termId}`), (data) => data.term)

// Busca termos pendentes da clínica
export const getPendingConsentTerms = (page = 1, limit = 20) => list(`${BASE}/pending`, { page, limit })

// Busca termos de um atendimento específico
export const getConsentTermsForAppointment = (appointmentId, params) =>
    all(`${BASE}/appointment/${appointmentId}`, params)

// Download do PDF do termo assinado (arquivo, sem envelope)
export const downloadConsentTermPdf = (patientId, termId) =>
    apiClient.get(`${patientPath(patientId)}/${termId}/pdf`, { responseType: 'blob', timeout: 60000 })

// Enviar PDF do termo para o paciente via WhatsApp
export const sendConsentTermPdf = (patientId, termId) =>
    unwrap(apiClient.post(`${patientPath(patientId)}/${termId}/send-pdf`, {}))

// --- PÚBLICAS (PACIENTE COM LINK) ---

// Busca o termo público usando o token
export const getPublicConsentTerm = (token) =>
    unwrap(apiClient.get(`${BASE}/public/${token}`, PUBLIC), (data) => data.form)

// Paciente submete assinatura: { signatureData, acceptedTerms, identityConfirmation, signatureMethod }
export const submitConsentTermSignature = (token, body) =>
    unwrap(apiClient.put(`${BASE}/public/${token}`, body, PUBLIC))

export const getAllConsentTerms = (page = 1, limit = 20, status = 'Todos', search = '') =>
    list(BASE, { page, limit, status: status || undefined, search: search || undefined })

// Modelos para aplicar à paciente: sugeridos pelo atendimento e já assinados.
export const getConsentTermOptions = (patientId, appointmentId) =>
    unwrap(apiClient.get(`${patientPath(patientId)}/options`, { params: appointmentId ? { appointmentId } : {} }))

// Termo preenchido com os dados da paciente, para pré-visualizar antes de aplicar.
export const previewConsentTerm = (patientId, templateId) =>
    unwrap(apiClient.get(`${patientPath(patientId)}/preview`, { params: { templateId } }), (data) => data.preview)

// Andamento leve (enviado, aberto, assinado) para acompanhar com a tela aberta.
export const getConsentTermStatus = (patientId, termId) =>
    unwrap(apiClient.get(`${patientPath(patientId)}/${termId}/status`), (data) => data.status)

// Gera um link novo (30 dias) para um termo ainda não assinado; o link antigo deixa de valer.
// Com { channel: 'whatsapp' }, o paciente também recebe o link novo.
export const renewConsentTermLink = (patientId, termId, body = {}) =>
    unwrap(apiClient.post(`${patientPath(patientId)}/${termId}/renew-link`, body), (data) => data.link)
