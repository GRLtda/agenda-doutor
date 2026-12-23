import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getAuditLogs, getAuditMembers } from '@/api/audit'
import { apiMessage } from '@/utils/apiError'

export const useAuditStore = defineStore('audit', () => {
  const logs = ref([])
  const pagination = ref({ page: 1, pages: 1, total: 0, limit: 20 })
  const displayOptions = ref({ entities: [] })
  const members = ref([])
  const isLoadingMembers = ref(false)
  const isLoading = ref(false)
  const error = ref(null)

  async function fetchLogs(params = { page: 1, limit: 20 }) {
    isLoading.value = true
    error.value = null
    try {
      const response = await getAuditLogs(params)
      logs.value = response.data.data
      displayOptions.value = response.data.displayOptions || { entities: [] }
      pagination.value = {
        total: response.data.total,
        page: response.data.page,
        pages: response.data.pages,
        limit: response.data.limit,
      }
      return { success: true }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível carregar o histórico. Verifique sua conexão e tente de novo.')
      console.error('Erro ao buscar logs de auditoria:', err)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function fetchMembers() {
    isLoadingMembers.value = true
    try {
      members.value = await getAuditMembers()
      return { success: true }
    } catch (err) {
      return { success: false, error: apiMessage(err, 'Não foi possível carregar as pessoas do filtro. Verifique sua conexão e abra o histórico de novo.') }
    } finally {
      isLoadingMembers.value = false
    }
  }

  return {
    members,
    isLoadingMembers,
    fetchMembers,
    logs,
    pagination,
    displayOptions,
    isLoading,
    error,
    fetchLogs,
  }
})
