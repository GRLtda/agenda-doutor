<script setup>
import { computed, ref, watch } from 'vue'
import { format } from 'date-fns'
import AppDateField from '@/components/global/AppDateField.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import { useAppointmentsStore } from '@/stores/appointments'
import { apiMessage, parseApiError } from '@/utils/apiError'
import { useScheduleBlocksStore } from '@/stores/scheduleBlocks'
import { useToast } from '@/lib/toast'

const props = defineProps({
  blockId: {
    type: String,
    default: null,
  },
  blockTitle: {
    type: String,
    default: 'Bloqueio de Agenda',
  },
  initialConflicts: {
    type: Array,
    default: () => [],
  },
  pendingBlockPayload: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['close', 'resolved'])

const appointmentsStore = useAppointmentsStore()
const scheduleBlocksStore = useScheduleBlocksStore()
const toast = useToast()

const conflicts = ref([])
const actionByAppointment = ref({})
const formByAppointment = ref({})
const loadingByAppointment = ref({})
const isRefreshing = ref(false)

function toTimeString(value) {
  const d = new Date(value)
  if (isNaN(d.getTime())) return '09:00'
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

function normalizeConflict(item) {
  const start = new Date(item.startTime)
  const end = new Date(item.endTime)

  return {
    appointmentId: item.appointmentId,
    patientName: item.patientName || 'Paciente',
    doctorId: item.doctorId || null,
    doctorName: item.doctorName || 'Profissional',
    status: item.status || 'Agendado',
    notes: item.notes || '',
    startTime: item.startTime,
    endTime: item.endTime,
    defaultDate: isNaN(start.getTime()) ? new Date() : start,
    defaultStartTime: toTimeString(start),
    defaultEndTime: toTimeString(end),
  }
}

function hydrateState(items) {
  conflicts.value = (items || []).map(normalizeConflict)

  const nextAction = {}
  const nextForm = {}

  conflicts.value.forEach((conflict) => {
    nextAction[conflict.appointmentId] = actionByAppointment.value[conflict.appointmentId] || null
    nextForm[conflict.appointmentId] = formByAppointment.value[conflict.appointmentId] || {
      date: conflict.defaultDate,
      startTime: conflict.defaultStartTime,
      endTime: conflict.defaultEndTime,
      status: 'Realizado',
      cancellationReason: '',
    }
  })

  actionByAppointment.value = nextAction
  formByAppointment.value = nextForm
}

watch(
  () => props.initialConflicts,
  (next) => {
    hydrateState(next)
  },
  { immediate: true }
)

const pendingCount = computed(() => conflicts.value.length)
const headerSubtitle = computed(() => {
  if (!pendingCount.value) return props.blockTitle
  const count = pendingCount.value === 1 ? '1 paciente marcado' : `${pendingCount.value} pacientes marcados`
  return props.pendingBlockPayload?.payload
    ? `${count} no período de "${props.blockTitle}". Resolva para criar o bloqueio.`
    : `${count} no período de "${props.blockTitle}".`
})
const actions = [
  { value: 'reschedule', label: 'Remarcar', confirm: 'Salvar novo horário' },
  { value: 'status_done', label: 'Já foi atendido', confirm: 'Marcar como realizado' },
  { value: 'status_no_show', label: 'Faltou', confirm: 'Marcar falta' },
  { value: 'status_cancelled', label: 'Cancelar', confirm: 'Cancelar agendamento' },
]
const actionOf = (id) => actions.find((action) => action.value === actionByAppointment.value[id])
const details = (conflict) => [
  { key: 'when', label: 'Horário', value: `${format(new Date(conflict.startTime), 'dd/MM/yyyy, HH:mm')} às ${format(new Date(conflict.endTime), 'HH:mm')}` },
  { key: 'who', label: 'Profissional', value: conflict.doctorName },
  { key: 'status', label: 'Situação', value: conflict.status },
  { key: 'notes', label: 'Observação', value: conflict.notes },
]
function setDay(id, value) {
  const [year, month, day] = value.split('-').map(Number)
  formByAppointment.value[id].date = value ? new Date(year, month - 1, day) : null
}
const hasPendingConflicts = computed(() => pendingCount.value > 0)
const pendingPayloadData = computed(() => props.pendingBlockPayload?.payload || null)

function setAction(appointmentId, action) {
  actionByAppointment.value = {
    ...actionByAppointment.value,
    [appointmentId]: action,
  }

  if (action === 'status_cancelled') {
    formByAppointment.value[appointmentId].status = 'Cancelado'
  }
  if (action === 'status_no_show') {
    formByAppointment.value[appointmentId].status = 'Não Compareceu'
  }
  if (action === 'status_done') {
    formByAppointment.value[appointmentId].status = 'Realizado'
  }
}

function mergeDateAndTime(dateLike, timeStr) {
  const date = new Date(dateLike)
  const [h, m] = String(timeStr || '00:00').split(':').map(Number)
  date.setHours(h || 0, m || 0, 0, 0)
  return date
}

async function refreshConflicts() {
  isRefreshing.value = true

  let result
  if (props.blockId) {
    result = await scheduleBlocksStore.fetchBlockConflicts(props.blockId)
  } else if (pendingPayloadData.value?.startAt && pendingPayloadData.value?.endAt) {
    result = await scheduleBlocksStore.previewBlockConflicts({
      ...(pendingPayloadData.value?.doctor ? { doctor: pendingPayloadData.value.doctor } : {}),
      ...(pendingPayloadData.value?.applyToAllDoctors ? { applyToAllDoctors: true } : {}),
      startAt: pendingPayloadData.value.startAt,
      endAt: pendingPayloadData.value.endAt,
    })
  } else {
    isRefreshing.value = false
    hydrateState([])
    emit('resolved')
    return
  }

  isRefreshing.value = false

  const { success, data, error } = result
  if (!success) {
    toast.error(error?.response?.data?.message || 'Não foi possível atualizar os conflitos do bloqueio.')
    return
  }

  const nextConflicts = data?.conflictSummary?.conflicts || []
  hydrateState(nextConflicts)

  if (nextConflicts.length === 0) {
    toast.success('Todos os conflitos foram resolvidos.')
    emit('resolved')
  }
}

// Encaixe: horário novo em que o profissional já tem paciente. A pessoa confirma antes.
const overlapConflict = ref(null)
async function confirmOverlap() {
  const conflict = overlapConflict.value
  overlapConflict.value = null
  await applyResolution(conflict, true)
}

async function applyResolution(conflict, allowDoctorOverlap = false) {
  const appointmentId = conflict.appointmentId
  const selectedAction = actionByAppointment.value[appointmentId]
  const form = formByAppointment.value[appointmentId]

  if (!selectedAction) {
    toast.warning('Selecione uma ação para este agendamento.')
    return
  }

  loadingByAppointment.value = {
    ...loadingByAppointment.value,
    [appointmentId]: true,
  }

  try {
    if (selectedAction === 'reschedule') {
      const start = mergeDateAndTime(form.date, form.startTime)
      const end = mergeDateAndTime(form.date, form.endTime)

      if (end <= start) {
        toast.error('O horário de fim deve ser maior que o horário de início.')
        return
      }

      const result = await appointmentsStore.rescheduleAppointment(appointmentId, {
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        ...(allowDoctorOverlap ? { allowDoctorOverlap: true } : {}),
        ...(props.blockId
          ? {
              conflictResolution: {
                scheduleBlockId: props.blockId,
              },
            }
          : {}),
      })

      if (!result.success) {
        if (parseApiError(result.error).code === 'APPOINTMENT_DOCTOR_CONFLICT') {
          overlapConflict.value = conflict
          return
        }
        throw result.error
      }

      toast.success('Agendamento reagendado com sucesso.')
    } else {
      const payload = { status: form.status }
      if (props.blockId) {
        payload.conflictResolution = {
          scheduleBlockId: props.blockId,
        }
      }

      if (form.status === 'Cancelado' && form.cancellationReason?.trim()) {
        payload.cancellationReason = form.cancellationReason.trim()
      }

      const result = await appointmentsStore.updateAppointment(appointmentId, payload)
      if (!result.success) {
        throw result.error
      }

      toast.success('Status do agendamento atualizado com sucesso.')
    }

    await refreshConflicts()
  } catch (error) {
    toast.error(apiMessage(error, 'Não foi possível resolver este conflito.'))
  } finally {
    loadingByAppointment.value = {
      ...loadingByAppointment.value,
      [appointmentId]: false,
    }
  }
}

function closeDrawer() {
  emit('close')
}
</script>

<template>
  <StepDrawer
    size="lg"
    title="Resolver conflitos"
    :subtitle="headerSubtitle"
    cancel-label="Fechar"
    hide-finish
    @close="closeDrawer"
  >
    <p v-if="!hasPendingConflicts" class="empty">Nenhum conflito pendente.</p>

    <PatientPanel v-for="conflict in conflicts" :key="conflict.appointmentId" :title="conflict.patientName" flush>
      <SummaryRows :rows="details(conflict)" />
      <div class="resolve">
        <div class="chips" role="radiogroup" :aria-label="`O que fazer com o agendamento de ${conflict.patientName}`">
          <button
            v-for="action in actions"
            :key="action.value"
            type="button"
            role="radio"
            :aria-checked="actionByAppointment[conflict.appointmentId] === action.value"
            @click="setAction(conflict.appointmentId, action.value)"
          >{{ action.label }}</button>
        </div>

        <div v-if="actionByAppointment[conflict.appointmentId] === 'reschedule'" class="when">
          <AppDateField
            class="day"
            label="Nova data"
            :model-value="formByAppointment[conflict.appointmentId].date ? format(formByAppointment[conflict.appointmentId].date, 'yyyy-MM-dd') : ''"
            @update:model-value="setDay(conflict.appointmentId, $event)"
          />
          <FormInput v-model="formByAppointment[conflict.appointmentId].startTime" label="Das" type="time" />
          <FormInput v-model="formByAppointment[conflict.appointmentId].endTime" label="Até" type="time" />
        </div>
        <FormInput
          v-else-if="actionByAppointment[conflict.appointmentId] === 'status_cancelled'"
          v-model="formByAppointment[conflict.appointmentId].cancellationReason"
          label="Motivo do cancelamento (opcional)"
          placeholder="Ex.: férias do profissional"
        />

        <AppButton
          v-if="actionOf(conflict.appointmentId)"
          class="apply"
          size="sm"
          :disabled="actionByAppointment[conflict.appointmentId] === 'reschedule' && !formByAppointment[conflict.appointmentId].date"
          :variant="actionByAppointment[conflict.appointmentId] === 'status_cancelled' ? 'dangerous' : 'primary'"
          :loading="loadingByAppointment[conflict.appointmentId]"
          @click="applyResolution(conflict)"
        >{{ actionOf(conflict.appointmentId).confirm }}</AppButton>
      </div>
    </PatientPanel>

    <AppButton variant="outline" size="lg" :loading="isRefreshing" @click="refreshConflicts"><AnimatedIcon name="refresh" :size="18" />Atualizar lista</AppButton>
  </StepDrawer>
  <AppConfirmDialog
    :model-value="!!overlapConflict"
    title="Marcar mesmo assim?"
    description="O profissional já tem um paciente nesse horário. Se continuar, ele terá dois atendimentos ao mesmo tempo."
    confirm-label="Marcar mesmo assim"
    cancel-label="Escolher outro horário"
    variant="primary"
    @update:model-value="overlapConflict = null"
    @confirm="confirmOverlap"
  />
</template>

<style scoped>
.empty { padding: var(--ds-space-8) var(--ds-space-4); text-align: center; color: var(--ds-text-muted); }
.resolve { display: grid; gap: var(--ds-space-4); padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.resolve > *, .when > * { margin: 0; }
.apply { justify-self: end; }
.when { display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: var(--ds-space-3); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips button { height: var(--ds-control-height-md); padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); font: inherit; color: var(--ds-text-secondary); cursor: pointer; }
.chips button:hover { border-color: var(--ds-border-control-hover); }
.chips button[aria-checked='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.chips button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
@media (max-width: 640px) {
  .resolve { padding-inline: var(--ds-space-3); }
  .when { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .day { grid-column: 1 / -1; }
}
</style>
