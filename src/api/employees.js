// api/employees.js — equipe e convites na v2 (API: docs/EQUIPE_V2.md)
// Cada função devolve { data } já sem o envelope { success, data, meta }.

import apiClient from './index'

const BASE = '/v2/employees'
const unwrap = (response) => ({ data: response.data.data })

/** Equipe ativa (todas as páginas) e convites pendentes. */
export const getEmployeesAndInvites = async () => {
  const first = unwrap(await apiClient.get(BASE, { params: { page: 1 } })).data
  const activeEmployees = [...first.activeEmployees]
  for (let page = 2; page <= first.pagination.pages; page += 1) {
    activeEmployees.push(...unwrap(await apiClient.get(BASE, { params: { page } })).data.activeEmployees)
  }
  return { data: { activeEmployees, pendingInvitations: first.pendingInvitations, declinedInvitations: first.declinedInvitations ?? [] } }
}

/** Profissionais que já atenderam e não estão mais na equipe: [{ _id, name, photoUrl, isFormer }]. */
export const getFormerProfessionals = async () => unwrap(await apiClient.get(`${BASE}/former-professionals`)).data.professionals

/** @param {object} invitationData - { email, role } ou { email, roleId }. */
export const inviteEmployee = async (invitationData) => unwrap(await apiClient.post(`${BASE}/invitations`, invitationData))

/** Remove o membro da equipe. `data.futureAppointments` diz o que ficou marcado com a pessoa. */
export const deactivateEmployee = async (employeeId) => unwrap(await apiClient.delete(`${BASE}/${employeeId}`))

/** Vagas de médico do plano: { includedDoctors, currentDoctors, pendingInvites, availableSlots }. */
export const getPlanLimits = async () => {
  const limits = unwrap(await apiClient.get(`${BASE}/plan-limits`)).data.planLimits
  // API ainda não atualizada não manda o total: é o limite de médicos mais o proprietário.
  return { ...limits, includedDoctors: limits.includedDoctors ?? limits.maxDoctors + 1 }
}

export const updateEmployeeRole = async (employeeId, role) => unwrap(await apiClient.patch(`${BASE}/${employeeId}/role`, { role }))

/** Rota pública: dados do convite pelo token do link. */
export const getInvitationDetails = async (token) => {
  const response = await apiClient.get(`${BASE}/invitations/${encodeURIComponent(token)}`)
  return { data: response.data.data.invitation }
}

export const cancelInvitation = async (inviteId) => unwrap(await apiClient.delete(`${BASE}/invitations/${inviteId}`))

/** Gera um link novo e reenvia o e-mail; o link anterior deixa de valer. */
export const renewInvitation = async (inviteId) => unwrap(await apiClient.post(`${BASE}/invitations/${inviteId}/renew`))

// Convite para quem já tem conta: exige login com o e-mail convidado.
const invitationPath = (token, action) => `${BASE}/invitations/${encodeURIComponent(token)}/${action}`
export const previewInvitation = async (token) => unwrap(await apiClient.get(invitationPath(token, 'preview'))).data?.invitation
export const acceptInvitation = async (token) => unwrap(await apiClient.post(invitationPath(token, 'accept')))
export const declineInvitation = async (token) => unwrap(await apiClient.post(invitationPath(token, 'decline')))
