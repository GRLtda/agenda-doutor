<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { listUnits, formatUnitAddress } from '@/api/units'
import { getPatientById } from '@/api/patients'
import { usePatientOptions } from '@/composables/usePatientOptions'
import { useAppointmentsStore } from '@/stores/appointments'
import { useClinicStore } from '@/stores/clinic'
import { useAuthStore } from '@/stores/auth'
import { usePermissionsStore } from '@/stores/permissions'
import { isHealthProfessional } from '@/permissions/memberCategory'
import { useToast } from '@/lib/toast'
import { checkConflict } from '@/api/appointments'
import { apiMessage, parseApiError } from '@/utils/apiError'
import {
  isToday,
  setHours,
  setMinutes,
  setSeconds,
  setMilliseconds,
} from 'date-fns'

import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import SwitchRow from '@/components/global/SwitchRow.vue'
import AppointmentWhen from './AppointmentWhen.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { appointmentTypeOptions } from '@/utils/appointmentReturn'
import { phoneLabel } from '@/utils/patientSituation'

const props = defineProps({
  initialData: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['close', 'saved'])
const { people, loading: peopleLoading, failure: peopleFailure, empty: peopleEmpty, load: loadPeople, search: searchPeople } = usePatientOptions()
const appointmentsStore = useAppointmentsStore()
const clinicStore = useClinicStore()
const authStore = useAuthStore()
const permissionsStore = usePermissionsStore()
const toast = useToast()
const router = useRouter()

const currentStep = ref(1)
const errors = ref({})
const units = ref([])
const unitsReady = ref(false)
const unitsLoading = ref(false)
const unitsError = ref('')
const existingReady = ref(!props.initialData?._id)
const formError = ref('')
const appointmentForm = ref(null)
async function loadUnits() {
  unitsReady.value = false; unitsLoading.value = true; unitsError.value = ''
  try {
    if (!existingReady.value && !(await hydrateExistingAppointment())) throw Object.assign(new Error('Não foi possível carregar o atendimento original. Tente novamente antes de salvar.'), { originalAppointment: true })
    const { data } = await listUnits()
    units.value = data.units
    if (!appointmentData.value.unitId) appointmentData.value.unitId = data.defaultUnitId || (data.units.length === 1 ? data.units[0]._id : '')
    unitsReady.value = true
  } catch (error) { unitsError.value = error.originalAppointment ? error.message : 'Não foi possível carregar os endereços. Tente novamente antes de salvar.' }
  finally { unitsLoading.value = false }
}
async function focusFirstError() {
  await nextTick()
  const form = appointmentForm.value
  const field = form?.querySelector('.has-error input, .has-error button, button.has-error, select.has-error, textarea.has-error, .form-error')
  field?.focus({ preventScroll: true })
  // A mensagem pode ficar longe do campo (embaixo de uma lista): é ela que precisa aparecer.
  ;(form?.querySelector('.form-error, .error-message') || field)?.scrollIntoView?.({ block: 'center' })
}
async function showSubmitError(error) {
  const { fields, message: apiText, code } = parseApiError(error)
  errors.value = {}
  // Alguém ocupou o horário enquanto o formulário estava aberto.
  if (code === 'APPOINTMENT_DOCTOR_CONFLICT') {
    doctorBusy.value = true
    overlapAccepted.value = false
    currentStep.value = 2
    return
  }
  const message = apiText || 'Não foi possível salvar o atendimento. Confira a internet e tente novamente.'
  if (fields) {
    for (const [key, fieldMessage] of Object.entries(fields)) {
      if (['patient', 'doctor', 'type', 'unitId', 'notes', 'startTime', 'endTime', 'date'].includes(key)) errors.value[['startTime', 'endTime', 'date'].includes(key) ? 'time' : key] = fieldMessage
      else formError.value = fieldMessage || message
    }
  } else {
    formError.value = message
  }
  if (errors.value.doctor && clinicStore.currentClinic?.plan === 'basic') { formError.value = errors.value.doctor; delete errors.value.doctor }
  if (errors.value.patient || errors.value.doctor || errors.value.type) currentStep.value = 1
  else if (errors.value.time || errors.value.notes || errors.value.unitId) currentStep.value = 2
  await focusFirstError()
}

// ✨ 2. Novos estados para verificação de conflito
const conflictError = ref(null)
// Encaixe: o profissional já tem paciente no horário, mas a pessoa pode marcar mesmo assim.
const doctorBusy = ref(false)
const overlapAccepted = ref(false)
function clearOverlap() {
  doctorBusy.value = false
  overlapAccepted.value = false
}
const isCheckingConflict = ref(false)
let conflictCheckDebounce = null

// 💡 NOVO ESTADO: Armazena os horários sugeridos
const suggestedTimes = ref([])
const isAutoAdvancingTime = ref(false)

const requiresDoctorSelection = computed(() => {
  return Boolean(
    clinicStore.currentClinic &&
      clinicStore.currentClinic.plan !== 'basic' &&
      doctorOptions.value.length > 0,
  )
})

const isRescheduleMode = computed(() => {
  return !!props.initialData?.patient && props.initialData?._mode === 'reschedule'
})

// Modo "Remarcar" (Atualiza o agendamento existente)
const isRebookMode = computed(() => {
  return !!props.initialData?.patient && props.initialData?._mode === 'rebook'
})

// Estamos em qualquer modo de edição (Reagendar ou Remarcar)?
// Usado para pular a Etapa 1 e desabilitar o select de paciente.
const isEditMode = computed(() => {
  return isRescheduleMode.value || isRebookMode.value
})

// 💡 NOVO COMPUTED: Identifica se estamos em modo "Reagendamento"
const clinicWorkingHours = computed(() => {
  if (!clinicStore.currentClinic?.workingHours) {
    return {}
  }
  const dayMapping = {
    Segunda: 'monday',
    Terça: 'tuesday',
    Quarta: 'wednesday',
    Quinta: 'thursday',
    Sexta: 'friday',
    Sábado: 'saturday',
    Domingo: 'sunday',
  }
  return clinicStore.currentClinic.workingHours.reduce((acc, schedule) => {
    const dayKey = dayMapping[schedule.day]
    if (dayKey) {
      acc[dayKey] = schedule.isOpen ? { open: schedule.startTime, close: schedule.endTime } : null
    }
    return acc
  }, {})
})

const appointmentData = ref({
  patient: null,
  doctor: null,
  unitId: '',
  type: '',
  notes: '',
  date: new Date(),
  startTime: null,
  endTime: null,
  sendReminder: true,
  remindersSent: {
    oneDayBefore: true,
    twoHoursBefore: true,
  },
})

async function hydrateExistingAppointment() {
  if (!props.initialData?._id) return true

  const { success, data } = await appointmentsStore.fetchAppointmentById(props.initialData._id)
  if (!success || !data) return false

  if (data.patient?.name) knownPatient.value = data.patient
  appointmentData.value.patient = data.patient?._id || data.patient || appointmentData.value.patient
  appointmentData.value.doctor = data.doctor?._id || data.doctor || appointmentData.value.doctor
  appointmentData.value.unitId = data.unitId?._id || data.unitId || ''
  appointmentData.value.notes = data.notes || appointmentData.value.notes || ''
  // Remarcar mantém os lembretes como estavam, a não ser que a pessoa mude.
  if (props.initialData._mode === 'rebook') {
    appointmentData.value.sendReminder = !!data.sendReminder
    appointmentData.value.remindersSent = { ...data.reminderEnabled }
  }
  existingReady.value = true
  return true
}

onMounted(async () => {
  if (!isEditMode.value) loadPeople()
  appointmentData.value.unitId = props.initialData?.unitId?._id || props.initialData?.unitId || ''
  if (props.initialData) {
    appointmentData.value.patient = props.initialData.patient?._id || props.initialData.patient
    appointmentData.value.doctor = props.initialData.doctor?._id || props.initialData.doctor || null
    appointmentData.value.notes = props.initialData.notes || ''

    if (isEditMode.value) {
      currentStep.value = 2
      // Retorno recomendado no fim do atendimento: abre já no dia sugerido.
      appointmentData.value.date = isRescheduleMode.value && props.initialData.date ? new Date(props.initialData.date) : new Date()
      if (isRescheduleMode.value) appointmentData.value.type = 'Retorno'
      appointmentData.value.startTime = null
      appointmentData.value.endTime = null
    }
    // ✨ CORREÇÃO: Lógica para clique em célula vazia do calendário
    else if (props.initialData.date && props.initialData.startTime) {
      const initialDate = new Date(props.initialData.date)
      appointmentData.value.date = initialDate

      // ✨ CORREÇÃO: Espera o DOM ser atualizado após a mudança da data
      nextTick(() => {
        if (timeOptions.value.some((opt) => opt.value === props.initialData.startTime)) {
          appointmentData.value.startTime = props.initialData.startTime
        }
      })
    }
  }

  // Quem só vê a própria agenda (ou é profissional de saúde) agenda para si por padrão.
  if (!appointmentData.value.doctor && (permissionsStore.scopeOf('agenda.view') === 'own' || isHealthProfessional(authStore.user))) {
    appointmentData.value.doctor = authStore.user._id
  }
  await loadUnits()
  // Só o id e nenhum agendamento de origem: busca o nome para a pessoa conferir. Sem ele, dá para marcar do mesmo jeito.
  const id = appointmentData.value.patient
  if (id && !pickedPatient.value && permissionsStore.mayRequest('pacientes.view')) {
    try { knownPatient.value = (await getPatientById(id)).data } catch { /* fica sem o nome */ }
  }
})

// Paciente que já veio com a janela ou com o agendamento de origem.
const knownPatient = ref(props.initialData?.patient?.name ? props.initialData.patient : null)
const patientOptions = computed(() => {
  const known = knownPatient.value
  const options = known && !people.value.some(({ _id }) => _id === known._id) ? [known, ...people.value] : people.value
  return options.map((p) => ({ value: p._id, label: p.name, detail: phoneLabel(p) }))
})

// Depois de escolhido, o paciente sai da lista e fica sozinho à vista; "Trocar" reabre a busca.
const pickedPatient = ref(null)
watch([() => appointmentData.value.patient, patientOptions], ([id, options]) => {
  pickedPatient.value = options.find(({ value }) => value === id) || (id && pickedPatient.value?.value === id ? pickedPatient.value : null)
}, { immediate: true })
function changePatient() {
  knownPatient.value = null
  appointmentData.value.patient = null
  searchPeople('')
  if (!people.value.length) loadPeople()
}

// Resumo do que vai ser marcado: nas etapas e na conferência antes de confirmar.
const formatDay = (options) => new Intl.DateTimeFormat('pt-BR', options).format(new Date(appointmentData.value.date))
const steps = computed(() => {
  const { startTime, endTime, sendReminder } = appointmentData.value
  return [
    { label: 'Paciente', description: pickedPatient.value?.label || 'Quem vai ser atendido' },
    { label: 'Horário', description: currentStep.value > 1 && startTime && endTime ? `${formatDay({ day: 'numeric', month: 'short' })}, ${startTime} às ${endTime}` : 'Dia, hora e local' },
    { label: 'Conferir', description: sendReminder ? 'Com lembrete' : 'Sem lembrete' },
  ]
})
const summary = computed(() => {
  const { doctor, startTime, endTime, unitId, type, notes } = appointmentData.value
  const unit = units.value.find(({ _id }) => _id === unitId)
  return [
    { key: 'paciente', label: 'Paciente', value: pickedPatient.value?.label },
    { key: 'quando', label: 'Quando', value: startTime && endTime ? `${formatDay({ weekday: 'long', day: 'numeric', month: 'long' })}\nDas ${startTime} às ${endTime}${overlapAccepted.value ? ', como encaixe' : ''}` : '' },
    { key: 'profissional', label: 'Profissional', value: doctorOptions.value.find(({ value }) => value === doctor)?.label },
    { key: 'onde', label: 'Onde', value: unit && [unit.name, formatUnitAddress(unit.address)].filter(Boolean).join('\n') },
    { key: 'tipo', label: 'Tipo', value: isRebookMode.value ? '' : type || 'Pelo histórico do paciente' },
    { key: 'queixa', label: 'Queixa', value: notes.trim() },
  ]
})

const unitOptions = computed(() => units.value.map(({ _id, name, address, isDefault }) => ({ value: _id, label: name + (isDefault ? ' (padrão)' : ''), detail: formatUnitAddress(address) })))

const doctorOptions = computed(() => {
  const staff = clinicStore.currentClinic?.staff || []

  const doctors = staff.filter((member) => member.role === 'medico' || member.role === 'owner')

  return doctors.map((doctor) => ({
    value: doctor._id,
    label: doctor.name,
    person: doctor
  }))
})

const resolvedDoctorIdForConflict = computed(() => {
  if (appointmentData.value.doctor) return appointmentData.value.doctor

  const initialDoctor = props.initialData?.doctor?._id || props.initialData?.doctor
  if (initialDoctor) return initialDoctor

  return clinicStore.currentClinic?.owner?._id || clinicStore.currentClinic?.owner || null
})

function isTimeInFuture(timeString, selectedDate) {
  const now = new Date()
  if (!isToday(selectedDate)) {
    return true // Se não for hoje, qualquer horário é futuro em relação a "agora"
  }
  const [hours, minutes] = timeString.split(':').map(Number)
  const timeToCheck = setMilliseconds(
    setSeconds(setMinutes(setHours(selectedDate, hours), minutes), 0),
    0,
  )
  return timeToCheck > now
}

const timeOptions = computed(() => {
  const selectedDate = appointmentData.value.date // ✨ Data selecionada
  const selectedDay = getDayOfWeek(selectedDate)
  const workingHours = clinicWorkingHours.value[selectedDay]
  const allowOutside = clinicStore.currentClinic?.allowAppointmentsOutsideWorkingHours

  const options = []
  const interval = 15 // 15 minutos

  let startTime = 0 // 00:00
  let endTime = 24 * 60 // 24:00

  if (!allowOutside) {
    if (!workingHours) return [] // Dia fechado e não permite fora do horário
    const [startH, startM] = workingHours.open.split(':').map(Number)
    const [endH, endM] = workingHours.close.split(':').map(Number)
    startTime = startH * 60 + startM
    endTime = endH * 60 + endM
  }

  for (let i = startTime; i < endTime; i += interval) {
    const hours = Math.floor(i / 60)
    const minutes = i % 60
    const timeStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`

    // ✨ VERIFICA SE O HORÁRIO É FUTURO APENAS SE FOR HOJE ✨
    if (isTimeInFuture(timeStr, selectedDate)) {
      options.push({ value: timeStr, label: timeStr })
    }
  }

  return options
})

const isOutsideWorkingHours = computed(() => {
  if (
    !appointmentData.value.startTime ||
    !clinicStore.currentClinic?.allowAppointmentsOutsideWorkingHours
  ) {
    return false
  }
  const selectedDay = getDayOfWeek(appointmentData.value.date)
  const workingHours = clinicWorkingHours.value[selectedDay]

  if (!workingHours) {
    return true // The whole day is outside working hours
  }

  return (
    appointmentData.value.startTime < workingHours.open ||
    appointmentData.value.startTime >= workingHours.close
  )
})

const noTimeSlotsAvailable = computed(() => {
  const selectedDay = getDayOfWeek(appointmentData.value.date)
  const workingHours = clinicWorkingHours.value[selectedDay]
  const allowOutside = clinicStore.currentClinic?.allowAppointmentsOutsideWorkingHours
  const shouldHaveTimes = allowOutside || (workingHours && workingHours.open && workingHours.close)

  return shouldHaveTimes && timeOptions.value.length === 0
})

const endTimeOptions = computed(() => {
  if (!appointmentData.value.startTime) return []
  return timeOptions.value.filter((option) => option.value > appointmentData.value.startTime)
})

function getDayOfWeek(date) {
  const dayIndex = new Date(date).getDay()
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  return days[dayIndex]
}

function getEndTimeFromStartTime(startTime) {
  if (!startTime) return null

  const [hour, minute] = startTime.split(':').map(Number)
  const baseDate = new Date(appointmentData.value.date)
  baseDate.setHours(hour, minute, 0, 0)
  baseDate.setMinutes(baseDate.getMinutes() + 30)

  const endHour = String(baseDate.getHours()).padStart(2, '0')
  const endMinute = String(baseDate.getMinutes()).padStart(2, '0')
  const endTime = `${endHour}:${endMinute}`

  return endTimeOptions.value.some((opt) => opt.value === endTime) ? endTime : null
}

function applyDefaultTimeSelection() {
  if (isEditMode.value || appointmentData.value.startTime || timeOptions.value.length === 0) {
    return
  }

  const defaultStartTime = timeOptions.value[0]?.value
  if (!defaultStartTime) return

  appointmentData.value.startTime = defaultStartTime
  appointmentData.value.endTime = getEndTimeFromStartTime(defaultStartTime)
}

function goToCreatePatient() {
  emit('close')
  router.push('/pacientes/novo')
}

// ✨ 3. Função para formatar data para ISO (necessária para a API)
function getISOString(date, timeString) {
  const [hour, minute] = timeString.split(':').map(Number)
  const baseDate = new Date(date)
  const year = baseDate.getFullYear()
  const month = baseDate.getMonth()
  const day = baseDate.getDate()
  // Usa o fuso horário local para montar a data
  return new Date(year, month, day, hour, minute).toISOString()
}

// 💡 NOVA FUNÇÃO: Encontra os próximos horários disponíveis
function findNextAvailableTimes(conflictingTime) {
  const allTimes = timeOptions.value
  const conflictIndex = allTimes.findIndex((t) => t.value === conflictingTime)

  if (conflictIndex === -1) {
    suggestedTimes.value = []
    return
  }

  // Sugere os próximos 3 horários após o horário conflitante
  suggestedTimes.value = allTimes.slice(conflictIndex + 1, conflictIndex + 4)
}

async function findNextFreeTime(conflictingTime) {
  const allTimes = timeOptions.value
  const conflictIndex = allTimes.findIndex((t) => t.value === conflictingTime)

  if (conflictIndex === -1) {
    return null
  }

  for (let i = conflictIndex + 1; i < allTimes.length; i++) {
    const candidate = allTimes[i].value
    const candidateEnd = getEndTimeFromStartTime(candidate)

    if (!candidateEnd) continue

    try {
      const startTimeISO = getISOString(appointmentData.value.date, candidate)
      const endTimeISO = getISOString(appointmentData.value.date, candidateEnd)
      const response = await checkConflict(
        appointmentData.value.patient,
        startTimeISO,
        endTimeISO,
        resolvedDoctorIdForConflict.value,
        isRebookMode.value ? props.initialData?._id : null,
      )

      if (!response.data?.conflict) {
        return candidate
      }
    } catch (error) {
      console.error('Erro ao buscar próximo horário livre:', error)
      return null
    }
  }

  return null
}

function acceptOverlap() {
  overlapAccepted.value = true
  suggestedTimes.value = []
  delete errors.value.time
}

// 💡 NOVA FUNÇÃO: Define o horário ao clicar na sugestão
function handleSuggestionClick(timeValue) {
  // Define o novo horário de início
  appointmentData.value.startTime = timeValue

  // Limpa as sugestões e o erro de conflito
  suggestedTimes.value = []
  conflictError.value = null
  if (errors.value.time) errors.value.time = null

  // Recalcula o horário de término (baseado na lógica existente no watcher)
  appointmentData.value.endTime = getEndTimeFromStartTime(timeValue)

  // O watcher do 'endTime' será acionado automaticamente e chamará a verificação de conflito
}

// ✨ 4. Nova função para checar conflitos
async function checkAppointmentConflict() {
  // Só executa se todos os dados estiverem presentes
  if (
    !appointmentData.value.patient ||
    !appointmentData.value.date ||
    !appointmentData.value.startTime ||
    !appointmentData.value.endTime
  ) {
    return
  }

  isCheckingConflict.value = true
  conflictError.value = null
  clearOverlap()
  suggestedTimes.value = [] // 💡 Limpa sugestões antigas
  // Limpa erro de "horário inválido" para dar lugar à verificação
  if (errors.value.time) errors.value.time = null

  // Debounce para evitar chamadas excessivas enquanto o usuário está digitando/clicando
  clearTimeout(conflictCheckDebounce)
  conflictCheckDebounce = setTimeout(async () => {
    try {
      const startTimeISO = getISOString(appointmentData.value.date, appointmentData.value.startTime)
      const endTimeISO = getISOString(appointmentData.value.date, appointmentData.value.endTime)

      const response = await checkConflict(
        appointmentData.value.patient,
        startTimeISO,
        endTimeISO,
        resolvedDoctorIdForConflict.value,
        isRebookMode.value ? props.initialData?._id : null,
      )

      if (response.data.reason === 'doctor_busy') {
        doctorBusy.value = true
        findNextAvailableTimes(appointmentData.value.startTime)
      } else if (response.data.conflict) {
        conflictError.value = response.data.message
        errors.value.time = response.data.message // Para destacar os campos
        findNextAvailableTimes(appointmentData.value.startTime) // 💡 Chama as sugestões

        if (!isAutoAdvancingTime.value) {
          isAutoAdvancingTime.value = true
          const nextFreeTime = await findNextFreeTime(appointmentData.value.startTime)

          if (nextFreeTime) {
            appointmentData.value.startTime = nextFreeTime
            appointmentData.value.endTime = getEndTimeFromStartTime(nextFreeTime)
            conflictError.value = null
            errors.value.time = null
            toast.info(`Horário ocupado. Ajustamos para o próximo livre: ${nextFreeTime}.`)
          } else {
            toast.error('Não encontramos um próximo horário livre neste dia.')
          }

          isAutoAdvancingTime.value = false
        }
      } else {
        conflictError.value = null
        suggestedTimes.value = [] // 💡 Limpa sugestões se não houver conflito
        if (
          errors.value.time &&
          (errors.value.time.includes('conflito') || errors.value.time.includes('existe'))
        ) {
          errors.value.time = null
        }
      }
    } catch (error) {
      console.error('Erro ao verificar conflito:', error)
      const message = apiMessage(error, 'Não foi possível verificar se o horário está livre. Tente de novo.')
      conflictError.value = message
      errors.value.time = message
    } finally {
      isCheckingConflict.value = false
    }
  }, 500) // 500ms de debounce
}

// ✨ 5. Watchers atualizados
watch(
  () => appointmentData.value.date,
  () => {
    appointmentData.value.startTime = null
    appointmentData.value.endTime = null
    conflictError.value = null // Limpa erro ao trocar de data
    clearOverlap()
    errors.value.time = null
    suggestedTimes.value = [] // 💡 Limpa sugestões
  },
)

watch(
  [() => appointmentData.value.date, () => timeOptions.value.length],
  () => {
    applyDefaultTimeSelection()
  },
  { immediate: true },
)

watch(
  () => appointmentData.value.startTime,
  (newStartTime) => {
    suggestedTimes.value = [] // 💡 Limpa sugestões ao trocar o início
    if (newStartTime) {
      appointmentData.value.endTime = getEndTimeFromStartTime(newStartTime)
    } else {
      appointmentData.value.endTime = null // Limpa o endTime se o startTime for limpo
    }
    // A verificação de conflito será chamada pelo watcher de endTime
  },
)

// ✨ 6. Novo Watcher para acionar a verificação de conflito
watch(
  [
    () => appointmentData.value.patient,
    () => appointmentData.value.doctor,
    () => appointmentData.value.date,
    () => appointmentData.value.endTime,
  ],
  () => {
    clearOverlap() // O aceite vale só para aquele horário e profissional
    if (currentStep.value < 2) {
      return
    }

    // Limpa erros anteriores e inicia a verificação
    conflictError.value = null
    if (
      errors.value.time &&
      (errors.value.time.includes('conflito') || errors.value.time.includes('existe'))
    ) {
      errors.value.time = null
    }
    checkAppointmentConflict()
  },
  { deep: true }, // Necessário para a data
)

// O horário que já vem preenchido também é conferido, ao chegar na etapa.
watch(currentStep, (step, previous) => {
  if (previous === 1 && step === 2) checkAppointmentConflict()
})

// ✨ 7. Função de validação atualizada
watch(() => ({ ...appointmentData.value }), (value, previous) => {
  for (const key of ['patient', 'doctor', 'type', 'unitId', 'notes']) if (value[key] !== previous[key]) delete errors.value[key]
  if (value.date !== previous.date || value.startTime !== previous.startTime || value.endTime !== previous.endTime) delete errors.value.time
  formError.value = ''
})

function validateStep() {
  errors.value = {}
  if (currentStep.value >= 2 && (!unitsReady.value || unitsLoading.value)) { formError.value = unitsError.value || 'Aguarde o carregamento dos endereços.'; focusFirstError(); return false }
  if (currentStep.value >= 2 && units.value.length && !appointmentData.value.unitId) { currentStep.value = 2; errors.value.unitId = 'Selecione um endereço.'; focusFirstError(); return false }
  if (currentStep.value === 1) {
    if (!appointmentData.value.patient) {
      errors.value.patient = 'Por favor, selecione um paciente para continuar.'
      focusFirstError()
      return false
    }
    if (!appointmentData.value.doctor && requiresDoctorSelection.value) {
      errors.value.doctor = 'Por favor, selecione o profissional responsável.'
      focusFirstError()
      return false
    }
  }
  if (
    currentStep.value === 2 &&
    (!appointmentData.value.startTime || !appointmentData.value.endTime)
  ) {
    errors.value.time = 'Selecione um horário de início e fim.'
    focusFirstError()
    return false
  }

  // A verificação de conflito só bloqueia a etapa de horário e o envio final
  if (currentStep.value >= 2) {
    if (!appointmentData.value.date || !Number.isFinite(new Date(appointmentData.value.date).getTime())) {
      errors.value.time = 'Selecione uma data válida.'
      focusFirstError()
      return false
    }
    if (isCheckingConflict.value) {
      errors.value.time = 'Verificando disponibilidade...'
      return false
    }
    if (conflictError.value) {
      errors.value.time = conflictError.value
      return false
    }
    if (doctorBusy.value && !overlapAccepted.value) {
      errors.value.time = 'Escolha outro horário ou toque em “Marcar mesmo assim”.'
      return false
    }
  }

  return true
}

async function handleSubmit() {
  formError.value = ''
  if (!validateStep()) { await focusFirstError(); return }

  // Pega data e hora da UI
  if (!appointmentData.value.startTime || !appointmentData.value.endTime) { errors.value.time = 'Selecione um horário de início e fim.'; currentStep.value = 2; await focusFirstError(); return }
  const [startHour, startMinute] = appointmentData.value.startTime.split(':').map(Number)
  const [endHour, endMinute] = appointmentData.value.endTime.split(':').map(Number)
  const baseDate = new Date(appointmentData.value.date)
  const year = baseDate.getFullYear()
  const month = baseDate.getMonth()
  const day = baseDate.getDate()
  const startTime = new Date(year, month, day, startHour, startMinute)
  const endTime = new Date(year, month, day, endHour, endMinute)

  // Decide se vai ATUALIZAR (Remarcar) ou CRIAR (Novo/Reagendar)
  if (isRebookMode.value) {
    // --- MODO REMARCAR (UPDATE) ---
    const appointmentId = props.initialData?._id
    if (!appointmentId) {
      formError.value = 'Agendamento original não encontrado. Feche e abra o formulário novamente.'
      return
    }

    const payload = {
      ...(appointmentData.value.unitId ? { unitId: appointmentData.value.unitId } : {}),
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      notes: appointmentData.value.notes.trim(),
      sendReminder: appointmentData.value.sendReminder,
      reminderEnabled: appointmentData.value.remindersSent,
      ...(overlapAccepted.value ? { allowDoctorOverlap: true } : {}),
    }

    // Chama a nova ação 'rescheduleAppointment' da store
    const { success, error } = await appointmentsStore.rescheduleAppointment(appointmentId, payload)
    if (success) {
      toast.success('Agendamento remarcado com sucesso!')
      emit('saved')
      emit('close')
    } else {
      await showSubmitError(error)
    }
  } else {
    // --- MODO CRIAR (NOVO/REAGENDAR) ---
    const payload = {
      ...(appointmentData.value.unitId ? { unitId: appointmentData.value.unitId } : {}),
      patient: appointmentData.value.patient,
      doctor: appointmentData.value.doctor, // NOVO: ID do médico
      notes: appointmentData.value.notes.trim(),
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      sendReminder: appointmentData.value.sendReminder,
      ...(appointmentData.value.type ? { type: appointmentData.value.type } : {}),
      isReturn: isRescheduleMode.value || appointmentData.value.type === 'Retorno',
      // 👇 CORREÇÃO: Adicionando o objeto 'reminderEnabled' ao payload
      reminderEnabled: appointmentData.value.remindersSent,
      ...(overlapAccepted.value ? { allowDoctorOverlap: true } : {}),
    }

    const { success, error } = await appointmentsStore.createAppointment(payload)
    if (success) {
      toast.success(
        isRescheduleMode.value
          ? 'Agendamento reagendado com sucesso!'
          : 'Agendamento criado com sucesso!',
      )
      emit('saved')
      emit('close')
    } else {
      await showSubmitError(error)
    }
  }
}
</script>

<template>
  <!-- Cabeçalho, etapas e rodapé vêm do padrão: docs/sidebar-etapas.md -->
  <StepDrawer
    v-model:step="currentStep"
    size="lg"
    :first-step="isEditMode ? 2 : 1"
    :title="isRebookMode ? 'Reagendar horário' : isRescheduleMode ? 'Agendar retorno' : 'Novo agendamento'"
    :subtitle="
      isRebookMode
        ? 'Escolha o novo dia e horário.'
        : isRescheduleMode
          ? 'Escolha o dia e o horário do retorno.'
          : 'Escolha o paciente, o dia e o horário.'
    "
    :steps="steps"
    :finish-label="isRebookMode ? 'Confirmar remarcação' : isRescheduleMode ? 'Confirmar retorno' : 'Confirmar'"
    :finish-icon="stepIcon('tick')"
    :loading="appointmentsStore.isLoading"
    :next-disabled="isCheckingConflict"
    :before-next="validateStep"
    @finish="handleSubmit"
    @close="$emit('close')"
  >
    <div ref="appointmentForm" class="appointment-form">
      <p v-if="formError" class="error-message form-error" role="alert" tabindex="-1">{{ formError }}</p>

      <template v-if="currentStep === 1">
        <PatientPanel title="Paciente" flush>
          <div v-if="pickedPatient" class="picked">
            <PatientInitials :name="pickedPatient.label" :size="40" />
            <span><strong>{{ pickedPatient.label }}</strong><small v-if="pickedPatient.detail">{{ pickedPatient.detail }}</small></span>
            <AppButton v-if="!isEditMode" size="sm" variant="outline" @click="changePatient">Trocar</AppButton>
          </div>
          <ChoiceList
            v-else
            v-model="appointmentData.patient"
            class="people"
            remote
            :options="patientOptions"
            label="Paciente"
            placeholder="Buscar por nome ou telefone"
            :loading="peopleLoading"
            :failure="peopleFailure"
            :error="errors.patient"
            :empty="peopleEmpty"
            @search="searchPeople"
            @retry="loadPeople"
          >
            <template #before="{ option }"><PatientInitials :name="option.label" :size="36" /></template>
            <template #waiting><AppSkeleton width="36px" height="36px" border-radius="50%" /></template>
            <template v-if="!isEditMode && permissionsStore.can('pacientes.create')" #footer>
              <button type="button" class="create-patient-action" @click="goToCreatePatient"><AnimatedIcon name="addPerson" :size="18" />Cadastrar novo paciente</button>
            </template>
          </ChoiceList>
        </PatientPanel>

        <PatientPanel title="Atendimento">
          <div class="fields">
            <!-- O plano básico tem um profissional só. -->
            <div v-if="clinicStore.currentClinic?.plan !== 'basic'">
              <StyledSelect v-model="appointmentData.doctor" label="Profissional" :options="doctorOptions" placeholder="Selecione o profissional" :error="!!errors.doctor" />
              <p v-if="errors.doctor" class="error-message">{{ errors.doctor }}</p>
            </div>
            <div v-if="!isEditMode">
              <StyledSelect v-model="appointmentData.type" label="Tipo" :options="appointmentTypeOptions" :error="!!errors.type" />
              <p v-if="errors.type" class="error-message">{{ errors.type }}</p>
            </div>
            <AppTextarea v-model="appointmentData.notes" class="wide" label="Queixa ou motivo" placeholder="O que o paciente quer tratar" :rows="2" :maxlength="250" :error="errors.notes || ''" />
          </div>
        </PatientPanel>
      </template>

      <template v-if="currentStep === 2">
        <PatientPanel title="Quando" flush>
          <template v-if="isEditMode && pickedPatient" #actions><span class="who">{{ pickedPatient.label }}</span></template>
          <AppointmentWhen
            v-model:date="appointmentData.date"
            v-model:start="appointmentData.startTime"
            v-model:end="appointmentData.endTime"
            :times="timeOptions"
            :end-times="endTimeOptions"
            :empty="noTimeSlotsAvailable ? 'Não há mais horários hoje.' : 'A clínica não abre neste dia.'"
            :checking="isCheckingConflict"
            :error="!!errors.time || !!conflictError"
          />
          <div v-if="doctorBusy" class="notice is-warning" role="status">
            <AnimatedIcon name="alert" :size="18" />
            <span v-if="overlapAccepted">Encaixe confirmado. O profissional terá dois pacientes nesse horário.</span>
            <template v-else>
              <span>O profissional já tem um paciente nesse horário.</span>
              <AppButton size="sm" variant="outline" class="overlap-button" @click="acceptOverlap">Marcar mesmo assim</AppButton>
            </template>
          </div>
          <p v-else-if="isOutsideWorkingHours && !conflictError" class="notice"><AnimatedIcon name="clock" :size="18" /><span>Esse horário é fora do expediente da clínica.</span></p>
          <p v-if="errors.time || conflictError" class="notice is-error form-error" role="alert" tabindex="-1"><AnimatedIcon name="alert" :size="18" /><span>{{ conflictError || errors.time }}</span></p>
          <div v-if="suggestedTimes.length > 0" class="notice">
            <span>Horários seguintes</span>
            <div class="suggestions"><AppButton v-for="time in suggestedTimes" :key="time.value" size="sm" variant="outline" @click="handleSuggestionClick(time.value)">{{ time.label }}</AppButton></div>
          </div>
        </PatientPanel>

        <PatientPanel v-if="unitsLoading || unitsError || units.length > 1" title="Onde" flush>
          <div v-if="unitsLoading" class="places-loading" aria-busy="true" aria-label="Carregando endereços"><AppSkeleton height="44px" /></div>
          <ChoiceList
            v-else
            v-model="appointmentData.unitId"
            class="places"
            :options="unitOptions"
            label="Endereço de atendimento"
            placeholder="Buscar endereço"
            :failure="unitsError"
            :error="errors.unitId"
            @update:model-value="delete errors.unitId"
            @retry="loadUnits"
          />
        </PatientPanel>

        <PatientPanel v-if="isEditMode" title="Queixa ou motivo">
          <AppTextarea v-model="appointmentData.notes" aria-label="Queixa ou motivo" placeholder="O que o paciente quer tratar" :rows="2" :maxlength="250" :error="errors.notes || ''" />
        </PatientPanel>
      </template>

      <template v-if="currentStep === 3">
        <PatientPanel title="O que vai ser marcado" flush><SummaryRows :rows="summary" /></PatientPanel>
        <PatientPanel title="Lembretes" flush>
          <SwitchRow v-model="appointmentData.sendReminder" label="Lembrar o paciente pelo WhatsApp" detail="A mensagem sai sozinha." />
          <template v-if="appointmentData.sendReminder">
            <SwitchRow v-model="appointmentData.remindersSent.oneDayBefore" label="1 dia antes" />
            <SwitchRow v-model="appointmentData.remindersSent.twoHoursBefore" label="2 horas antes" />
          </template>
        </PatientPanel>
      </template>
    </div>
  </StepDrawer>
</template>

<style scoped>
.appointment-form { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.people { --choice-height: 262px; }
.places { --choice-height: 210px; }
.places-loading { padding: var(--ds-space-3); }
.picked { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); }
.picked > span:not([aria-hidden]) { flex: 1; display: grid; gap: 2px; min-width: 0; }
.picked strong { overflow-wrap: anywhere; font-weight: 600; }
.picked small, .who { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.who { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.create-patient-action { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 48px; padding: 0 var(--ds-space-4); border: 0; border-top: 1px solid var(--ds-border); background: none; font: inherit; font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.create-patient-action:hover { background: var(--ds-surface-subtle); }
.create-patient-action:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.error-message { margin: 6px 0 0; font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-danger); outline: none; }
.appointment-form > .error-message { margin: 0; font-size: var(--ds-font-sm); }
.notice { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ds-space-2); min-height: 48px; margin: 0; padding: var(--ds-space-2) var(--ds-space-3); border-top: 1px solid var(--ds-border); line-height: 1.4; color: var(--ds-text-secondary); outline: none; }
.notice > span { flex: 1; min-width: 0; }
.notice > svg { flex-shrink: 0; }
.is-warning > svg { color: var(--ds-amber-600); }
.is-error, .is-error > svg { color: var(--ds-text-danger); }
.suggestions { display: flex; flex-wrap: wrap; gap: 6px; }
</style>
