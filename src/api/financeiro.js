import apiClient from './index'

export const getResumo = (params = {}) => {
  return apiClient.get('/v2/financeiro/resumo', { params })
}

export const getContas = (params = {}) => {
  return apiClient.get('/v2/financeiro/contas', { params })
}

export const getConta = (id) => {
  return apiClient.get(`/v2/financeiro/contas/${id}`)
}

/** `key`: uma por formulário aberto; o mesmo envio repetido devolve a conta já criada. */
export const createConta = (data, key) => {
  return apiClient.post('/v2/financeiro/contas', data, key ? { headers: { 'Idempotency-Key': key } } : undefined)
}

export const updateConta = (id, data) => {
  return apiClient.patch(`/v2/financeiro/contas/${id}`, data)
}

/** `scope`: 'ONE' (só esta) ou 'FUTURE' (esta e as próximas, encerra a repetição). */
export const deleteConta = (id, scope = 'ONE') => {
  return apiClient.delete(`/v2/financeiro/contas/${id}`, { params: { scope } })
}

export const uploadComprovante = (settlementId, file) => {
  const body = new FormData()
  body.append('file', file)
  return apiClient.post(`/v2/financeiro/baixas/${settlementId}/comprovante`, body, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export const getComprovante = (settlementId) => {
  return apiClient.get(`/v2/financeiro/baixas/${settlementId}/comprovante`)
}

export const createBaixa = (accountId, data) => {
  return apiClient.post(`/v2/financeiro/contas/${accountId}/baixas`, data)
}

export const estornarBaixa = (settlementId, data = {}) => {
  return apiClient.delete(`/v2/financeiro/baixas/${settlementId}`, { data })
}

export const getCaixa = (params = {}) => {
  return apiClient.get('/v2/financeiro/caixa', { params })
}

export const getCategorias = (params = {}) => {
  return apiClient.get('/v2/financeiro/categorias', { params })
}

export const createCategoria = (data) => {
  return apiClient.post('/v2/financeiro/categorias', data)
}

export const updateCategoria = (id, data) => {
  return apiClient.patch(`/v2/financeiro/categorias/${id}`, data)
}

export const deleteCategoria = (id) => {
  return apiClient.delete(`/v2/financeiro/categorias/${id}`)
}

export const getLucratividadeProcedimentos = (params = {}) => {
  return apiClient.get('/v2/financeiro/lucratividade/procedimentos', { params })
}

/** Atendimentos, ticket médio, procedimentos e pacientes que mais trouxeram no período. */
export const getAnalise = (params = {}) => {
  return apiClient.get('/v2/financeiro/analise', { params: { period: 'custom', ...params } })
}
