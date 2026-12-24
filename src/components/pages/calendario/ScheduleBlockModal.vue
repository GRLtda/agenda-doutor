<script setup>
import AppDateRangePicker from '@/components/global/AppDateRangePicker.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { Trash2, Clock, Calendar, PartyPopper, Ban, Tag } from 'lucide-vue-next'
import { useToast } from '@/lib/toast'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import Switch from '@/components/global/Switch.vue'
import FormInput from '@/components/global/FormInput.vue'
import { useScheduleBlocksStore } from '@/stores/scheduleBlocks'
import { useClinicStore } from '@/stores/clinic'
import { useAuthStore } from '@/stores/auth'
import { usePermissionsStore } from '@/stores/permissions'
import { parseApiError } from '@/utils/apiError'

const props = defineProps({
  initialData: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['close', 'saved', 'resolve-before-save'])

const toast = useToast()
const scheduleBlocksStore = useScheduleBlocksStore()
const clinicStore = useClinicStore()
const authStore = useAuthStore()

const errors = ref({})
const ALL_DOCTORS_OPTION = '__ALL_DOCTORS__'

const isEditMode = computed(() => !!props.initialData?._id)

const blockTypes = [
  { value: 'folga', label: 'Folga', icon: Clock },
  { value: 'compromisso', label: 'Compromisso', icon: Calendar },
  { value: 'ferias', label: 'Férias', icon: PartyPopper },
  { value: 'indisponivel', label: 'Indisponível', icon: Ban },
  { value: 'outro', label: 'Outro', icon: Tag },
]

const clinicDoctorOptions = computed(() => {
  const staff = clinicStore.currentClinic?.staff || []
  return staff
    .filter((member) => member.role === 'medico' || member.role === 'owner')
    .map((member) => ({
      value: member._id,
      label: member.name,
      person: member,
    }))
})

const doctorOptions = computed(() => {
  const options = clinicDoctorOptions.value

  // Bloquear a clínica toda exige alcance total; a API recusa os demais.
  if (!isEditMode.value && permissionsStore.scopeOf('agenda.bloqueios_manage') === 'all' && options.length > 1) {
    return [{ value: ALL_DOCTORS_OPTION, label: 'Todos os profissionais' }, ...options]
  }

  return options
})

// Com alcance "só os próprios", o membro só bloqueia a própria agenda.
const permissionsStore = usePermissionsStore()
const isCurrentUserDoctor = computed(() => permissionsStore.scopeOf('agenda.bloqueios_manage') === 'own')
const showDoctorField = computed(() => !isCurrentUserDoctor.value && clinicDoctorOptions.value.length > 1)

const form = ref({
  doctor: null,
  title: '',
  type: 'indisponivel',
  notes: '',
  isAllDay: false,
  startDate: new Date(),
  startTime: '09:00',
  endDate: new Date(),
  endTime: '09:30',
})

function pad(value) {
  return String(value).padStart(2, '0')
}

function toTimeString(dateLike) {
  const d = new Date(dateLike)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function mergeDateAndTime(dateLike, time) {
  const date = new Date(dateLike)
  const [hours, minutes] = String(time || '00:00').split(':').map(Number)
  date.setHours(hours || 0, minutes || 0, 0, 0)
  return date
}

function plusMinutes(dateLike, minutes) {
  const d = new Date(dateLike)
  d.setMinutes(d.getMinutes() + minutes)
  return d
}

function initializeForm() {
  const now = new Date()
  const roundedStart = new Date(now)
  roundedStart.setMinutes(roundedStart.getMinutes() - (roundedStart.getMinutes() % 15), 0, 0)
  const defaultEnd = plusMinutes(roundedStart, 30)

  const startAt = props.initialData?.startAt || props.initialData?.date || roundedStart
  const endAt = props.initialData?.endAt || plusMinutes(startAt, 30)
  const initialDoctor = props.initialData?.doctor?._id || props.initialData?.doctor || null

  form.value = {
    doctor: initialDoctor || (isCurrentUserDoctor.value ? authStore.user?._id : null),
    title: props.initialData?.title || '',
    type: props.initialData?.type || 'indisponivel',
    notes: props.initialData?.notes || '',
    isAllDay: !!props.initialData?.isAllDay,
    startDate: new Date(startAt),
    startTime: props.initialData?.startTime || toTimeString(startAt),
    endDate: new Date(endAt),
    endTime: props.initialData?.endTime || toTimeString(endAt),
  }

  applyDefaultDoctor()
}

function applyDefaultDoctor() {
  if (form.value.doctor) return

  if (isCurrentUserDoctor.value) {
    form.value.doctor = authStore.user?._id || null
    return
  }

  if (clinicDoctorOptions.value.length === 1) {
    form.value.doctor = clinicDoctorOptions.value[0].value
  }
}

onMounted(() => {
  initializeForm()
})

watch(
  () => form.value.isAllDay,
  (isAllDay) => {
    if (isAllDay) {
      form.value.startTime = '00:00'
      form.value.endTime = '23:59'
    }
  }
)

watch(clinicDoctorOptions, () => {
  applyDefaultDoctor()
})

function updateBlockPeriod(value) {
  form.value.startDate = value[0]
  form.value.endDate = value[1]
  delete errors.value.startDate
  delete errors.value.endDate
  delete errors.value.interval
}

function clearTimeError(field) {
  delete errors.value[field]
  delete errors.value.interval
}

function validateForm() {
  const nextErrors = {}

  if (!form.value.doctor) nextErrors.doctor = 'Selecione o profissional.'
  if (!form.value.title?.trim()) nextErrors.title = 'Informe o título do bloqueio.'
  if (!form.value.type) nextErrors.type = 'Selecione o tipo.'
  if (!form.value.startDate) nextErrors.startDate = 'Informe a data de início.'
  if (!form.value.endDate) nextErrors.endDate = 'Informe a data de fim.'
  if (!form.value.isAllDay && !form.value.startTime) nextErrors.startTime = 'Informe o horário de início.'
  if (!form.value.isAllDay && !form.value.endTime) nextErrors.endTime = 'Informe o horário de fim.'

  const start = mergeDateAndTime(form.value.startDate, form.value.isAllDay ? '00:00' : form.value.startTime)
  const end = mergeDateAndTime(form.value.endDate, form.value.isAllDay ? '23:59' : form.value.endTime)

  if (end <= start) {
    nextErrors.interval = 'O horário final deve ser maior que o horário inicial.'
  }

  errors.value = nextErrors
  return Object.keys(nextErrors).length === 0
}

function getPayload() {
  const start = mergeDateAndTime(form.value.startDate, form.value.isAllDay ? '00:00' : form.value.startTime)
  const end = mergeDateAndTime(form.value.endDate, form.value.isAllDay ? '23:59' : form.value.endTime)
  const applyToAllDoctors = !isEditMode.value && !isCurrentUserDoctor.value && form.value.doctor === ALL_DOCTORS_OPTION

  return {
    ...(applyToAllDoctors ? {} : { doctor: form.value.doctor }),
    ...(applyToAllDoctors ? { applyToAllDoctors: true } : {}),
    title: form.value.title.trim(),
    type: form.value.type,
    notes: form.value.notes?.trim() || '',
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    isAllDay: !!form.value.isAllDay,
  }
}

const submitError = ref('')

// Campo recusado pela API fica marcado no formulário e o motivo aparece no rodapé.
function showApiError(error, fallback) {
  const { fields, message } = parseApiError(error)
  if (fields) errors.value = { ...fields, interval: fields.startAt || fields.endAt }
  submitError.value = Object.values(fields || {})[0] || message || fallback
}

async function handleSubmit() {
  submitError.value = ''
  if (!validateForm()) return

  const payload = getPayload()
  const previewPayload = {
    ...(payload.doctor ? { doctor: payload.doctor } : {}),
    ...(payload.applyToAllDoctors ? { applyToAllDoctors: true } : {}),
    startAt: payload.startAt,
    endAt: payload.endAt,
  }

  if (isEditMode.value) {
    const previewResult = await scheduleBlocksStore.previewBlockConflicts(previewPayload)
    if (!previewResult.success) {
      showApiError(previewResult.error, 'Não foi possível verificar os agendamentos em conflito com este período. Tente de novo.')
      return
    }

    const previewConflicts = previewResult.data?.conflictSummary?.conflicts || []
    if (previewConflicts.length > 0) {
      toast.info('Resolva os agendamentos em conflito para concluir a atualização do bloqueio.')
      emit('resolve-before-save', {
        operation: 'update',
        blockId: props.initialData._id,
        payload,
        conflicts: previewConflicts,
        conflictSummary: previewResult.data?.conflictSummary,
      })
      emit('close')
      return
    }

    const { success, error, data } = await scheduleBlocksStore.updateBlock(props.initialData._id, {
      ...payload,
      requireNoConflicts: true,
    })

    if (!success) {
      const conflictSummary = error?.response?.data?.error?.details?.conflictSummary
      const conflictItems = conflictSummary?.conflicts || []

      if (error?.response?.status === 409 && conflictItems.length > 0) {
        toast.warning('Novos conflitos surgiram durante a atualização. Resolva-os para finalizar.')
        emit('resolve-before-save', {
          operation: 'update',
          blockId: props.initialData._id,
          payload,
          conflicts: conflictItems,
          conflictSummary,
        })
        emit('close')
        return
      }

      showApiError(error, 'A conexão caiu antes de salvar o bloqueio. Tente de novo.')
      return
    }

    const conflicts = data?.conflictSummary?.conflictingAppointmentsCount || 0
    if (conflicts > 0) {
      toast.warning(`Bloqueio salvo com ${conflicts} agendamento(s) em conflito.`)
    } else {
      toast.success('Bloqueio atualizado com sucesso.')
    }

    emit('saved', data)
    emit('close')
    return
  }

  const previewResult = await scheduleBlocksStore.previewBlockConflicts(previewPayload)
  if (!previewResult.success) {
    showApiError(previewResult.error, 'Não foi possível verificar os agendamentos em conflito com este período. Tente de novo.')
    return
  }

  const previewConflicts = previewResult.data?.conflictSummary?.conflicts || []
  if (previewConflicts.length > 0) {
    toast.info('Resolva os agendamentos em conflito para concluir a criação do bloqueio.')
    emit('resolve-before-save', {
      operation: 'create',
      payload,
      conflicts: previewConflicts,
      conflictSummary: previewResult.data?.conflictSummary,
    })
    emit('close')
    return
  }

  const createResult = await scheduleBlocksStore.createBlock({
    ...payload,
    requireNoConflicts: true,
  })

  if (!createResult.success) {
    const conflictSummary = createResult.error?.response?.data?.error?.details?.conflictSummary
    const conflictItems = conflictSummary?.conflicts || []

    if (createResult.error?.response?.status === 409 && conflictItems.length > 0) {
      toast.warning('Novos conflitos surgiram durante a criação. Resolva-os para finalizar.')
      emit('resolve-before-save', {
        operation: 'create',
        payload,
        conflicts: conflictItems,
        conflictSummary,
      })
      emit('close')
      return
    }

    showApiError(createResult.error, 'A conexão caiu antes de salvar o bloqueio. Tente de novo.')
    return
  }

  toast.success('Bloqueio criado com sucesso.')
  emit('saved', createResult.data)
  emit('close')
}

async function handleDelete() {
  if (!isEditMode.value) return
  const confirmed = window.confirm('Deseja excluir este bloqueio de agenda?')
  if (!confirmed) return

  submitError.value = ''
  const { success, error } = await scheduleBlocksStore.deleteBlock(props.initialData._id)
  if (!success) {
    submitError.value = error?.response?.data?.message || 'O bloqueio não foi excluído porque a conexão caiu. Tente de novo.'
    return
  }

  toast.success('Bloqueio excluído com sucesso.')
  emit('saved', null)
  emit('close')
}
</script>

<template>
  <StepDrawer
    :title="isEditMode ? 'Editar bloqueio' : 'Novo bloqueio de agenda'"
    subtitle="Defina um período de indisponibilidade para impedir agendamentos neste intervalo."
    :finish-label="isEditMode ? 'Salvar alterações' : 'Criar bloqueio'"
    error-title="Não foi possível salvar."
    :loading="scheduleBlocksStore.isLoading"
    :error="submitError"
    @finish="handleSubmit"
    @close="$emit('close')"
  >
    <template v-if="isEditMode" #footer-middle>
      <StepDrawerAction :icon="Trash2" label="Excluir" @click="handleDelete" />
    </template>


    <template #default>
      <div class="content">
        <div v-if="showDoctorField" class="form-group">
          <label class="form-label">Profissional responsável</label>
          <StyledSelect
            v-model="form.doctor"
            :options="doctorOptions"
            :error="!!errors.doctor"
            placeholder="Selecione o profissional"
            :disabled="isCurrentUserDoctor"
          />
          <p v-if="errors.doctor" class="error-message">{{ errors.doctor }}</p>
        </div>

        <FormInput
          v-model="form.title"
          label="Título do bloqueio"
          placeholder="Ex: Férias, Congresso, Compromisso pessoal"
          :error="errors.title"
          :required="true"
        />

        <div class="form-group">
          <label class="form-label">Tipo</label>
          <StyledSelect
            v-model="form.type"
            :options="blockTypes"
            :error="!!errors.type"
            placeholder="Selecione o tipo"
          />
          <p v-if="errors.type" class="error-message">{{ errors.type }}</p>
        </div>

        <Switch v-model="form.isAllDay" label="Dia inteiro" />

        <AppDateRangePicker
          :model-value="[form.startDate, form.endDate]"
          label="Período do bloqueio"
          :error="errors.startDate || errors.endDate || ''"
          @update:model-value="updateBlockPeriod"
        />
        <div class="date-time-grid">
          <FormInput
            v-model="form.startTime"
            class="time-field"
            label="Hora início"
            type="time"
            :disabled="form.isAllDay"
            :error="errors.startTime"
            :required="!form.isAllDay"
            @update:model-value="clearTimeError('startTime')"
          />
          <FormInput
            v-model="form.endTime"
            class="time-field"
            label="Hora fim"
            type="time"
            :disabled="form.isAllDay"
            :error="errors.endTime || errors.interval"
            :required="!form.isAllDay"
            @update:model-value="clearTimeError('endTime')"
          />
        </div>

        <div class="form-group">
          <label class="form-label">Observação</label>
          <textarea
            v-model="form.notes"
            class="notes-textarea"
            placeholder="Observações internas (opcional)"
            rows="4"
          ></textarea>
        </div>

      </div>
    </template>

  </StepDrawer>
</template>

<style scoped>

.content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.content :deep(.form-group) {
  margin-bottom: 0;
}

.form-group {
  text-align: left;
}

.form-label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ds-slate-700);
}

.date-time-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  align-items: end;
}

.date-time-grid .form-group {
  margin-bottom: 0;
}

.date-time-grid :deep(.time-field) {
  margin-bottom: 0;
}

.notes-textarea {
  width: 100%;
  border: 1px solid var(--ds-slate-300);
  border-radius: 0.75rem;
  padding: 0.75rem 0.9rem;
  resize: none;
  min-height: 110px;
  font-size: 0.95rem;
}

.notes-textarea:focus {
  outline: none;
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.25);
}

.error-message {
  color: var(--ds-red-500);
  font-size: 0.8rem;
  margin-top: 0.4rem;
}

@media (max-width: 768px) {
  .date-time-grid {
    grid-template-columns: 1fr;
  }

}
</style>

