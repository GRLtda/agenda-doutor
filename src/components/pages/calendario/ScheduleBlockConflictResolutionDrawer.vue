<script setup>
import { computed, ref, watch } from 'vue'
import { Clock3, StickyNote, CheckCircle2 } from 'lucide-vue-next'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Datepicker from '@vuepic/vue-datepicker'
import '@vuepic/vue-datepicker/dist/main.css'
import StepDrawer from '@/components/global/StepDrawer.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import { useAppointmentsStore } from '@/stores/appointments'
import { apiMessage, parseApiError } from '@/utils/apiError'
import { useScheduleBlocksStore } from '@/stores/scheduleBlocks'
import { useToast } from 'vue-toastification'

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
const headerSubtitle = computed(() =>
  props.pendingBlockPayload?.payload
    ? `Resolva ${pendingCount.value} agendamento(s) impactado(s) para concluir o bloqueio ${props.blockTitle}.`
    : `O bloqueio ${props.blockTitle} foi criado e impactou ${pendingCount.value} agendamento(s).`,
)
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

function formatDateTime(dateValue) {
  const d = new Date(dateValue)
  if (isNaN(d.getTime())) return '-'
  return format(d, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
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
    size="xl"
    title="Resolver conflitos do bloqueio"
    :subtitle="headerSubtitle"
    cancel-label="Fechar"
    hide-finish
    @close="closeDrawer"
  >

    <template #default>
      <div class="content">
        <div class="top-actions">
          <AppButton variant="outline" :loading="isRefreshing" @click="refreshConflicts">
            Atualizar lista
          </AppButton>
        </div>

        <div v-if="!hasPendingConflicts" class="empty-state">
          <CheckCircle2 :size="18" />
          Nenhum conflito pendente.
        </div>

        <article v-for="conflict in conflicts" :key="conflict.appointmentId" class="conflict-card">
          <header class="card-header">
            <div class="card-title">{{ conflict.patientName }}</div>
            <div class="card-status">{{ conflict.status }}</div>
          </header>

          <div class="info-grid">
            <div class="info-item">
              <Clock3 :size="14" />
              <span>{{ formatDateTime(conflict.startTime) }} - {{ format(new Date(conflict.endTime), 'HH:mm') }}</span>
            </div>
            <div class="info-item">
              <TeamAvatar :person="{ _id: conflict.doctorId, name: conflict.doctorName }" :size="20" />
              <span>{{ conflict.doctorName }}</span>
            </div>
            <div v-if="conflict.notes" class="info-item note-item">
              <StickyNote :size="14" />
              <span>{{ conflict.notes }}</span>
            </div>
          </div>

          <div class="resolution-actions">
            <button
              class="action-chip"
              :class="{ active: actionByAppointment[conflict.appointmentId] === 'reschedule' }"
              @click="setAction(conflict.appointmentId, 'reschedule')"
            >
              Reagendar
            </button>
            <button
              class="action-chip"
              :class="{ active: actionByAppointment[conflict.appointmentId] === 'status_done' }"
              @click="setAction(conflict.appointmentId, 'status_done')"
            >
              Marcar como realizado
            </button>
            <button
              class="action-chip"
              :class="{ active: actionByAppointment[conflict.appointmentId] === 'status_no_show' }"
              @click="setAction(conflict.appointmentId, 'status_no_show')"
            >
              Marcar não compareceu
            </button>
            <button
              class="action-chip"
              :class="{ active: actionByAppointment[conflict.appointmentId] === 'status_cancelled' }"
              @click="setAction(conflict.appointmentId, 'status_cancelled')"
            >
              Marcar cancelado
            </button>
          </div>

          <div v-if="actionByAppointment[conflict.appointmentId] === 'reschedule'" class="resolution-form">
            <div class="form-group">
              <label class="form-label">Nova data</label>
              <Datepicker
                v-model="formByAppointment[conflict.appointmentId].date"
                locale="pt-BR"
                format="dd/MM/yyyy"
                :enable-time-picker="false"
                auto-apply
                :teleport="true"
              />
            </div>

            <div class="time-grid">
              <FormInput
                v-model="formByAppointment[conflict.appointmentId].startTime"
                label="Hora início"
                type="time"
                :required="true"
              />
              <FormInput
                v-model="formByAppointment[conflict.appointmentId].endTime"
                label="Hora fim"
                type="time"
                :required="true"
              />
            </div>
          </div>

          <div
            v-else-if="actionByAppointment[conflict.appointmentId] === 'status_cancelled'"
            class="resolution-form"
          >
            <FormInput
              v-model="formByAppointment[conflict.appointmentId].cancellationReason"
              label="Motivo do cancelamento (opcional)"
              placeholder="Informe o motivo, se necessário"
            />
          </div>

          <div class="card-footer">
            <AppButton
              variant="primary"
              :loading="loadingByAppointment[conflict.appointmentId]"
              @click="applyResolution(conflict)"
            >
              Aplicar ação
            </AppButton>
          </div>
        </article>
      </div>
    </template>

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

.content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.top-actions {
  display: flex;
  justify-content: flex-end;
}

.empty-state {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--ds-green-700);
  background: var(--ds-green-50);
  border: 1px solid var(--ds-green-200);
  border-radius: 0.75rem;
  padding: 0.75rem;
}

.conflict-card {
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.9rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}

.card-title {
  font-weight: 700;
  color: var(--ds-slate-900);
}

.card-status {
  font-size: 0.78rem;
  color: var(--ds-slate-700);
  background: var(--ds-slate-100);
  border-radius: 9999px;
  padding: 0.25rem 0.6rem;
}

.info-grid {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.info-item {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--ds-slate-600);
  font-size: 0.86rem;
}

.note-item {
  align-items: flex-start;
}

.resolution-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.action-chip {
  border: 1px solid var(--ds-slate-300);
  background: var(--branco);
  color: var(--ds-slate-700);
  border-radius: 9999px;
  padding: 0.35rem 0.7rem;
  font-size: 0.78rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.action-chip:hover {
  border-color: var(--azul-principal);
  color: var(--azul-principal);
}

.action-chip.active {
  background: var(--ds-brand-75);
  border-color: var(--azul-principal);
  color: var(--azul-principal);
}

.resolution-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 0.75rem;
}

.form-group {
  text-align: left;
}

.form-label {
  display: block;
  margin-bottom: 0.45rem;
  font-size: 0.85rem;
  color: var(--ds-slate-700);
  font-weight: 500;
}

.time-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem;
}

.card-footer {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 768px) {
  .time-grid {
    grid-template-columns: 1fr;
  }

  .card-footer {
    justify-content: stretch;
  }

  .card-footer :deep(.app-button) {
    width: 100%;
  }
}
</style>
