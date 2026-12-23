// Planejamento facial na v2. As funções devolvem `{ data }` já sem o envelope.
import apiClient from './index'

const BASE = '/v2/facial-plannings'

const one = async (request) => ({ data: (await request).data.data.planning })

// As telas mostram o histórico inteiro, então busca página por página.
const all = async (path) => {
  const plannings = []
  let page = 1
  let pages = 1
  do {
    const { data } = (await apiClient.get(path, { params: { page, limit: 100 } })).data
    plannings.push(...data.plannings)
    pages = data.pagination.pages
    page += 1
  } while (page <= pages)
  return { data: plannings }
}

export const listFacialPlanningsByPatient = (patientId) => all(`${BASE}/patient/${patientId}`)

export const listImportableFacialPlannings = (patientId) => all(`${BASE}/patient/${patientId}/importable`)

export const listFacialPlanningsByAppointment = (appointmentId) => all(`${BASE}/appointment/${appointmentId}`)

export const getFacialPlanningById = (id) => one(apiClient.get(`${BASE}/${id}`))

export const createFacialPlanning = (payload) => one(apiClient.post(BASE, payload))

export const updateFacialPlanning = (id, payload) => one(apiClient.put(`${BASE}/${id}`, payload))

export const importFacialPlanningToAppointment = (id, payload) =>
  one(apiClient.post(`${BASE}/${id}/import-to-appointment`, payload))

export const finalizeFacialPlanning = (id, payload) => one(apiClient.post(`${BASE}/${id}/finalize`, payload))

export const reopenFacialPlanning = (id) => one(apiClient.post(`${BASE}/${id}/reopen`, {}))

/** Resposta em arquivo, sem envelope. */
export const downloadFacialPlanningPdf = (id) =>
  apiClient.get(`${BASE}/${id}/pdf`, { responseType: 'blob', timeout: 60000 })
