// api/procedures.js — catálogo na v2 (API: docs/PROCEDIMENTOS_V2.md)

import apiClient from './index'

const BASE = '/v2/procedures'
const one = (response) => response.data.data.procedure

/**
 * Catálogo inteiro da clínica: alimenta listas de escolha, então lê todas as páginas.
 * @returns {Promise<Array>}
 */
export const getProcedures = async () => {
  const all = []
  let page = 1
  let pages = 1
  do {
    const { data } = (await apiClient.get(BASE, { params: { page } })).data
    all.push(...data.procedures)
    pages = data.pagination.pages
    page += 1
  } while (page <= pages)
  return all
}

export const createProcedure = async (procedureData) => one(await apiClient.post(BASE, procedureData))

export const updateProcedure = async (procedureId, procedureData) => one(await apiClient.patch(`${BASE}/${procedureId}`, procedureData))

/** Exclusão lógica: o histórico mantém nome e valor. */
export const deleteProcedure = (procedureId) => apiClient.delete(`${BASE}/${procedureId}`)
