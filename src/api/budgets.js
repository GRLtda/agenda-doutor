// Orçamentos na v2. As funções devolvem `{ data }` já sem o envelope.
import apiClient from './index'

const BASE = '/v2/budgets'

const one = async (request) => ({ data: (await request).data.data.budget })
const raw = async (request) => ({ data: (await request).data.data })

// A tela mostra todos os orçamentos do paciente, então busca página por página.
export const listBudgetsByPatient = async (patientId) => {
  const budgets = []
  let page = 1
  let pages = 1
  do {
    const { data } = (await apiClient.get(`${BASE}/patient/${patientId}`, { params: { page, limit: 100 } })).data
    budgets.push(...data.budgets)
    pages = data.pagination.pages
    page += 1
  } while (page <= pages)
  return { data: budgets }
}

export const getBudget = (id) => one(apiClient.get(`${BASE}/${id}`))
export const createBudget = (payload) => one(apiClient.post(BASE, payload))
export const updateBudget = (id, payload) => one(apiClient.put(`${BASE}/${id}`, payload))
export const deleteBudget = (id) => apiClient.delete(`${BASE}/${id}`)
export const sendBudgetWhatsApp = (id) => raw(apiClient.post(`${BASE}/${id}/send-whatsapp`, {}, { timeout: 60000 }))
export const importBudget = (id, appointmentId, confirmExpired = false) =>
  raw(apiClient.post(`${BASE}/${id}/import`, { appointmentId, ...(confirmExpired ? { confirmExpired: true } : {}) }))

/** Resposta em arquivo, sem envelope. */
export const downloadBudgetPdf = (id) => apiClient.get(`${BASE}/${id}/pdf`, { responseType: 'blob', timeout: 60000 })
