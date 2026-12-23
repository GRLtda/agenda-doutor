// api/schedule-blocks.js — bloqueios de agenda na v2 (API: docs/BLOQUEIOS_DE_AGENDA_V2.md)
// Erros ficam em response.data.error; a lista de conflitos em error.details.conflictSummary.

import apiClient from './index'

const BASE = '/v2/schedule-blocks'
const data = (response) => response.data.data

/** Todos os bloqueios do período: o calendário desenha todos, então lê todas as páginas. */
export const getScheduleBlocks = async ({ startDate, endDate, doctor } = {}) => {
  const all = []
  let page = 1
  let pages = 1
  do {
    const result = data(await apiClient.get(BASE, { params: { startDate, endDate, doctor, page } }))
    all.push(...result.scheduleBlocks)
    pages = result.pagination.pages
    page += 1
  } while (page <= pages)
  return all
}

export const previewScheduleBlockConflicts = async (payload) => data(await apiClient.post(`${BASE}/preview-conflicts`, payload))

export const createScheduleBlock = async (payload) => data(await apiClient.post(BASE, payload))

export const updateScheduleBlock = async (id, payload) => data(await apiClient.patch(`${BASE}/${id}`, payload))

export const getScheduleBlockConflicts = async (id) => data(await apiClient.get(`${BASE}/${id}/conflicts`))

export const deleteScheduleBlock = (id) => apiClient.delete(`${BASE}/${id}`)
