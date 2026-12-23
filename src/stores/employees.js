import { usePermissionsStore } from '@/stores/permissions'
import { useClinicStore } from '@/stores/clinic'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  getEmployeesAndInvites as apiGetEmployees,
  getFormerProfessionals as apiGetFormerProfessionals,
  inviteEmployee as apiInviteEmployee,
  deactivateEmployee as apiDeactivateEmployee,
  updateEmployeeRole as apiUpdateEmployeeRole,
  cancelInvitation as apiCancelInvitation,
  renewInvitation as apiRenewInvitation,
} from '@/api/employees'

// A API devolve a mensagem pronta em português. Sem resposta (queda de conexão),
// usa o texto de apoio explicando o que não foi feito e o próximo passo.
function messageFrom(err, fallback) {
  return err?.response?.data?.message || fallback
}

export const useEmployeesStore = defineStore('employees', () => {
  const activeEmployees = ref([])
  const pendingInvitations = ref([])
  // Recusados nos últimos 30 dias
  const declinedInvitations = ref([])
  // Já atenderam e não estão mais na equipe: só para filtros de consulta.
  const formerProfessionals = ref([])
  let formerRequest = null
  const isLoading = ref(false)
  const error = ref(null)

  async function fetchEmployees() {
    if (!usePermissionsStore().mayRequest('equipe.view', 'agenda.view')) return { success: true }
    isLoading.value = true
    error.value = null
    try {
      const response = await apiGetEmployees()
      activeEmployees.value = response.data.activeEmployees || []
      pendingInvitations.value = response.data.pendingInvitations || []
      declinedInvitations.value = response.data.declinedInvitations || []
      return { success: true }
    } catch (err) {
      error.value = messageFrom(
        err,
        'Não foi possível carregar a equipe agora. Verifique sua conexão e tente novamente.',
      )
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  /** Telas com dois filtros montados ao mesmo tempo dividem o mesmo pedido. */
  function fetchFormerProfessionals() {
    if (!usePermissionsStore().mayRequest('agenda.view', 'atendimentos.view', 'pacientes.view', 'financeiro.view')) return Promise.resolve({ success: true })
    formerRequest ??= apiGetFormerProfessionals()
      .then((people) => { formerProfessionals.value = people || []; return { success: true } })
      .catch((err) => ({ success: false, error: messageFrom(err, 'Não foi possível carregar quem já saiu da equipe. O filtro mostra só a equipe atual; atualize a tela para tentar de novo.') }))
      .finally(() => { formerRequest = null })
    return formerRequest
  }

  async function inviteEmployee(invitationData) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiInviteEmployee(invitationData)
      await fetchEmployees() // Re-fetch para atualizar a lista de pendentes
      return { success: true, data: response.data }
    } catch (err) {
      error.value = messageFrom(
        err,
        'Não foi possível criar o convite. Verifique sua conexão e tente novamente.',
      )
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  // Após uma ação, recarrega a lista sem piscar o esqueleto de carregamento.
  async function refreshSilently() {
    try {
      const response = await apiGetEmployees()
      activeEmployees.value = response.data.activeEmployees || []
      pendingInvitations.value = response.data.pendingInvitations || []
      declinedInvitations.value = response.data.declinedInvitations || []
    } catch {
      // A ação já foi concluída; a lista será atualizada na próxima abertura.
    }
  }

  async function deactivateEmployee(employeeId) {
    try {
      const response = await apiDeactivateEmployee(employeeId)
      // A foto de quem saiu some na hora, sem esperar a próxima atualização da conta.
      const clinic = useClinicStore().currentClinic
      if (clinic?.staff) clinic.staff = clinic.staff.filter((member) => String(member._id) !== String(employeeId))
      await refreshSilently()
      return { success: true, futureAppointments: response?.data?.futureAppointments || 0 }
    } catch (err) {
      return {
        success: false,
        error: messageFrom(
          err,
          'Não foi possível remover o membro da equipe. Verifique sua conexão e tente novamente.',
        ),
      }
    }
  }

  async function updateEmployeeRole(employeeId, role) {
    try {
      await apiUpdateEmployeeRole(employeeId, role)
      await refreshSilently()
      return { success: true }
    } catch (err) {
      return {
        success: false,
        error: messageFrom(
          err,
          'Não foi possível alterar o cargo. Verifique sua conexão e tente novamente.',
        ),
      }
    }
  }

  async function cancelPendingInvitation(inviteId) {
    try {
      await apiCancelInvitation(inviteId)
      await refreshSilently()
      return { success: true }
    } catch (err) {
      return {
        success: false,
        error: messageFrom(
          err,
          'Não foi possível cancelar o convite. Verifique sua conexão e tente novamente.',
        ),
      }
    }
  }

  async function renewInvitation(inviteId) {
    try {
      const response = await apiRenewInvitation(inviteId)
      await refreshSilently()
      return { success: true, token: response?.data?.invitationToken }
    } catch (err) {
      return { success: false, error: messageFrom(err, 'Não foi possível renovar o convite. Verifique sua conexão e tente novamente.') }
    }
  }

  return {
    formerProfessionals,
    fetchFormerProfessionals,
    activeEmployees,
    pendingInvitations,
    declinedInvitations,
    isLoading,
    error,
    fetchEmployees,
    inviteEmployee,
    deactivateEmployee,
    updateEmployeeRole,
    cancelPendingInvitation,
    renewInvitation,
  }
})
