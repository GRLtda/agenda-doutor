<script setup>
import AppDateRangePicker from '@/components/global/AppDateRangePicker.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useToast } from '@/lib/toast'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import SwitchRow from '@/components/global/SwitchRow.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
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
  { value: 'folga', label: 'Folga' },
  { value: 'compromisso', label: 'Compromisso' },
  { value: 'ferias', label: 'Férias' },
  { value: 'indisponivel', label: 'Indisponível' },
  { value: 'outro', label: 'Outro' },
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

// O que vai acontecer, em uma leitura só, antes de salvar.
const summary = computed(() => {
  const { doctor, isAllDay, startDate, startTime, endDate, endTime } = form.value
  const day = (value) => new Date(value).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
  const oneDay = startDate && endDate && new Date(startDate).toDateString() === new Date(endDate).toDateString()
  const start = startDate ? `${day(startDate)}${isAllDay ? '' : `, ${startTime}`}` : ''
  const end = endDate ? `${day(endDate)}${isAllDay ? '' : `, ${endTime}`}` : ''
  return [
    { key: 'who', label: 'Agenda de', value: doctorOptions.value.find((option) => option.value === doctor)?.label || '' },
    ...(oneDay
      ? [{ key: 'when', label: 'Fechada', value: isAllDay ? `${start}, o dia inteiro` : `${start} às ${endTime}` }]
      : [{ key: 'from', label: 'Fecha', value: start }, { key: 'to', label: 'Reabre depois de', value: end }]),
  ]
})

const isAskingDelete = ref(false)
async function handleDelete() {
  isAskingDelete.value = false
  if (!isEditMode.value) return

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
    subtitle="Ninguém consegue marcar paciente neste período."
    :finish-label="isEditMode ? 'Salvar alterações' : 'Criar bloqueio'"
    error-title="Não foi possível salvar."
    :loading="scheduleBlocksStore.isLoading"
    :error="submitError"
    @finish="handleSubmit"
    @close="$emit('close')"
  >
    <template v-if="isEditMode" #footer-middle>
      <StepDrawerAction :icon="stepIcon('trash')" label="Excluir" tone="danger" @click="isAskingDelete = true" />
    </template>

    <PatientPanel v-if="showDoctorField" title="Agenda de quem" flush>
      <ChoiceList v-model="form.doctor" :options="doctorOptions" label="Profissional" placeholder="Buscar profissional" :error="errors.doctor || ''">
        <template #before="{ option }"><TeamAvatar v-if="option.person" :person="option.person" :size="32" /></template>
      </ChoiceList>
    </PatientPanel>

    <PatientPanel title="Motivo">
      <div class="stack">
        <FormInput v-model="form.title" label="Título" placeholder="Ex.: Férias, congresso" :error="errors.title" required />
        <div class="chips" role="radiogroup" aria-label="Tipo">
          <button v-for="type in blockTypes" :key="type.value" type="button" role="radio" :aria-checked="form.type === type.value" @click="form.type = type.value">{{ type.label }}</button>
        </div>
        <p v-if="errors.type" class="error" role="alert">{{ errors.type }}</p>
        <AppTextarea v-model="form.notes" label="Observação (opcional)" placeholder="Só a equipe vê" :rows="2" />
      </div>
    </PatientPanel>

    <PatientPanel title="Quando" flush>
      <SwitchRow v-model="form.isAllDay" label="Dia inteiro" />
      <div class="when">
        <AppDateRangePicker
          compact
          :model-value="[form.startDate, form.endDate]"
          label="Período"
          :error="errors.startDate || errors.endDate || (form.isAllDay && errors.interval) || ''"
          @update:model-value="updateBlockPeriod"
        />
        <div v-if="!form.isAllDay" class="times">
          <FormInput v-model="form.startTime" label="Das" type="time" :error="errors.startTime" @update:model-value="clearTimeError('startTime')" />
          <FormInput v-model="form.endTime" label="Até" type="time" :error="errors.endTime || errors.interval" @update:model-value="clearTimeError('endTime')" />
        </div>
      </div>
    </PatientPanel>

    <PatientPanel title="Resumo" flush><SummaryRows :rows="summary" /></PatientPanel>
  </StepDrawer>
  <AppConfirmDialog
    v-model="isAskingDelete"
    title="Excluir este bloqueio?"
    description="O período volta a aceitar agendamentos. Não dá para desfazer."
    confirm-label="Excluir"
    @confirm="handleDelete"
  />
</template>

<style scoped>
.stack { display: grid; gap: var(--ds-space-4); }
.stack > *, .times > * { margin: 0; }
.when { display: grid; gap: var(--ds-space-4); padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.times { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ds-space-3); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips button { height: var(--ds-control-height-md); padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); font: inherit; color: var(--ds-text-secondary); cursor: pointer; }
.chips button:hover { border-color: var(--ds-border-control-hover); }
.chips button[aria-checked='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.chips button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.error { font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
@media (max-width: 640px) { .when { padding-inline: var(--ds-space-3); } }
</style>
