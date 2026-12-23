// stores/procedures.js

import { usePermissionsStore } from '@/stores/permissions'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import * as proceduresApi from '@/api/procedures'
import { parseApiError } from '@/utils/apiError'

// Com campo apontado pela API, mostra o motivo do campo; senão a mensagem geral.
function errorText(err, fallback) {
  const { fields, message } = parseApiError(err)
  return Object.values(fields || {})[0] || message || fallback
}

export const useProceduresStore = defineStore('procedures', () => {
  const procedures = ref([])
  const isLoading = ref(false)
  const error = ref(null)

  /**
   * Busca todos os procedimentos
   */
  async function fetchProcedures() {
    if (!usePermissionsStore().mayRequest('procedimentos.view', 'atendimentos.create', 'atendimentos.finalizar', 'prontuarios.edit', 'orcamentos.edit')) return { success: true, data: [] }
    isLoading.value = true
    error.value = null
    try {
      procedures.value = await proceduresApi.getProcedures()
      return { success: true, data: procedures.value }
    } catch (err) {
      error.value = errorText(err, 'Erro ao carregar procedimentos')
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Cria um novo procedimento
   */
  async function createProcedure(procedureData) {
    isLoading.value = true
    error.value = null
    try {
      const created = await proceduresApi.createProcedure(procedureData)
      procedures.value.push(created)
      return { success: true, data: created }
    } catch (err) {
      error.value = errorText(err, 'Erro ao criar procedimento')
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Atualiza um procedimento existente
   */
  async function updateProcedure(procedureId, procedureData) {
    isLoading.value = true
    error.value = null
    try {
      const updated = await proceduresApi.updateProcedure(procedureId, procedureData)
      const index = procedures.value.findIndex((p) => p._id === procedureId)
      if (index !== -1) {
        procedures.value[index] = updated
      }
      return { success: true, data: updated }
    } catch (err) {
      error.value = errorText(err, 'Erro ao atualizar procedimento')
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Remove um procedimento
   */
  async function deleteProcedure(procedureId) {
    isLoading.value = true
    error.value = null
    try {
      await proceduresApi.deleteProcedure(procedureId)
      procedures.value = procedures.value.filter((p) => p._id !== procedureId)
      return { success: true }
    } catch (err) {
      error.value = errorText(err, 'Erro ao excluir procedimento')
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  return {
    procedures,
    isLoading,
    error,
    fetchProcedures,
    createProcedure,
    updateProcedure,
    deleteProcedure,
  }
})
