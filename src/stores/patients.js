import { usePermissionsStore } from '@/stores/permissions'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  createPatient as apiCreatePatient,
  searchPatients as apiSearchPatients,
  getPatientById as apiGetPatientById,
  updatePatient as apiUpdatePatient,
  deletePatient as apiDeletePatient, // ✨ 2. Importar a função da API
  getAllPatients as apiGetAllPatients, // ✨ 1. Importar a nova função
  getBirthdayPatients as apiGetBirthdayPatients,
  addProcedureToPatient as apiAddProcedureToPatient,
  deleteProcedureFromPatient as apiDeleteProcedureFromPatient, // ✨ Importar a função de deletar procedimento
  checkout as apiCheckout, // ✨ Import checkout
} from '@/api/patients'
import { apiMessage, parseApiError } from '@/utils/apiError'


export const usePatientsStore = defineStore('patients', () => {
  // STATE
  const allPatients = ref([]) // ✨ INICIALIZADO COMO ARRAY VAZIO (CRUCIAL)
  const professionalCount = ref(0)
  const professionalOptions = ref([])
  let listRequestSeq = 0
  let listFilters = {}
  const searchResults = ref([])
  const selectedPatient = ref(null)
  const isLoading = ref(false)
  const error = ref(null)
  const pagination = ref({
    total: 0,
    page: 1,
    pages: 1,
    limit: 10,
  })
  let searchRequestSeq = 0

  // Estado para aniversariantes do mês
  const birthdayPatients = ref([])

  // ACTIONS

  /**
   * ✨ 3. NOVA ACTION: Busca a lista paginada de pacientes.
   */
  async function fetchAllPatients(page = 1, limit = 10, filters = listFilters) {
    if (!usePermissionsStore().mayRequest('pacientes.view')) return { success: true }
    listFilters = { ...filters }
    const requestSeq = ++listRequestSeq
    isLoading.value = true
    error.value = null
    try {
      const response = await apiGetAllPatients({ ...filters, page, limit })
      if (requestSeq !== listRequestSeq) return { success: false, stale: true }

      // ✨ AQUI ESTÁ A CORREÇÃO PRINCIPAL ✨
      // Atribuímos o array de pacientes (response.data.data) ao nosso estado.
      allPatients.value = response.data.data
      professionalCount.value = response.data.professionalCount || 0
      professionalOptions.value = response.data.professionalOptions || []

      // E guardamos as informações de paginação.
      pagination.value = {
        total: response.data.total,
        page: response.data.page,
        pages: response.data.pages,
        limit: response.data.limit,
      }
      return { success: true }
    } catch (err) {
      if (requestSeq !== listRequestSeq) return { success: false, stale: true }
      error.value = apiMessage(err, 'Não foi possível carregar os pacientes. Confira a internet e tente de novo.')
      allPatients.value = [] // Em caso de erro, garante que seja um array vazio
      console.error('Falha em fetchAllPatients:', err)
      return { success: false, error: error.value }
    } finally {
      if (requestSeq === listRequestSeq) isLoading.value = false
    }
  }

  async function searchPatients(query) {
    if (!usePermissionsStore().mayRequest('pacientes.view')) return
    const term = String(query || '').trim()
    const requestSeq = ++searchRequestSeq

    if (!term) {
      searchResults.value = []
      isLoading.value = false
      error.value = null
      return
    }
    isLoading.value = true
    error.value = null
    try {
      const response = await apiSearchPatients(term)
      if (requestSeq === searchRequestSeq) {
        searchResults.value = response.data.data || []
      }
    } catch (err) {
      if (requestSeq === searchRequestSeq) {
        error.value = apiMessage(err, 'Não foi possível buscar os pacientes. Tente de novo.')
        searchResults.value = []
      }
      console.error('Falha em searchPatients:', err)
    } finally {
      if (requestSeq === searchRequestSeq) {
        isLoading.value = false
      }
    }
  }

  async function createPatient(patientData) {
    isLoading.value = true
    this.error = null
    try {
      const response = await apiCreatePatient(patientData)
      // Recarrega a lista para refletir a adição
      await fetchAllPatients(1, pagination.value.limit)
      return { success: true, data: response.data }
    } catch (err) {
      this.error = apiMessage(err, 'Não foi possível cadastrar o paciente. Confira a internet e tente de novo.')
      console.error('Falha em createPatient:', err)
      return { success: false, error: this.error, fieldErrors: parseApiError(err).fields || {} }
    } finally {
      this.isLoading = false
    }
  }

  async function fetchPatientById(patientId) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiGetPatientById(patientId)
      selectedPatient.value = response.data
      return { success: true, data: response.data }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível abrir o paciente. Confira a internet e tente de novo.')
      console.error('Falha em fetchPatientById:', err)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function updatePatient(patientId, patientData) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiUpdatePatient(patientId, patientData)
      selectedPatient.value = response.data
      return { success: true, data: response.data }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível salvar o paciente. Confira a internet e tente de novo.')
      console.error('Falha em updatePatient:', err)
      return { success: false, error: error.value, fieldErrors: parseApiError(err).fields || {} }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * ✨ 6. NOVA ACTION: Exclui um paciente.
   */
  async function deletePatient(patientId) {
    isLoading.value = true
    error.value = null
    try {
      const { data } = await apiDeletePatient(patientId)
      // Remove o paciente da lista local para atualização imediata da UI
      allPatients.value = allPatients.value.filter((p) => p._id !== patientId)
      pagination.value.total-- // Decrementa o total

      // Se a página atual ficar vazia, busca a página anterior para evitar uma página em branco
      if (allPatients.value.length === 0 && pagination.value.page > 1) {
        await fetchAllPatients(pagination.value.page - 1)
      }

      return { success: true, cancelledAppointments: data?.cancelledAppointments || 0 }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível excluir o paciente. Tente novamente.')
      console.error('Falha em deletePatient:', err)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  // Busca pacientes que fazem aniversário no mês atual
  async function fetchBirthdayPatients() {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiGetBirthdayPatients()
      // A resposta vem com paginação: { total, page, pages, limit, data: [...] }
      birthdayPatients.value = response.data.data || []
      return { success: true }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível carregar os aniversariantes. Tente de novo.')
      birthdayPatients.value = []
      console.error('Falha em fetchBirthdayPatients:', err)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  // Adicionar procedimento ao paciente
  async function addProcedureToPatient(patientId, procedureData) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiAddProcedureToPatient(patientId, procedureData)
      const updatedPatient = response.data
      // Atualiza o paciente selecionado com os novos dados retornados
      selectedPatient.value = updatedPatient
      return { success: true, data: updatedPatient }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível adicionar o procedimento. Tente novamente.')
      console.error('Falha em addProcedureToPatient:', err)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }


  // Checkout - Finalizar atendimento com pagamento
  async function checkout(checkoutData) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiCheckout(checkoutData)
      return { success: true, data: response.data }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível finalizar o atendimento. Tente novamente.')
      console.error('Falha em checkout:', err)
      // cause: erro original para a tela explicar o motivo (offline, servidor, validação).
      return { success: false, error: error.value, cause: err }
    } finally {
      isLoading.value = false
    }
  }

  // Remove procedimento do paciente
  async function removeProcedureFromPatient(patientId, procedureId) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiDeleteProcedureFromPatient(patientId, procedureId)
      // Atualiza o paciente selecionado com os novos dados retornados (que já vem sem o procedimento)
      selectedPatient.value = response.data
      return { success: true }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível remover o procedimento. Tente novamente.')
      console.error('Falha em removeProcedureFromPatient:', err)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  // RETURN
  return {
    allPatients,
    professionalCount,
    professionalOptions,
    searchResults,
    selectedPatient,
    pagination, // ✨ 4. Expor o estado da paginação
    isLoading,
    error,
    birthdayPatients,
    createPatient,
    searchPatients,
    fetchPatientById,
    updatePatient,
    deletePatient, // ✨ 7. Expor a nova action
    fetchAllPatients, // ✨ 5. Expor a nova action
    fetchBirthdayPatients,
    addProcedureToPatient,
    checkout, // ✨ Export checkout
    removeProcedureFromPatient,
  }
})
