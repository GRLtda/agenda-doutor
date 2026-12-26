<script setup>
import { appointmentTypeLabel, returnLabel } from '@/utils/appointmentReturn'
import { usePermissions } from '@/composables/usePermissions'
import { computed, ref, onUnmounted, nextTick, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listUnits, getUnit, formatUnitAddress } from '@/api/units'
import { formatDateTime } from '@/utils/format'
import { useAppointmentsStore } from '@/stores/appointments'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/lib/toast'
import { apiMessage } from '@/utils/apiError'
import { statusOf, statusTones } from '@/utils/appointmentStatus'
import { phoneLabel } from '@/utils/patientSituation'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import CopyContact from '@/components/global/CopyContact.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import { stepIcon } from '@/components/global/stepIcon'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import WorkflowRunsTable from '@/components/pages/workflows/WorkflowRunsTable.vue'
import { lazyComponent } from '@/utils/lazyComponent'
const WorkflowRunDetails = lazyComponent(() => import('@/components/pages/workflows/WorkflowRunDetails.vue'))
import workflowsApi from '@/api/workflows'
import { useWorkflowPolling } from '@/composables/useWorkflowPolling'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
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
// Dia e horário sob o título: identificam o agendamento sem mostrar código interno.
const whenText = computed(() => (props.loading || props.error ? '' : formatDateTime(appointment.value.startTime, '')))
// "1 de 0" não faz sentido: sem lista de agendamentos não há contador nem setas.
const hasList = computed(() => props.totalCount > 0)
const executionsOpen = ref(false)
const selectedExecution = ref(null)
const executionsHeading = ref(null)
watch(selectedExecution, () => nextTick(() => executionsHeading.value?.querySelector('button')?.focus()))
const executionsRevision = ref(0)
const { data: executionSummary, refresh: refreshExecutions } = useWorkflowPolling(() => appointment.value._id, async () => {
  if (!can('workflows.view') || !appointment.value._id || props.loading || props.error) return null
  return (await workflowsApi.getRuns({ appointmentId: appointment.value._id, limit: 1 })).data.data
})
watch(() => appointment.value._id, () => { executionsOpen.value = false; selectedExecution.value = null })
function closeExecutions() {
  if (selectedExecution.value) selectedExecution.value = null
  else executionsOpen.value = false
}
const hasExecutions = computed(() => can('workflows.view') && (executionSummary.value?.pagination?.total || 0) > 0)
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

// Mesmas cores do quadro de Atendimentos, do Resumo e do Calendário.
const badge = computed(() => {
  const status = props.event.originalEvent.status
  return statusOf(status === 'Em Atendimento' ? 'Iniciado' : status)
})

const sortedTimeline = computed(() => {
  const timeline = props.event.originalEvent?.timeline || []
  return [...timeline].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
})

const rows = computed(() => [
  { key: 'quando', label: 'Quando', value: periodText.value },
  { key: 'profissional', label: 'Profissional', value: appointment.value.doctor?.name || 'Não atribuído' },
  { key: 'tipo', label: 'Tipo', value: appointmentTypeLabel(appointment.value) },
  { key: 'onde', label: 'Onde', value: locationError.value || (locationCount.value > 1 && location.value ? [location.value.name, formatUnitAddress(location.value.address) || 'Endereço não informado'].filter(Boolean).join('\n') : '') },
  { key: 'retorno', label: 'Retorno', value: returnLabel(appointment.value) },
  { key: 'cancelamento', label: 'Motivo do cancelamento', value: appointment.value.status === 'Cancelado' ? appointment.value.cancellationReason : '' },
])

const reasonDraft = ref('')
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
}

function cancelReasonEdit() {
  reasonDraft.value = ''
  isEditingReason.value = false
  showReasonPastConfirm.value = false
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
    toast.error(apiMessage(error, 'Não foi possível salvar o motivo/queixa. Tente novamente.'))
  } finally {
    isSavingReason.value = false
  }
}

// Mexeu no texto depois do aviso: pergunta de novo.
watch(reasonDraft, () => { showReasonPastConfirm.value = false })

// Rodapé no padrão das sidebars: no máximo uma ação principal (à direita) e duas do meio.
const showFooterActions = computed(() => !props.loading && !props.error && !!props.event)
const canCancel = computed(() => can('atendimentos.cancelar') && !['Cancelado', 'Realizado'].includes(appointment.value.status))
const canDelete = computed(() => can('atendimentos.delete'))
// Atendimento concluído não é remarcado.
const canReschedule = computed(() => can('atendimentos.remarcar') && appointment.value.status !== 'Realizado')
const primaryAction = computed(() => {
  if (!showFooterActions.value) return null
  const status = appointment.value.status
  if (status === 'Iniciado') return !can('atendimentos.iniciar') ? null : { label: 'Continuar', icon: stepIcon('play'), run: handleContinueService }
  if (status === 'Confirmado') return !can('atendimentos.iniciar') ? null : { label: 'Iniciar atendimento', icon: stepIcon('play'), run: handleStartService }
  if (!['Cancelado', 'Realizado', 'Em Atendimento'].includes(status) && can('atendimentos.edit')) return { label: 'Confirmar', icon: stepIcon('tick'), run: handleApprove }
  return null
})

// "terça-feira, 28 de dezembro" e "Das 15:30 às 16:15", no horário de Brasília.
const inBrasilia = (value, options) => new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...options })
const periodText = computed(() => {
  const { start, end } = props.event
  if (!start || Number.isNaN(new Date(start).getTime())) return 'Data inválida'
  const clock = { hour: '2-digit', minute: '2-digit' }
  const hours = end ? `Das ${inBrasilia(start, clock)} às ${inBrasilia(end, clock)}` : `Às ${inBrasilia(start, clock)}`
  return `${inBrasilia(start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}\n${hours}`
})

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
  if (!can('pacientes.view')) return
  if (patient.value && patient.value._id) {
    emit('close')
    router.push(`/pacientes/${patient.value._id}`)
  } else {
    toast.info('Este agendamento não parece ter um paciente vinculado.')
  }
}

async function updateStatus(status) {
  const appointmentId = props.event.originalEvent._id
  const { success, error } = await appointmentsStore.updateAppointmentStatus(appointmentId, status)
  if (success) {
    toast.success(`Status atualizado para: ${status}`)
    emit('close')
  } else {
    toast.error(apiMessage(error, 'Não foi possível atualizar o status. Tente novamente.'))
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
        throw result.error
    }
  } catch (error) {
    console.error('Erro ao cancelar:', error)
    toast.error(apiMessage(error, 'Não foi possível cancelar o agendamento. Tente novamente.'))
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
    toast.error(apiMessage(result.error, 'Não foi possível excluir o agendamento. Tente novamente.'))
  }
}

onUnmounted(() => {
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

function handleApprove() {
  updateStatus('Confirmado')
}

</script>

<template>
  <StepDrawer
    size="md"
    title="Detalhes do agendamento"
    :subtitle="whenText"
    subtitle-badge
    actions-footer
    :hide-finish="!primaryAction"
    :finish-label="primaryAction?.label || 'Continuar'"
    :finish-icon="primaryAction?.icon"
    :secondary-open="executionsOpen"
    secondary-label="Execuções do atendimento"
    @finish="primaryAction?.run()"
    @close-secondary="closeExecutions"
    @close="$emit('close')"
  >
    <template #aside>
      <div v-if="!loading && !error && (hasList || hasExecutions)" class="details-aside">
        <span v-if="hasList" class="details-count">{{ currentIndex + 1 }} de {{ totalCount }}</span>
        <div class="details-nav">
          <template v-if="hasList">
            <button type="button" class="nav-btn" :disabled="!hasPrevious" aria-label="Agendamento anterior" title="Anterior" @click="$emit('previous')"><AnimatedIcon class="flip" name="next" :size="16" /></button>
            <button type="button" class="nav-btn" :disabled="!hasNext" aria-label="Próximo agendamento" title="Próximo" @click="$emit('next')"><AnimatedIcon name="next" :size="16" /></button>
          </template>
          <button v-if="hasExecutions" type="button" class="nav-btn executions-toggle" :class="{ active: executionsOpen }" :aria-expanded="executionsOpen" :aria-label="executionsOpen ? 'Recolher execuções' : 'Ver execuções'" :title="executionsOpen ? 'Recolher execuções' : 'Ver execuções'" @click="toggleExecutions"><AnimatedIcon name="workflow" :size="16" /></button>
        </div>
      </div>
    </template>

    <template v-if="showFooterActions && (canCancel || canDelete)" #footer-middle>
      <StepDrawerAction v-if="canCancel" :icon="stepIcon('cancel')" label="Cancelar" aria-label="Cancelar agendamento" @click="handleCancelClick" />
      <StepDrawerAction
        v-if="canDelete"
        tone="danger"
        :icon="stepIcon(isDeleteConfirming ? 'tick' : 'trash')"
        :icon-only="!isDeleteConfirming"
        :label="isDeleteConfirming ? 'Confirmar?' : 'Excluir'"
        :aria-label="isDeleteConfirming ? 'Confirmar exclusão do agendamento' : 'Excluir agendamento'"
        @click="handleDeleteClick"
      />
    </template>

    <template #overlay>
      <CancelAppointmentSheet
        v-if="showCancelInput"
        :loading="isCancelling"
        :absolute="true"
        :required="cancellationConfig === 'obrigatorio'"
        :summary="[patient.name, whenText].filter(Boolean).join(', ')"
        @close="cancelCancellation"
        @confirm="handleCancelConfirm"
      />
    </template>

    <template #secondary>
      <header ref="executionsHeading" class="executions-heading"><div><h2>{{ selectedExecution ? 'Detalhes da execução' : 'Execuções do atendimento' }}</h2><p>Automações vinculadas a este atendimento</p></div><AppButton variant="outline" size="sm" :aria-label="selectedExecution ? 'Voltar à lista' : 'Voltar ao atendimento'" @click="closeExecutions"><AnimatedIcon name="back" :size="16" />Voltar</AppButton></header>
      <div v-if="selectedExecution" class="execution-detail-scroll"><WorkflowRunDetails :run-id="selectedExecution" @changed="executionChanged" @view-appointment="executionsOpen = false" /></div>
      <WorkflowRunsTable v-else :key="executionsRevision" :appointment-id="appointment._id" compact @select="selectedExecution = $event" />
    </template>

    <div v-if="loading" class="details-loading" role="status" aria-label="Carregando detalhes do agendamento" aria-busy="true">
      <AppSkeleton height="76px" border-radius="16px" />
      <AppSkeleton height="260px" border-radius="16px" />
      <AppSkeleton height="110px" border-radius="16px" />
    </div>
    <div v-else-if="error" class="details-error" role="alert"><p>{{ error }}</p><AppButton variant="outline" @click="$emit('retry')"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton></div>
    <template v-else-if="event">
      <PatientPanel title="Paciente" flush>
        <template v-if="can('pacientes.view')" #actions><AppButton size="sm" variant="outline" @click="goToPatient">Abrir ficha</AppButton></template>
        <div class="person">
          <img v-if="patient.photoUrl" :src="patient.photoUrl" alt="" />
          <PatientInitials v-else :name="patient.name" :size="44" />
          <div>
            <strong>{{ patient.name || 'Sem paciente vinculado' }}</strong>
            <CopyContact v-if="patient.phone" :value="phoneLabel(patient)" label="Copiar telefone" message="Telefone copiado">{{ phoneLabel(patient) }}</CopyContact>
            <small v-if="patient.email">{{ patient.email }}</small>
          </div>
        </div>
      </PatientPanel>

      <PatientPanel title="Agendamento" flush>
        <template #actions><span class="status-pill" :style="statusTones(badge)">{{ badge.label }}</span></template>
        <SummaryRows :rows="rows">
          <template #quando="{ row }"><span class="when-text">{{ row.value }}</span></template>
          <template #profissional="{ row }"><span class="doctor"><TeamAvatar v-if="appointment.doctor" :person="appointment.doctor" :size="24" />{{ row.value }}</span></template>
          <template #onde="{ row }"><span v-if="locationError" role="alert">{{ locationError }} <AppButton variant="outline" size="sm" @click="loadLocation">Tentar de novo</AppButton></span><template v-else>{{ row.value }}</template></template>
        </SummaryRows>
        <div v-if="can('atendimentos.create') || canReschedule" class="quick">
          <AppButton v-if="canReschedule" variant="outline" @click="$emit('reschedule')"><AnimatedIcon name="schedule" :size="18" />Mudar horário</AppButton>
          <AppButton v-if="can('atendimentos.create')" variant="outline" @click="$emit('return')"><AnimatedIcon name="calendar" :size="18" />Agendar retorno</AppButton>
        </div>
      </PatientPanel>

      <PatientPanel title="Queixa ou motivo">
        <template #actions><AppButton v-if="!isEditingReason && can('atendimentos.edit')" size="sm" variant="outline" aria-label="Editar queixa ou motivo" @click="startReasonEdit">{{ currentReason ? 'Editar' : 'Escrever' }}</AppButton></template>
        <form v-if="isEditingReason" class="reason" @submit.prevent="saveReason({ confirmedPastEdit: showReasonPastConfirm })">
          <AppTextarea v-model="reasonDraft" aria-label="Queixa ou motivo" placeholder="O que o paciente quer tratar" :rows="2" :maxlength="250" />
          <p v-if="showReasonPastConfirm" role="alert">Este atendimento já passou. Quer mesmo mudar o que ficou registrado?</p>
          <div>
            <AppButton size="sm" variant="outline" :disabled="isSavingReason" @click="cancelReasonEdit">Cancelar</AppButton>
            <AppButton size="sm" variant="primary" type="submit" :loading="isSavingReason" :disabled="!hasReasonChanges">{{ showReasonPastConfirm ? 'Mudar mesmo assim' : 'Salvar' }}</AppButton>
          </div>
        </form>
        <p v-else class="reason-text" :class="{ 'is-empty': !currentReason }">{{ currentReason || 'Nada anotado.' }}</p>
      </PatientPanel>

      <PatientPanel v-if="sortedTimeline.length" title="Histórico">
        <ol class="history">
          <li v-for="(item, index) in sortedTimeline" :key="item._id || `${item.action}-${item.timestamp}-${index}`">
            <span>{{ item.description }}</span>
            <small>{{ formatTimelineDate(item.timestamp) }}<template v-if="item.user">, por {{ item.user.name }}</template></small>
          </li>
        </ol>
      </PatientPanel>
    </template>
  </StepDrawer>
</template>

<style scoped>
p { margin: 0; line-height: 1.5; }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.details-loading { display: grid; gap: var(--ds-space-4); }
.details-error { display: grid; justify-items: center; gap: var(--ds-space-4); padding: var(--ds-space-12) var(--ds-space-4); text-align: center; }

/* Contador e botões lado a lado: anterior, próximo e, por último, ver execuções. */
.details-aside { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; }
.details-count { font-size: var(--ds-font-sm); font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--ds-text-muted); }
.details-nav { display: flex; gap: 6px; margin-left: auto; }
.nav-btn { display: grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-sm); background: var(--ds-surface); color: var(--ds-text-secondary); cursor: pointer; }
.nav-btn:hover:not(:disabled) { background: var(--ds-surface-muted); }
.nav-btn:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.flip { transform: scaleX(-1); }
.nav-btn:disabled { opacity: .45; cursor: not-allowed; }
.executions-toggle.active { border-color: var(--azul-principal); background: var(--ds-surface-brand); color: var(--azul-principal); }

.person { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); }
.person img { flex-shrink: 0; width: 44px; height: 44px; border-radius: 50%; object-fit: cover; }
.person > div { display: grid; justify-items: start; gap: 2px; min-width: 0; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.person strong { overflow-wrap: anywhere; font-size: var(--ds-font-md); font-weight: 600; line-height: 1.3; color: var(--ds-text); }
.person small { overflow-wrap: anywhere; }

.status-pill { display: inline-flex; align-items: center; height: 26px; margin-right: var(--ds-space-1); padding: 0 10px; border-radius: var(--ds-radius-full); background: var(--status-soft); font-size: var(--ds-font-sm); font-weight: 600; white-space: nowrap; color: var(--status-text); }
.when-text { display: block; font-weight: 600; }
.when-text::first-letter { text-transform: uppercase; }
.doctor { display: flex; align-items: center; gap: var(--ds-space-2); }
.quick { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--ds-space-2); padding: var(--ds-space-3); border-top: 1px solid var(--ds-border); }

.reason { display: grid; gap: var(--ds-space-3); }
.reason > p { font-size: var(--ds-font-sm); color: var(--ds-amber-900); }
.reason > div:last-child { display: flex; justify-content: flex-end; gap: var(--ds-space-2); }
.reason-text { overflow-wrap: anywhere; white-space: pre-line; }
.is-empty { color: var(--ds-text-muted); }

.history { display: grid; gap: var(--ds-space-4); margin: 0; padding: 0; list-style: none; }
.history li { position: relative; display: grid; gap: 2px; padding-left: 22px; line-height: 1.45; overflow-wrap: anywhere; }
.history li::before { content: ''; position: absolute; top: 6px; left: 0; width: 8px; height: 8px; border-radius: 50%; background: var(--ds-slate-300); }
.history li:first-child::before { background: var(--azul-principal); }
.history li:not(:last-child)::after { content: ''; position: absolute; top: 20px; bottom: -16px; left: 3.5px; width: 1px; background: var(--ds-border); }

.executions-heading { display: flex; flex-shrink: 0; align-items: center; justify-content: space-between; gap: var(--ds-space-3); padding: var(--ds-space-4); border-bottom: 1px solid var(--ds-border); }
.executions-heading h2 { font-size: var(--ds-font-md); font-weight: 600; }
.executions-heading p { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.execution-detail-scroll { flex: 1; overflow: auto; min-height: 0; padding: var(--ds-space-4); }
@media (max-width: 768px) { .nav-btn { width: 40px; height: 40px; } }
</style>
