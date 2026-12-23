// api/appointments.js — agendamentos na v2 (API: docs/AGENDAMENTOS_V2.md)
// As funções devolvem `{ data }` já sem o envelope. Erros ficam em response.data.error.
import apiClient from './index'

const BASE = '/v2/appointments'
const payload = (response) => response.data.data
const one = async (request) => ({ data: payload(await request).appointment })
// Campo vazio da tela é o mesmo que não mandar: a v2 recusa '' onde espera um id.
const clean = (body) => Object.fromEntries(Object.entries(body).filter(([key, value]) => !(['doctor', 'unitId'].includes(key) && !value)))

export const getAttendance = async (appointmentId) => ({ data: payload(await apiClient.get(`${BASE}/${appointmentId}/attendance`)) })

/**
 * Busca agendamentos dentro de um período de datas. O calendário desenha todos,
 * então lê todas as páginas.
 * @param {object} params
 * @param {string} params.startDate - Data de início (YYYY-MM-DD).
 * @param {string} params.endDate - Data de fim (YYYY-MM-DD).
 * @returns {Promise<{data: Array}>}
 */
export const getAppointments = async ({ startDate, endDate }) => {
  const all = []
  let page = 1
  let pages = 1
  do {
    const result = payload(await apiClient.get(BASE, { params: { startDate, endDate, page } }))
    all.push(...result.appointments)
    pages = result.pagination.pages
    page += 1
  } while (page <= pages)
  return { data: all }
}

export const getPatientAppointments = async (patientId) => ({ data: payload(await apiClient.get(`${BASE}/patient/${patientId}`)).appointments })

export const createAppointment = (appointmentData) => one(apiClient.post(BASE, clean(appointmentData)))

export const updateAppointment = (appointmentId, data) => one(apiClient.patch(`${BASE}/${appointmentId}`, clean(data)))

export const rescheduleAppointment = (appointmentId, data) => one(apiClient.patch(`${BASE}/${appointmentId}/reschedule`, clean(data)))

export const getAppointmentById = (appointmentId, options = {}) => one(apiClient.get(`${BASE}/${appointmentId}`, options))

/**
 * Verifica se há conflito de horário para o paciente ou bloqueio na agenda do profissional.
 * @returns {Promise<{data: {conflict: boolean, message?: string}}>}
 */
export const checkConflict = async (patientId, startTime, endTime, doctorId = null, ignoreId = null) => ({
  data: payload(await apiClient.get(`${BASE}/check-conflict`, {
    params: { patientId, startTime, endTime, doctorId: doctorId || undefined, ignoreId: ignoreId || undefined },
  })),
})

export const deleteAppointment = (appointmentId) => apiClient.delete(`${BASE}/${appointmentId}`)

export const getDeletedAppointments = async (patientId) => ({ data: payload(await apiClient.get(`${BASE}/deleted`, { params: { patientId } })).appointments })

export const restoreAppointment = (appointmentId) => one(apiClient.post(`${BASE}/${appointmentId}/restore`))
