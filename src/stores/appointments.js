import { usePermissionsStore } from '@/stores/permissions'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { format } from 'date-fns'
import {
  createAppointment as apiCreateAppointment,
  updateAppointment as apiUpdateAppointment,
  rescheduleAppointment as apiRescheduleAppointment,
  getAppointments as apiGetAppointments,
  getAppointmentById as apiGetAppointmentById,
  deleteAppointment as apiDeleteAppointment,
  getPatientAppointments as apiGetPatientAppointments,
} from '@/api/appointments'
import { useToast } from '@/lib/toast'
import { apiMessage } from '@/utils/apiError'
import { useDashboardStore } from './dashboard'
import { createSharedRequest } from '@/utils/sharedRequest'

export const useAppointmentsStore = defineStore('appointments', () => {
  // Falha ao carregar não pode parecer agenda vazia.
  const warn = (error, fallback) => useToast().error(apiMessage(error, fallback))
  const appointments = ref([])
  const patientAppointments = ref([])
  const isLoading = ref(false)

  // State dedicado para agendamentos do dia (AppointmentsView)
  const todayAppointments = ref([])
  const isTodayLoading = ref(false)

  const currentStartDate = ref(null)
  const currentEndDate = ref(null)

  // A tela e a loja pedem a agenda depois de gravar: as duas usam a mesma busca.
  const agendaRequest = createSharedRequest()

  function fetchAppointmentsByDate(startDate, endDate) {
    currentStartDate.value = startDate
    currentEndDate.value = endDate
    return agendaRequest.run(`${startDate}|${endDate || startDate}`, (isLatest) => loadAppointments(startDate, endDate, isLatest))
  }

  async function loadAppointments(startDate, endDate, isLatest) {
    isLoading.value = true
    try {
      const params = { startDate, endDate: endDate || startDate }
      const response = await apiGetAppointments(params)
      if (!isLatest()) return

      if (Array.isArray(response.data)) {
        appointments.value = response.data
      } else {
        console.warn('API de agendamentos não retornou um array.')
        appointments.value = []
      }
    } catch (error) {
      if (!isLatest()) return
      console.error('Erro ao buscar agendamentos:', error)
      appointments.value = []
      warn(error, 'Não foi possível carregar a agenda. Confira a internet e atualize a página.')
    } finally {
      if (isLatest()) isLoading.value = false
    }
  }

  /** O período aberto, sem mexer na tela (docs/tempo-real.md#agenda). Quem chama mostra com `showAppointments`. */
  function peekAppointments() {
    const [startDate, endDate] = [currentStartDate.value, currentEndDate.value]
    if (!startDate) return null
    return agendaRequest.peek(
      async () => (await apiGetAppointments({ startDate, endDate: endDate || startDate })).data,
      () => !isLoading.value && currentStartDate.value === startDate && currentEndDate.value === endDate,
    )
  }
  function showAppointments(list) { appointments.value = list }

  function peekToday() {
    const day = format(new Date(), 'yyyy-MM-dd')
    return agendaRequest.peek(async () => (await apiGetAppointments({ startDate: day, endDate: day })).data, () => !isTodayLoading.value)
  }
  function showToday(list) { todayAppointments.value = list }

  // Função dedicada para buscar apenas os agendamentos de hoje
  async function fetchTodayAppointments() {
    isTodayLoading.value = true
    try {
      // Usa a data local ao invés de UTC para evitar problemas de timezone
      const today = new Date()
      const year = today.getFullYear()
      const month = String(today.getMonth() + 1).padStart(2, '0')
      const day = String(today.getDate()).padStart(2, '0')
      const localDate = `${year}-${month}-${day}` // YYYY-MM-DD em horário local
      const response = await apiGetAppointments({ startDate: localDate, endDate: localDate })

      if (Array.isArray(response.data)) {
        todayAppointments.value = response.data
      } else {
        console.warn('API de agendamentos não retornou um array.')
        todayAppointments.value = []
      }
    } catch (error) {
      console.error('Erro ao buscar agendamentos de hoje:', error)
      todayAppointments.value = []
      warn(error, 'Não foi possível carregar os atendimentos de hoje.')
    } finally {
      isTodayLoading.value = false
    }
  }

  // ✨ Função para buscar um agendamento específico pelo ID
  async function fetchAppointmentById(appointmentId) {
    isLoading.value = true
    try {
      const response = await apiGetAppointmentById(appointmentId)
      return { success: true, data: response.data }
    } catch (error) {
      console.error('Erro ao buscar agendamento:', error)
      return { success: false, error }
    } finally {
      isLoading.value = false
    }
  }

  async function createAppointment(appointmentData) {
    isLoading.value = true
    try {
      await apiCreateAppointment(appointmentData)
      agendaRequest.changed()
      const dashboardStore = useDashboardStore()
      dashboardStore.fetchDashboardStats()

      if (currentStartDate.value) {
        fetchAppointmentsByDate(currentStartDate.value, currentEndDate.value)
      }

      return { success: true }
    } catch (error) {
      console.error('Erro ao criar agendamento:', error)
      return { success: false, error }
    } finally {
      isLoading.value = false
    }
  }

  async function updateAppointment(appointmentId, appointmentData, options = {}) {
    if (options.setLoading !== false) {
      isLoading.value = true
    }
    try {
      await apiUpdateAppointment(appointmentId, appointmentData)
      agendaRequest.changed()

      if (options.refetch !== false && currentStartDate.value) {
        await fetchAppointmentsByDate(currentStartDate.value, currentEndDate.value)
      }

      return { success: true }
    } catch (error) {
      console.error('Erro ao atualizar agendamento:', error)
      return { success: false, error }
    } finally {
      if (options.setLoading !== false) {
        isLoading.value = false
      }
    }
  }

  async function rescheduleAppointment(appointmentId, appointmentData) {
    isLoading.value = true
    try {
      await apiRescheduleAppointment(appointmentId, appointmentData)
      agendaRequest.changed()

      if (currentStartDate.value) {
        fetchAppointmentsByDate(currentStartDate.value, currentEndDate.value)
      }

      return { success: true }
    } catch (error) {
      console.error('Erro ao reagendar agendamento:', error)
      return { success: false, error }
    } finally {
      isLoading.value = false
    }
  }

  function updateLocalStatus(appointmentId, newStatus) {
    const todayIndex = todayAppointments.value.findIndex(a => a._id === appointmentId)
    if (todayIndex !== -1) {
      todayAppointments.value[todayIndex].status = newStatus
    }

    const index = appointments.value.findIndex(a => a._id === appointmentId)
    if (index !== -1) {
      appointments.value[index].status = newStatus
    }
  }

  async function updateAppointmentStatus(appointmentId, status, options = {}) {
    try {
      await apiUpdateAppointment(appointmentId, { status })
      agendaRequest.changed()
      const dashboardStore = useDashboardStore()
      dashboardStore.fetchDashboardStats()

      if (options.refetch !== false && currentStartDate.value) {
        await fetchAppointmentsByDate(currentStartDate.value, currentEndDate.value)
      }

      return { success: true }
    } catch (error) {
      console.error('Erro ao atualizar status do agendamento:', error)
      return { success: false, error }
    }
  }

  async function fetchAppointmentsByPatient(patientId) {
    if (!usePermissionsStore().mayRequest('agenda.view', 'atendimentos.view')) {
      patientAppointments.value = []
      return { success: true, data: [] }
    }
    isLoading.value = true
    try {
      const response = await apiGetPatientAppointments(patientId)
      patientAppointments.value = response.data
      return { success: true, data: response.data }
    } catch (error) {
      console.error('Erro ao buscar atendimentos do paciente:', error)
      patientAppointments.value = []
      warn(error, 'Não foi possível carregar os atendimentos do paciente.')
      return { success: false, error }
    } finally {
      isLoading.value = false
    }
  }

  async function deleteAppointment(appointmentId) {
    isLoading.value = true
    try {
      await apiDeleteAppointment(appointmentId)
      agendaRequest.changed()

      // Remove from lists
      todayAppointments.value = todayAppointments.value.filter(a => a._id !== appointmentId)
      appointments.value = appointments.value.filter(a => a._id !== appointmentId)

      const dashboardStore = useDashboardStore()
      dashboardStore.fetchDashboardStats()

      return { success: true }
    } catch (error) {
      console.error('Erro ao excluir agendamento:', error)
      return { success: false, error }
    } finally {
      isLoading.value = false
    }
  }

  return {
    isLoading,
    appointments,
    // State e funções dedicadas para agendamentos do dia
    todayAppointments,
    isTodayLoading,
    fetchTodayAppointments,
    peekAppointments,
    showAppointments,
    peekToday,
    showToday,
    // Funções existentes
    fetchAppointmentsByDate,
    fetchAppointmentById,
    createAppointment,
    updateAppointment,
    rescheduleAppointment,
    updateAppointmentStatus,
    updateLocalStatus,
    fetchAppointmentsByPatient,
    deleteAppointment,
    patientAppointments
  }
})
