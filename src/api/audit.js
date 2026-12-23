import apiClient from './index'

/**
 * Busca os logs de auditoria da clínica com paginação e filtros.
 * Rota: GET /v2/audit. Devolve { data: { data, displayOptions, total, page, pages, limit } }.
 * @param {object} params - Parâmetros de paginação e filtro (page, limit, userId, entity, etc.)
 */
export const getAuditLogs = async (params) => {
  const { logs, displayOptions, pagination } = (await apiClient.get('/v2/audit', { params })).data.data
  return { data: { data: logs, displayOptions, ...pagination } }
}

/** Equipe atual e quem já saiu, para o filtro: [{ _id, name, photoUrl, isFormer }]. */
export const getAuditMembers = async () => (await apiClient.get('/v2/audit/members')).data.data.members
