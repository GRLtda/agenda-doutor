<script setup>
import { usePermissions } from '@/composables/usePermissions'
import { computed, ref, onUnmounted, nextTick, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listUnits, getUnit, formatUnitAddress } from '@/api/units'
import { useAppointmentsStore } from '@/stores/appointments'
import { useAuthStore } from '@/stores/auth'
import { useToast } from 'vue-toastification'
import {
  X,
  Calendar,
  Phone,
  Mail,
  Check,
  XCircle,
  MessageSquare,
  FileText,
  Activity,
  ChevronLeft,
  ChevronRight,
  MapPin,
  User,
  MessageCircle,
  ExternalLink,
  Play,
  Bell,
  RotateCw,
  CalendarClock,
  AlertCircle,
  Pencil,
  Save,
  Trash2 // ✨ Import Trash2 icon
} from 'lucide-vue-next'
import { useStatusBadge } from '@/composables/useStatusBadge.js'
import { formatPhone } from '@/directives/phone-mask.js'
import AppButton from '@/components/global/AppButton.vue'
import SideDrawer from '@/components/global/SideDrawer.vue'
import WorkflowRunsTable from '@/components/pages/workflows/WorkflowRunsTable.vue'
import WorkflowRunDetails from '@/components/pages/workflows/WorkflowRunDetails.vue'
import workflowsApi from '@/api/workflows'
import { useWorkflowPolling } from '@/composables/useWorkflowPolling'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPhoneDisplay from '@/components/global/PatientPhoneDisplay.vue'
import CancelAppointmentSheet from '@/components/pages/dashboard/CancelAppointmentSheet.vue'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()

const props = defineProps({
  event: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  hasPrevious: { type: Boolean, default: false },
  hasNext: { type: Boolean, default: false },
  currentIndex: { type: Number, default: 0 },
  totalCount: { type: Number, default: 0 },
})

const emit = defineEmits(['close', 'edit', 'previous', 'next', 'return', 'reschedule', 'retry'])

const appointmentsStore = useAppointmentsStore()
const authStore = useAuthStore()
const toast = useToast()
const router = useRouter()

const patient = computed(() => props.event?.originalEvent?.patient || {})
const appointment = computed(() => props.event?.originalEvent || {})
const executionsOpen = ref(false)
const selectedExecution = ref(null)
const executionsHeading = ref(null)
watch(selectedExecution, () => nextTick(() => executionsHeading.value?.querySelector('button')?.focus()))
const executionsRevision = ref(0)
const { data: executionSummary, refresh: refreshExecutions } = useWorkflowPolling(() => appointment.value._id, async () => {
  if (!appointment.value._id || props.loading || props.error) return null
  return (await workflowsApi.getRuns({ appointmentId: appointment.value._id, limit: 1 })).data.data
})
watch(() => appointment.value._id, () => { executionsOpen.value = false; selectedExecution.value = null })
function closeExecutions() {
  if (selectedExecution.value) selectedExecution.value = null
  else executionsOpen.value = false
}
function executionChanged() { executionsRevision.value++; refreshExecutions() }
function toggleExecutions() { executionsOpen.value = !executionsOpen.value }
const location = ref(null)
const locationError = ref('')
const locationCount = ref(0)
async function loadLocation() {
  const id = appointment.value._id
  if (!id) return
  const unitId = appointment.value.unitId?._id || appointment.value.unitId
  location.value = null; locationError.value = ''; locationCount.value = 0
  try {
    const { data } = await listUnits()
    if (id !== appointment.value._id) return
    locationCount.value = data.units.length
    let unit = data.units.find(item => item._id === (unitId || data.defaultUnitId))
    if (unitId && !unit) unit = (await getUnit(unitId)).data
    if (id !== appointment.value._id) return
    location.value = unit || { name: 'Endereço padrão da clínica', address: data.legacyAddress || {} }
  } catch { if (id === appointment.value._id) locationError.value = 'Não foi possível carregar o local de atendimento.' }
}
watch(() => [appointment.value._id, appointment.value.unitId], loadLocation, { immediate: true })

const badgeInfo = computed(() => {
  return useStatusBadge(props.event.originalEvent.status)
})

const sortedTimeline = computed(() => {
  const timeline = props.event.originalEvent?.timeline || []
  return [...timeline].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
})

const isReturn = computed(() => {
  return props.event.originalEvent?.isReturn === true
})

const reasonDraft = ref('')
const reasonTextarea = ref(null)
const isEditingReason = ref(false)
const isSavingReason = ref(false)
const showReasonPastConfirm = ref(false)

const currentReason = computed(() => appointment.value?.notes || '')
const normalizedCurrentReason = computed(() => currentReason.value.trim())
const normalizedReasonDraft = computed(() => reasonDraft.value.trim())
const hasReasonChanges = computed(() => normalizedReasonDraft.value !== normalizedCurrentReason.value)
const isPastAppointment = computed(() => {
  const endTime = appointment.value?.endTime || props.event?.end
  if (!endTime) return false

  const endDate = new Date(endTime)
  if (isNaN(endDate.getTime())) return false

  return endDate < new Date()
})
const requiresReasonEditConfirmation = computed(() => {
  return appointment.value?.status === 'Realizado' || isPastAppointment.value
})

function startReasonEdit() {
  reasonDraft.value = currentReason.value
  isEditingReason.value = true
  showReasonPastConfirm.value = false
  nextTick(adjustReasonTextareaHeight)
}

function cancelReasonEdit() {
  reasonDraft.value = ''
  isEditingReason.value = false
  showReasonPastConfirm.value = false
}

function adjustReasonTextareaHeight() {
  const textarea = reasonTextarea.value
  if (!textarea) return

  textarea.style.height = 'auto'
  textarea.style.height = `${textarea.scrollHeight}px`
}

function handleReasonInput() {
  showReasonPastConfirm.value = false
  adjustReasonTextareaHeight()
}

async function saveReason({ confirmedPastEdit = false } = {}) {
  if (isSavingReason.value || !hasReasonChanges.value) return

  if (requiresReasonEditConfirmation.value && !confirmedPastEdit) {
    showReasonPastConfirm.value = true
    return
  }

  const appointmentId = appointment.value?._id
  if (!appointmentId) {
    toast.error('Não foi possível identificar o agendamento.')
    return
  }

  try {
    isSavingReason.value = true
    const nextNotes = normalizedReasonDraft.value
    const result = await appointmentsStore.updateAppointment(appointmentId, { notes: nextNotes })

    if (!result.success) {
      throw result.error || new Error('Falha ao atualizar')
    }

    if (appointment.value) {
      appointment.value.notes = result.data?.notes ?? nextNotes
      if (result.data?.timeline) {
        appointment.value.timeline = result.data.timeline
      }
    }

    toast.success('Motivo/queixa atualizado.')
    cancelReasonEdit()
  } catch (error) {
    console.error('Erro ao atualizar motivo/queixa:', error)
    toast.error(error?.response?.data?.message || 'Erro ao atualizar motivo/queixa.')
  } finally {
    isSavingReason.value = false
  }
}

watch(reasonDraft, () => {
  if (isEditingReason.value) nextTick(adjustReasonTextareaHeight)
})

const isConfirmingCancel = ref(false)
const cancelConfirmTimer = ref(null)

function clearCancelTimer() {
  if (cancelConfirmTimer.value) {
    clearTimeout(cancelConfirmTimer.value)
    cancelConfirmTimer.value = null
  }
}

function formatDate(dateString) {
  try {
    const date = new Date(dateString)
    const datePart = date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      timeZone: 'America/Sao_Paulo'
    })
    const timePart = date.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'America/Sao_Paulo'
    })

    return `${datePart} - ${timePart}`
  } catch (error) {
    return 'Data inválida'
  }
}

function formatTimelineDate(dateString) {
  try {
    const date = new Date(dateString)
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch (error) {
    return ''
  }
}

function goToPatient() {
  if (patient.value && patient.value._id) {
    emit('close')
    router.push(`/pacientes/${patient.value._id}`)
  } else {
    toast.info('Este agendamento não parece ter um paciente vinculado.')
  }
}

async function updateStatus(status) {
  const appointmentId = props.event.originalEvent._id
  const success = await appointmentsStore.updateAppointmentStatus(appointmentId, status)
  if (success) {
    toast.success(`Status atualizado para: ${status}`)
    emit('close')
  } else {
    toast.error('Erro ao atualizar status.')
  }
}

const showCancelInput = ref(false)
const isCancelling = ref(false)

const cancellationConfig = computed(() => {
  return authStore.user?.clinic?.config?.cancellationReason || 'opcional'
})

async function handleCancelClick() {
  const requirement = cancellationConfig.value

  if (requirement === 'desativado') {
    return performCancellation('')
  }

  showCancelInput.value = true
}

async function performCancellation(reasonToCancel) {
  try {
    isCancelling.value = true

    const appointmentId = props.event.originalEvent._id

    const payload = { status: 'Cancelado' }
    if (reasonToCancel && String(reasonToCancel).trim()) {
        payload.cancellationReason = String(reasonToCancel).trim()
    }

    const result = await appointmentsStore.updateAppointment(appointmentId, payload)

    if (result.success) {
        toast.success('Agendamento cancelado com sucesso.')
        showCancelInput.value = false
        emit('close')
    } else {
        throw new Error('Falha ao atualizar')
    }
  } catch (error) {
    console.error('Erro ao cancelar:', error)
    toast.error('Erro ao cancelar agendamento.')
  } finally {
    isCancelling.value = false
  }
}

function cancelCancellation() {
    showCancelInput.value = false
}

async function handleCancelConfirm(reason) {
  const requirement = cancellationConfig.value
  if (requirement === 'obrigatorio' && (!reason || !String(reason).trim())) {
    toast.warning('Por favor, informe o motivo do cancelamento.')
    return
  }
  await performCancellation(reason)
}

const isDeleteConfirming = ref(false)
let deleteTimeout = null

function handleDeleteClick() {
  if (isDeleteConfirming.value) {
    confirmDelete()
  } else {
    isDeleteConfirming.value = true
    if (deleteTimeout) clearTimeout(deleteTimeout)
    deleteTimeout = setTimeout(() => {
      isDeleteConfirming.value = false
      deleteTimeout = null
    }, 3000)
  }
}

async function confirmDelete() {
  if (deleteTimeout) clearTimeout(deleteTimeout)
  isDeleteConfirming.value = false

  const result = await appointmentsStore.deleteAppointment(props.event.originalEvent._id)
  if (result.success) {
    toast.success('Agendamento excluído.')
    emit('close')
  } else {
    toast.error('Erro ao excluir agendamento.')
  }
}

onUnmounted(() => {
  clearCancelTimer()
  if (deleteTimeout) clearTimeout(deleteTimeout)
})

async function handleStartService() {
  const appointmentId = props.event.originalEvent._id

    emit('close')

    if (patient.value && patient.value._id) {
      router.push({
        name: 'atendimento-em-andamento',
        params: {
          appointmentId: appointmentId,
          patientId: patient.value._id
        }
      })
    } else {
      toast.warning('Não foi possível redirecionar: Paciente não identificado.')
    }
}

async function handleContinueService() {
  const appointmentId = props.event.originalEvent._id

    emit('close')

    if (patient.value && patient.value._id) {
      router.push({
        name: 'atendimento-em-andamento',
        params: {
          appointmentId: appointmentId,
          patientId: patient.value._id
        }
      })
    } else {
      toast.warning('Não foi possível redirecionar: Paciente não identificado.')
    }
}

function handleFinishService() {
  updateStatus('Realizado')
}

function handleApprove() {
  updateStatus('Confirmado')
}

</script>

<template>
  <SideDrawer :secondary-open="executionsOpen" secondary-label="Execuções do atendimento" @close-secondary="closeExecutions" @close="$emit('close')">
    <template #secondary>
      <header ref="executionsHeading" class="executions-heading"><div class="executions-heading-title"><span class="executions-heading-icon"><Activity :size="19" /></span><div><h2>{{ selectedExecution ? 'Detalhes da execução' : 'Execuções do atendimento' }}</h2><p>Automações vinculadas a este atendimento</p></div></div><AppButton variant="outline" size="sm" :aria-label="selectedExecution ? 'Voltar à lista' : 'Voltar ao atendimento'" @click="closeExecutions"><ChevronLeft :size="14" />Voltar</AppButton></header>
      <div v-if="selectedExecution" class="execution-detail-scroll"><WorkflowRunDetails :run-id="selectedExecution" @changed="executionChanged" @view-appointment="executionsOpen = false" /></div>
      <WorkflowRunsTable v-else :key="executionsRevision" :appointment-id="appointment._id" compact @select="selectedExecution = $event" />
    </template>
    <template #header>
      <header class="drawer-header">
        <div class="header-left">
          <h2>Detalhes do Agendamento</h2>
          <span v-if="appointment._id" class="appointment-id">ID #{{ appointment._id.slice(-6).toUpperCase() }}</span>
        </div>
        <div class="header-right">
          <button v-if="!loading && !error && executionSummary?.pagination.total > 0" class="nav-btn executions-toggle" :class="{ active: executionsOpen }" :aria-expanded="executionsOpen" :aria-label="executionsOpen ? 'Recolher execuções' : 'Ver execuções'" :title="executionsOpen ? 'Recolher execuções' : 'Ver execuções'" @click="toggleExecutions"><Activity :size="16" /></button>
          <button @click="$emit('close')" class="mobile-close-btn">
            <X :size="24" />
          </button>
           <!-- Paginação visual -->
          <div v-if="!loading && !error" class="pagination-controls">
            <span class="page-info">{{ currentIndex + 1 }} de {{ totalCount }}</span>
            <div class="nav-buttons">
              <button
                class="nav-btn"
                :disabled="!hasPrevious"
                @click="$emit('previous')"
                title="Anterior"
              >
                <ChevronLeft :size="16" />
              </button>
              <button
                class="nav-btn"
                :disabled="!hasNext"
                @click="$emit('next')"
                title="Próximo"
              >
                <ChevronRight :size="16" />
              </button>
            </div>
          </div>
        </div>
      </header>
    </template>

    <template #default>
      <div v-if="loading" class="details-loading" role="status" aria-label="Carregando detalhes do agendamento" aria-busy="true">
        <AppSkeleton width="45%" height="20px" />
        <div class="loading-patient"><AppSkeleton width="48px" height="48px" border-radius="50%" /><div><AppSkeleton width="75%" /><AppSkeleton width="90%" height="12px" /></div></div>
        <AppSkeleton height="90px" />
        <AppSkeleton width="60%" height="20px" />
        <AppSkeleton height="150px" />
        <AppSkeleton height="100px" />
      </div>
      <div v-else-if="error" class="details-loading" role="alert"><p>{{ error }}</p><AppButton variant="outline" @click="$emit('retry')">Tentar novamente</AppButton></div>
      <template v-else-if="event">
      <!-- Personal Detail -->
      <section class="section">
        <h3 class="section-title">Dados do Paciente</h3>
        <div class="patient-card">
          <div class="patient-avatar">
            <img v-if="patient.photoUrl" :src="patient.photoUrl" alt="Patient" />
            <span v-else>{{ patient.name.charAt(0) }}</span>
          </div>
          <div class="patient-info">
            <h4 @click="goToPatient" class="patient-name">{{ patient.name }}</h4>
            <div class="contact-row">
               <div class="contact-item">
                  <Phone :size="14" />
                  <PatientPhoneDisplay :phone="patient.phone" :country-code="patient.countryCode" :show-flag="false" />
               </div>
               <div class="contact-item" v-if="patient.email">
                  <Mail :size="14" />
                  <span>{{ patient.email }}</span>
               </div>
            </div>
          </div>
          <div class="patient-actions">
             <button @click="goToPatient" class="action-btn profile" title="Ver Perfil">
                <ExternalLink :size="18" />
             </button>
          </div>
        </div>
      </section>

      <section v-if="locationCount > 1 || locationError" class="section">
        <div class="location-box">
          <h4 class="location-label"><MapPin :size="16" /> Endereço de atendimento</h4>
          <template v-if="location">
            <p class="location-name">{{ location.name }}</p>
            <p class="location-address">{{ formatUnitAddress(location.address) || 'Endereço não informado' }}</p>
          </template>
          <div v-else-if="locationError" class="location-error" role="alert">
            <span>{{ locationError }}</span>
            <AppButton variant="outline" size="sm" @click="loadLocation">Tentar novamente</AppButton>
          </div>
        </div>
      </section>
      <!-- Reason -->
      <section class="section">
         <div class="reason-box">
            <div class="reason-header">
              <h4 class="reason-title">Motivo / Queixa</h4>
              <button
                v-if="!isEditingReason"
                type="button"
                class="reason-edit-btn"
                title="Editar motivo/queixa"
                @click="startReasonEdit"
              >
                <Pencil :size="14" />
              </button>
            </div>

            <template v-if="isEditingReason">
              <div class="reason-textarea-wrapper">
                <textarea
                  ref="reasonTextarea"
                  v-model="reasonDraft"
                  class="reason-textarea"
                  maxlength="250"
                  rows="1"
                  placeholder="Descreva o motivo da consulta ou a queixa principal do paciente"
                  @input="handleReasonInput"
                ></textarea>
                <span class="reason-counter">{{ reasonDraft.length }}/250</span>
              </div>

              <div
                v-if="showReasonPastConfirm"
                class="reason-confirm-box"
              >
                <AlertCircle :size="18" />
                <div class="reason-confirm-content">
                  <strong>Confirmar alteração?</strong>
                  <p>Este atendimento já passou. Confirme para alterar o motivo/queixa registrado.</p>
                </div>
              </div>

              <div class="reason-edit-actions">
                <AppButton
                  size="sm"
                  variant="default"
                  :disabled="isSavingReason"
                  @click="cancelReasonEdit"
                >
                  Cancelar
                </AppButton>
                <AppButton
                  v-if="showReasonPastConfirm"
                  size="sm"
                  variant="warning"
                  :loading="isSavingReason"
                  @click="saveReason({ confirmedPastEdit: true })"
                >
                  <Check :size="16" />
                  Confirmar alteração
                </AppButton>
                <AppButton
                  v-else
                  size="sm"
                  variant="primary"
                  :loading="isSavingReason"
                  :disabled="!hasReasonChanges"
                  @click="saveReason"
                >
                  <Save :size="16" />
                  Salvar
                </AppButton>
              </div>
            </template>

            <p v-else class="reason-text">
              {{ appointment.notes || 'Nenhuma observação registrada para este agendamento.' }}
            </p>
         </div>
      </section>

      <!-- Booking Information -->
      <section class="section">
         <h3 class="section-title">Informações do Agendamento</h3>
         <div class="booking-info-card">
            <div class="booking-grid">
               <div class="booking-item">
                  <span class="label">Data</span>
                  <div class="value date-time-value">
                     <Calendar :size="14" class="booking-icon icon-blue" />
                     <span class="appointment-date">{{ formatDate(event.start) }}</span>
                  </div>
               </div>
               <div class="booking-item">
                  <span class="label">Tipo</span>
                  <div class="value">
                     <MessageSquare :size="14" class="booking-icon icon-violet" />
                     <span>{{ isReturn ? 'Retorno' : 'Consulta' }}</span>
                  </div>
               </div>
               <div class="booking-item">
                  <span class="label">Status Atual</span>
                  <div :class="['status-pill', badgeInfo.badgeClass]" :style="badgeInfo.badgeStyle">
                     {{ badgeInfo.displayText }}
                  </div>
               </div>

                <div class="booking-item">
                    <span class="label">Profissional</span>
                    <div class="value doctor-name-container">
                        <div class="doctor-avatar-small">
                            <img
                              v-if="appointment.doctor?.profilePhotoUrl"
                              :src="appointment.doctor.profilePhotoUrl"
                              alt="Foto do profissional"
                            />
                            <span v-else>
                              {{ appointment.doctor?.name ? appointment.doctor.name.charAt(0).toUpperCase() : '?' }}
                            </span>
                        </div>
                        <span class="text-truncate" :title="appointment.doctor?.name">
                            {{ appointment.doctor?.name || 'Não atribuído' }}
                        </span>
                    </div>
                </div>
            </div>

            <div v-if="appointment.status === 'Cancelado' && appointment.cancellationReason" class="booking-row mt-4">
                <div class="booking-item full-width">
                    <span class="label text-red-500">Motivo do Cancelamento</span>
                    <div class="value">
                        <span class="reason-content">{{ appointment.cancellationReason }}</span>
                    </div>
                </div>
            </div>
         </div>
      </section>

      <!-- Ações Rápidas -->
      <section class="section">
         <div class="actions-grid">
            <button v-if="can('atendimentos.create')" @click="$emit('return')" class="action-card-btn">
               <div class="icon-box">
                  <RotateCw :size="20" />
               </div>
               <div class="action-text">
                  <span class="action-label">Retorno</span>
                  <span class="action-desc">Agendar nova consulta</span>
               </div>
            </button>
            <button v-if="can('atendimentos.remarcar')" @click="$emit('reschedule')" class="action-card-btn">
               <div class="icon-box">
                  <CalendarClock :size="20" />
               </div>
               <div class="action-text">
                  <span class="action-label">Reagendar</span>
                  <span class="action-desc">Alterar horário atual</span>
               </div>
            </button>
         </div>
      </section>

      <!-- Timeline (History) -->
      <section class="section">
         <h3 class="section-title">Histórico</h3>
         <div v-if="sortedTimeline.length > 0" class="timeline-history">
            <div
              v-for="(item, index) in sortedTimeline"
              :key="item._id || `${item.action}-${item.timestamp}-${index}`"
              class="history-item"
            >
               <div class="history-marker">
                  <Bell v-if="item.action === 'REMINDER_SENT'" :size="12" class="marker-icon" />
                  <Check v-else-if="index > 0" :size="12" class="marker-icon" />
                  <div v-else class="marker-dot"></div>
               </div>
               <div class="history-content">
                  <div class="history-header">
                     <span class="history-date">{{ formatTimelineDate(item.timestamp) }}</span>
                     <span class="history-user" v-if="item.user">por {{ item.user.name }}</span>
                     <span class="history-user" v-else>Sistema</span>
                  </div>
                  <p class="history-description">{{ item.description }}</p>
               </div>
            </div>
         </div>

         <div v-else class="timeline-placeholder">
            <AlertCircle :size="20" />
            <p>Nenhum histórico disponível para este agendamento.</p>
            <span class="sub-text">Pode ser um registro antigo ou incompleto.</span>
         </div>
      </section>

      </template>
    </template>

    <template #footer>
      <footer v-if="!loading && !error && event" class="drawer-footer">

         <AppButton
            v-if="appointment.status === 'Iniciado' && can('atendimentos.iniciar')"
            @click="handleContinueService"
            variant="primary"
         >
            <Play :size="18" />
            Continuar
         </AppButton>
         <AppButton
            v-if="appointment.status !== 'Cancelado' && appointment.status !== 'Realizado' && can('atendimentos.cancelar')"
            @click="handleCancelClick"
            :variant="isConfirmingCancel ? 'dangerous' : 'default'"
         >
            <XCircle :size="18" />
            {{ isConfirmingCancel ? 'Confirmar?' : 'Cancelar' }}
         </AppButton>

         <!-- Se não confirmado, mostra Confirmar -->
         <AppButton
            v-if="appointment.status !== 'Confirmado' && appointment.status !== 'Cancelado' && appointment.status !== 'Realizado' && appointment.status !== 'Em Atendimento' && appointment.status !== 'Iniciado' && can('atendimentos.edit')"
            @click="handleApprove"
            variant="secondary"
         >
            <Check :size="18" />
            Confirmar
         </AppButton>

         <!-- Se Confirmado, mostra Iniciar Atendimento -->
         <AppButton
            v-if="appointment.status === 'Confirmado' && can('atendimentos.iniciar')"
            @click="handleStartService"
            variant="primary"
         >
            <Play :size="18" />
            Iniciar
         </AppButton>


         <!-- ✨ Delete Button -->
         <button
           v-if="can('atendimentos.delete')"
           @click="handleDeleteClick"
           class="btn-delete-modal"
           :class="{ 'confirming': isDeleteConfirming }"
           :title="isDeleteConfirming ? 'Confirmar Exclusão' : 'Excluir Agendamento'"
         >
            <Check v-if="isDeleteConfirming" :size="18" />
            <Trash2 v-else :size="18" />
            <div class="progress-bg"></div>
         </button>
      </footer>
       <!-- Bottom Sheet de Cancelamento (Inside Footer slot to avoid body overflow clipping) -->
      <CancelAppointmentSheet
        v-if="showCancelInput"
        :loading="isCancelling"
        :absolute="true"
        @close="cancelCancellation"
        @confirm="handleCancelConfirm"
      />
    </template>
  </SideDrawer>
</template>

<style scoped>
.executions-toggle{order:2}.header-right .pagination-controls{order:1}.header-right .mobile-close-btn{order:3}.header-right:has(.executions-toggle){gap:8px}.executions-toggle.active{color:#2563eb;background:#eff6ff;border-color:#bfdbfe}.executions-heading-title{display:flex;align-items:center;gap:10px;min-width:0}.executions-heading-icon{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:36px;height:36px;background:#fff;border:1px solid #e5e7eb;border-radius:9px;color:#2563eb}.executions-heading-title p{font-size:.7rem;color:#64748b;margin:3px 0 0}.executions-heading-title h2{font-size:.875rem!important}.executions-heading .app-button{flex-shrink:0}@media(max-width:480px){.executions-heading-title p{display:none}.executions-heading{padding:14px!important}.executions-heading-icon{display:none}}.executions-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px;border-bottom:1px solid #d1d5db;flex-shrink:0}.executions-heading h2{font-size:1rem;font-weight:600;color:#111827}.execution-detail-scroll{flex:1;min-height:0;overflow:auto;padding:20px}
.details-loading { display: flex; flex-direction: column; gap: 1.5rem; padding: 0; }
.loading-patient { display: flex; align-items: center; gap: 1rem; }
.loading-patient > div:first-child { flex-shrink: 0; }
.loading-patient > div:last-child { flex: 1; display: flex; flex-direction: column; gap: .75rem; }
.location-box { background: #f9fafb; padding: 1rem; border: 1px solid #e5e7eb; border-radius: .75rem; }
.location-label { display: flex; align-items: center; gap: .5rem; margin: 0 0 .75rem; font-size: .75rem; font-weight: 600; color: #6b7280; }
.location-label svg { color: var(--azul-principal); }
.location-name { margin: 0 0 .25rem; font-size: .875rem; font-weight: 600; color: #374151; }
.location-address { margin: 0; font-size: .8125rem; line-height: 1.5; color: #6b7280; overflow-wrap: anywhere; }
.location-error { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; font-size: .8125rem; color: #b42318; }
/* Header */
.drawer-header {
  padding: 1.5rem;
  border-bottom: 1px solid #f3f4f6;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-left {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.header-left h2 {
  font-size: 1.125rem;
  font-weight: 700;
  color: #111827;
  margin: 0;
}

.appointment-id {
  font-size: 0.75rem;
  color: #6b7280;
  background: #f3f4f6;
  padding: 0.125rem 0.5rem;
  border-radius: 4px;
  width: fit-content;
  font-weight: 500;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.page-info {
  font-size: 0.875rem;
  color: #6b7280;
  font-weight: 500;
}

.nav-buttons {
  display: flex;
  gap: 0.25rem;
}

.nav-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #e5e7eb;
  background: #fff;
  border-radius: 6px;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.2s;
}

.nav-btn:hover:not(:disabled) {
  background: #f9fafb;
  color: #111827;
  border-color: #d1d5db;
}

.nav-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: #f3f4f6;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  color: #111827;
  margin-bottom: 1rem;
}

/* Patient Card */
.patient-card {
  display: flex;
  gap: 1rem;
  align-items: center;
  padding: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 0.75rem;
  position: relative;
}

.patient-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: #e0e7ff;
  color: #4f46e5;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 1.25rem;
  overflow: hidden;
}
.patient-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.patient-info {
  flex: 1;
  min-width: 0; /* Permite que o texto trunque dentro do flex */
}

.patient-name {
  font-size: 1rem;
  font-weight: 600;
  color: #111827;
  margin: 0 0 0.25rem 0;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.patient-name:hover {
  color: #4f46e5;
}

.contact-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.contact-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: #6b7280;
}

.patient-actions {
  display: flex;
  gap: 0.5rem;
}

.action-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid #e5e7eb;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s;
  color: #6b7280;
}
.action-btn:hover {
  background: #f9fafb;
  border-color: #d1d5db;
  color: #374151;
}
.action-btn.profile:hover {
  background: #eff6ff;
  color: #2563eb;
  border-color: #bfdbfe;
}

/* Reason Box */
.reason-box {
  background: #f9fafb;
  padding: 1rem;
  border-radius: 0.5rem;
}

.reason-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.reason-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: #6b7280;
  margin: 0;
}

.reason-edit-btn {
  width: 28px;
  height: 28px;
  border: 1px solid #e5e7eb;
  border-radius: 0.375rem;
  background: #fff;
  color: #6b7280;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.reason-edit-btn:hover {
  border-color: #bfdbfe;
  background: #eff6ff;
  color: #2563eb;
}

.reason-text {
  font-size: 0.875rem;
  color: #374151;
  line-height: 1.5;
  margin: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
  word-break: break-word;
  white-space: pre-wrap;
}

.reason-textarea-wrapper {
  position: relative;
}

.reason-textarea {
  width: 100%;
  min-height: 96px;
  padding: 0.75rem 0.75rem 1.75rem;
  border: 1px solid #d1d5db;
  border-radius: 0.5rem;
  background: #fff;
  color: #111827;
  font-family: inherit;
  font-size: 0.875rem;
  line-height: 1.5;
  resize: none;
  overflow: hidden;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.reason-textarea:focus {
  outline: none;
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12);
}

.reason-textarea::placeholder {
  color: #9ca3af;
}

.reason-counter {
  position: absolute;
  right: 0.75rem;
  bottom: 0.55rem;
  color: #6b7280;
  font-size: 0.75rem;
  line-height: 1;
  pointer-events: none;
  white-space: nowrap;
}

.reason-confirm-box {
  display: flex;
  gap: 0.75rem;
  margin-top: 0.75rem;
  padding: 0.75rem;
  border: 1px solid #fbbf24;
  border-radius: 0.5rem;
  background: #fffbeb;
  color: #92400e;
}

.reason-confirm-box svg {
  flex-shrink: 0;
  margin-top: 0.125rem;
}

.reason-confirm-content {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.reason-confirm-content strong {
  font-size: 0.8125rem;
  color: #78350f;
}

.reason-confirm-content p {
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.4;
}

.reason-edit-actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

/* Grid Sections */
.grid-2-cols {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.info-block {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.block-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #6b7280;
}
.block-header h4 {
  font-size: 0.75rem;
  font-weight: 600;
  margin: 0;
}

.block-content {
  font-size: 0.875rem;
  color: #111827;
  font-weight: 500;
  margin: 0;
}

.badge-return {
  display: inline-block;
  background: #eff6ff;
  color: #2563eb;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  width: fit-content;
}

/* Booking Info */
.booking-info-card {
  border: 1px solid #e5e7eb;
  border-radius: 0.75rem;
  padding: 1rem;
}

.booking-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem 1.5rem;
}

.booking-row {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
}
.booking-row.mt-4 {
  margin-top: 1rem;
}

.booking-item {
  display: flex;
  flex: 1 1 12rem;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}
.booking-item.full-width {
  width: 100%;
}

.booking-item .label {
  font-size: 0.75rem;
  color: #6b7280;
  line-height: 1.2;
}

.booking-item .value {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: #111827;
  line-height: 1.3;
}

.date-time-value {
  min-height: 28px;
}

.appointment-date {
  overflow-wrap: anywhere;
}

.booking-icon {
  flex-shrink: 0;
}

.icon-blue {
  color: #2563eb;
}

.icon-violet {
  color: #7c3aed;
}

.appointment-time {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  width: fit-content;
  border-radius: 999px;
  background: #eff6ff;
  color: #2563eb;
  padding: 0.1875rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

.appointment-time svg {
  flex-shrink: 0;
}

/* Helper para truncar texto */
.text-truncate {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
  display: inline-block;
  vertical-align: middle;
}

.doctor-name-container {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.doctor-avatar-small {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #e0e7ff;
  color: #4f46e5;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 0.75rem;
  flex-shrink: 0;
  overflow: hidden;
}

.doctor-avatar-small img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.status-pill {
  display: inline-flex;
  padding: 0.25rem 0.75rem;
  border-radius: 99px;
  font-size: 0.75rem;
  font-weight: 600;
  width: fit-content;
}

/* Timeline History Styles */
.timeline-history {
  display: flex;
  flex-direction: column;
  position: relative;
  padding-left: 0.5rem;
}

.history-item {
  display: flex;
  gap: 1rem;
  position: relative;
  padding-bottom: 1.5rem;
}

.history-item:last-child {
  padding-bottom: 0;
}

.history-item:last-child .history-marker::before {
  display: none; /* Hide connecting line for last item */
}

/* Cancel Section */
.cancel-section {
    margin-top: 1rem;
    animation: fadeIn 0.3s ease;
}

.cancel-box {
    background: #fef2f2;
    border: 1px solid #fee2e2;
    border-radius: 0.75rem;
    padding: 1rem;
}

.cancel-textarea {
    width: 100%;
    padding: 0.75rem;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    font-family: inherit;
    font-size: 0.875rem;
    resize: vertical;
    margin-bottom: 1rem;
    transition: all 0.2s;
}

.cancel-textarea:focus {
    outline: none;
    border-color: #ef4444;
    box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.1);
}

.cancel-actions {
    display: flex;
    gap: 0.75rem;
}

.text-red-600 {
    color: #dc2626;
}

.text-gray-500 {
    color: #6b7280;
}

.mb-2 {
    margin-bottom: 0.5rem;
}

.flex-1 {
    flex: 1;
}

@keyframes fadeIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
}

/* Cancel Sheet Styles */
.cancel-sheet-content {
    display: flex;
    flex-direction: column;
}

.warning-box {
    display: flex;
    gap: 0.75rem;
    padding: 0.75rem;
    background-color: #fef2f2;
    border-radius: 0.5rem;
    border: 1px solid #fee2e2;
    align-items: flex-start;
}

.cancel-textarea {
    width: 100%;
    padding: 0.75rem;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    font-family: inherit;
    font-size: 0.875rem;
    resize: none;
    transition: all 0.2s;
    background-color: #fff;
    color: #111827;
}

.cancel-textarea:focus {
    outline: none;
    border-color: #ef4444;
    box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.1);
}

.text-red-500 { color: #ef4444; }
.text-gray-700 { color: #374151; }
.font-medium { font-weight: 500; }
.block { display: block; }
.flex-shrink-0 { flex-shrink: 0; }
.mb-4 { margin-bottom: 1rem; }
.mb-2 { margin-bottom: 0.5rem; }
.flex { display: flex; }
.gap-3 { gap: 0.75rem; }
.flex-1 { flex: 1; }

/* Linha conectora */
.history-item:not(:last-child)::before {
  content: '';
  position: absolute;
  top: 24px;
  left: 11px; /* Centralizado com o marker (24px width / 2 - 1px) */
  bottom: 0;
  width: 2px;
  background-color: #e5e7eb; /* Cor clara e suave */
  z-index: 0;
}

.history-marker {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1;
  flex-shrink: 0;
  background-color: #10b981; /* Verde esmeralda vibrante */
  color: #fff;
  /* border: 2px solid #fff; Borda branca para separar da linha */
  box-shadow: 0 0 0 1px #e5e7eb; /* Anel sutil externo */
}

/* Estilo para o item mais recente */
.history-item:first-child .history-marker {
  background-color: #fff;
  border: 2px solid #f59e0b; /* Amarelo/Laranja moderno */
  box-shadow: 0 0 0 4px #fef3c7; /* Anel de foco suave */
  padding: 0;
}

.marker-dot {
  width: 8px;
  height: 8px;
  background-color: #f59e0b;
  border-radius: 50%;
}

.marker-icon {
  stroke-width: 3px;
}

.history-content {
  flex: 1;
  padding-top: 0.125rem;
}

.history-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
  flex-wrap: wrap;
}

.history-date {
  font-size: 0.75rem;
  font-weight: 600;
  color: #9ca3af;
}

.history-user {
  font-size: 0.75rem;
  color: #6b7280;
  background: #f3f4f6;
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
}

.history-description {
  font-size: 0.875rem;
  color: #374151;
  margin: 0;
  line-height: 1.4;
}

.timeline-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem 1rem;
  background: #f9fafb;
  border-radius: 0.75rem;
  color: #6b7280;
  text-align: center;
  gap: 0.5rem;
  border: 1px dashed #e5e7eb;
}

.timeline-placeholder p {
  font-size: 0.875rem;
  font-weight: 500;
  color: #374151;
  margin: 0;
}

.sub-text {
  font-size: 0.75rem;
  color: #9ca3af;
}

/* Footer */
.drawer-footer {
  padding: 1rem;
  border-top: 1px solid #f3f4f6;
  display: flex;
  justify-content: flex-end;
  gap: 1rem;
  background: #fff;
}

.drawer-footer > * {
  flex: 1;
}



/* Action Buttons */
.actions-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.action-card-btn {
  display: flex;
  align-items: center;
  text-align: left;
  gap: 0.75rem;
  padding: 1rem;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 0.75rem;
  cursor: pointer;
  transition: all 0.2s;
  color: #374151;
}

.action-card-btn:hover {
  background: #f9fafb;
  border-color: #d1d5db;
  transform: translateY(-1px);
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
}

.action-card-btn .icon-box {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6b7280;
  background: #f3f4f6;
  padding: 0.5rem;
  border-radius: 0.5rem;
  transition: all 0.2s;
}

.action-card-btn:hover .icon-box {
  color: #4f46e5;
  background: #e0e7ff;
}

.action-text {
  display: flex;
  flex-direction: column;
}

.action-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: #111827;
}

.action-desc {
  font-size: 0.75rem;
  color: #6b7280;
  margin-top: 0.125rem;
}

/* Mobile Close Button */
.mobile-close-btn {
  display: none;
  background: transparent;
  border: none;
  color: #6b7280;
  padding: 0.25rem;
  cursor: pointer;
  border-radius: 0.375rem;
  transition: background-color 0.2s;
}

.mobile-close-btn:hover {
  background-color: #f3f4f6;
  color: #111827;
}

@media (max-width: 768px) {
  .close-btn-outside {
    display: none;
  }

  .mobile-close-btn {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .drawer-content {
    max-width: 100%;
  }

  .pagination-controls {
    display: none;
  }

  .date-time-value {
    align-items: flex-start;
  }

  .booking-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.625rem 0.875rem;
  }

  .booking-info-card {
    padding: 0.75rem;
    border-radius: 0.625rem;
  }

  .booking-item {
    gap: 0.25rem;
  }

  .booking-item .label {
    font-size: 0.75rem;
  }

  .booking-item .value {
    font-size: 0.8rem;
    gap: 0.375rem;
  }

  .booking-icon {
    width: 12px;
    height: 12px;
  }

  .status-pill {
    font-size: 0.72rem;
    padding: 0.2rem 0.5rem;
  }

  .doctor-name-container {
    width: 100%;
    min-width: 0;
  }

  .text-truncate {
    max-width: 100%;
  }

  .appointment-time {
    margin-left: 1.5rem;
  }

  .drawer-footer {
    padding: 1rem;
    gap: 0.5rem;
  }

  .drawer-footer :deep(button) {
    padding-left: 0.5rem;
    padding-right: 0.5rem;
    font-size: 0.8rem;
    min-width: 0;
  }
}

.btn-delete-modal {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  border: 1px solid #fee2e2;
  background-color: #fef2f2;
  color: #ef4444;
  cursor: pointer;
  transition: all 0.2s;
  flex: 0 0 40px !important; /* Force width */
  position: relative;
  overflow: hidden;
  z-index: 1;
}

.btn-delete-modal:hover {
  background-color: #fee2e2;
  color: #dc2626;
}

.btn-delete-modal.confirming {
  border-color: #ef4444;
  background-color: #fef2f2;
  color: #dc2626;
}

.progress-bg {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  width: 0%;
  background-color: #fee2e2; /* Darker red fill */
  z-index: -1;
  transition: width 0s linear; /* Reset instantâneo */
}

.btn-delete-modal.confirming .progress-bg {
  width: 100%;
  transition: width 3s linear; /* Anima o preenchimento */
}

/* Ensure icons stay on top */
.btn-delete-modal svg {
  position: relative;
  z-index: 2;
}

/* Cancel Sheet Styles */
.cancel-sheet-content {
    display: flex;
    flex-direction: column;
}

.warning-box {
    display: flex;
    gap: 0.75rem;
    padding: 0.75rem;
    background-color: #fef2f2;
    border-radius: 0.5rem;
    border: 1px solid #fee2e2;
    align-items: flex-start;
}

.cancel-textarea {
    width: 100%;
    padding: 0.75rem;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    font-family: inherit;
    font-size: 0.875rem;
    resize: none;
    transition: all 0.2s;
    background-color: #fff;
    color: #111827;
}

.cancel-textarea:focus {
    outline: none;
    border-color: #ef4444;
    box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.1);
}

.text-red-500 { color: #ef4444; }
.text-gray-700 { color: #374151; }
.font-medium { font-weight: 500; }
.block { display: block; }
.flex-shrink-0 { flex-shrink: 0; }
.mb-4 { margin-bottom: 1rem; }
.mb-2 { margin-bottom: 0.5rem; }
.flex { display: flex; }
.gap-3 { gap: 0.75rem; }
.flex-1 { flex: 1; }

.pt-2 { padding-top: 0.5rem; }
.mb-6 { margin-bottom: 1rem; }
.space-between {
    justify-content: space-between;
}

/* Quick Reasons Chips */
.quick-reasons {
    display: flex;
    flex-wrap: nowrap; /* Prevent wrapping */
    gap: 0.5rem;
    overflow-x: auto; /* Enable horizontal scroll */
    padding-bottom: 0.5rem; /* Space for scrollbar */
    -webkit-overflow-scrolling: touch; /* Smooth scroll iOS */
    scrollbar-width: none; /* Hide scrollbar Firefox */
    cursor: grab; /* Indica que é arrastável */
    user-select: none; /* Impede seleção de texto ao arrastar */
}

.quick-reasons:active {
    cursor: grabbing;
}

.quick-reasons.is-dragging {
    cursor: grabbing;
}

.quick-reasons.is-dragging .reason-chip {
    cursor: grabbing;
    pointer-events: none; /* Impede hover/click enquanto arrasta */
}

/* Hide Scrollbar Chrome/Safari/Webkit */
.quick-reasons::-webkit-scrollbar {
    display: none;
}

.reason-chip {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 99px;
    padding: 0.375rem 1rem;
    font-size: 0.8125rem;
    color: #4b5563;
    cursor: pointer;
    transition: all 0.2s;
    font-weight: 500;
    white-space: nowrap; /* Prevent text wrap inside chip */
    flex-shrink: 0; /* Prevent chip shrinking */
}

.reason-chip:hover {
    border-color: #d1d5db;
    background: #f9fafb;
    color: #111827;
}

.reason-chip.active {
    background: #eff6ff;
    border-color: var(--azul-principal);
    color: var(--azul-principal);
}

/* Custom Header Styles */
.sheet-header-custom {
    display: flex;
    align-items: flex-start;
    gap: 1rem;
    padding-top: 0.5rem;
}

.full-width {
    grid-column: 1 / -1;
}

.cancel-reason-display .label {
    color: #dc2626; /* Red 600 */
    font-weight: 600;
}

.reason-content {
    white-space: pre-wrap;
    word-break: break-word;
    overflow-wrap: break-word;
    word-wrap: break-word;
    max-width: 100%;
}

.header-icon-wrapper {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background-color: #fef2f2;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}

.header-texts {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}

.header-title {
    font-size: 1.125rem;
    font-weight: 600;
    color: #111827;
    margin: 0;
    line-height: 1.2;
}

.header-subtitle {
    font-size: 0.875rem;
    color: #6b7280;
    margin: 0;
    font-weight: 400;
}

.mt-2 { margin-top: 0.5rem; }
</style>
