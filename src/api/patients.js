// api/patients.js — pacientes na v2 (API: docs/PACIENTES_V2.md)
// As funções devolvem `{ data }` já sem o envelope. Erros ficam em response.data.error.

import apiClient from './index'

const BASE = '/v2/patients'
const payload = async (request) => (await request).data.data
const one = async (request) => ({ data: (await payload(request)).patient })
// Filtro vazio é o mesmo que não mandar: a v2 recusa '' onde espera um valor.
const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined))

// Lista no formato que as telas usam: { total, page, pages, limit, data, ... }.
const list = async (path, params) => {
  const { patients, pagination, ...rest } = await payload(apiClient.get(path, { params }))
  return { data: { ...rest, ...pagination, data: patients } }
}

/**
 * Busca a lista de pacientes com paginação.
 * @param {object} params - Ex.: { page, limit, search, professional }.
 */
export const getAllPatients = (params = {}) => list(BASE, clean(params))

export const getPatients = (params = {}) => getAllPatients({ page: params.page || 1, limit: params.limit || 10 })

export const searchPatients = (query) => getAllPatients({ search: query, limit: 20 })

// Aniversariantes do mês atual
export const getBirthdayPatients = () => list(`${BASE}/birthdays`, {})

export const getPatientById = (patientId) => one(apiClient.get(`${BASE}/${patientId}`))

export const createPatient = (patientData) => one(apiClient.post(BASE, patientData))

export const updatePatient = (patientId, patientData) => one(apiClient.patch(`${BASE}/${patientId}`, patientData))

/** `data.cancelledAppointments` diz quantos atendimentos futuros foram cancelados junto. */
export const deletePatient = async (patientId) => ({ data: await payload(apiClient.delete(`${BASE}/${patientId}`)) })

export const addProcedureToPatient = (patientId, procedureData) => {
  if (!patientId || patientId === 'undefined') {
    return Promise.reject(new Error('ID do paciente não informado.'))
  }
  return one(apiClient.post(`${BASE}/${patientId}/procedures`, procedureData))
}

export const deleteProcedureFromPatient = (patientId, procedureId) => one(apiClient.delete(`${BASE}/${patientId}/procedures/${procedureId}`))

export const checkout = async (checkoutData) => ({ data: await payload(apiClient.post(`${BASE}/checkout`, checkoutData)) })
