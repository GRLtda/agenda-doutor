<script setup>
import { usePermissions } from '@/composables/usePermissions'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'
import { ref, onMounted, computed, onUnmounted, nextTick, watch } from 'vue'
import { useAppointmentsStore } from '@/stores/appointments'
import { useScheduleBlocksStore } from '@/stores/scheduleBlocks'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'
import { useRoute, useRouter } from 'vue-router'
import { Clock, ChevronLeft, ChevronRight, LoaderCircle, Plus, ChevronDown, Check, User, Filter, CalendarMinus, CalendarPlus } from 'lucide-vue-next'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import AppointmentDetailsModal from '@/components/pages/dashboard/AppointmentDetailsModal.vue'
import ScheduleBlockModal from '@/components/pages/calendario/ScheduleBlockModal.vue'
import ScheduleBlockConflictResolutionDrawer from '@/components/pages/calendario/ScheduleBlockConflictResolutionDrawer.vue'
import VueCal from 'vue-cal'
import 'vue-cal/dist/vuecal.css'
import VueDatePicker from '@vuepic/vue-datepicker'
import '@vuepic/vue-datepicker/dist/main.css'
import {
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  format,
  addDays,
  subDays,
  startOfDay,
  endOfDay,
  isToday,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useToast } from '@/lib/toast'
import StepDrawer from '@/components/global/StepDrawer.vue'
import CalendarFilterPanel from '@/components/pages/calendario/CalendarFilterPanel.vue'
import { getCalendarCellAppointmentData } from '@/utils/calendarCellClick'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()

const appointmentsStore = useAppointmentsStore()
const scheduleBlocksStore = useScheduleBlocksStore()
const authStore = useAuthStore()
const clinicStore = useClinicStore()
const router = useRouter()
const route = useRoute()
const toast = useToast()

const handleDateSelect = (value) => {
    if (value && typeof value === 'object' && 'month' in value && 'year' in value) {
        selectedDate.value = new Date(value.year, value.month, 1)
    }
    else if (Array.isArray(value) && value.length === 2) {
        const startDate = value[0] instanceof Date ? value[0] : new Date(value[0])
        if (!isNaN(startDate.getTime())) {
            selectedDate.value = startDate
        }
    } else if (value instanceof Date) {
        selectedDate.value = value
    } else if (value) {
        const parsed = new Date(value)
        if (!isNaN(parsed.getTime())) {
            selectedDate.value = parsed
        }
    }
    fetchDataForView()
}

// Computed para o v-model do datepicker (adapta formato conforme a view)
const datePickerModel = computed({
    get() {
        if (calendarView.value === 'week') {
            const start = startOfWeek(selectedDate.value, { weekStartsOn: 1 })
            const end = endOfWeek(selectedDate.value, { weekStartsOn: 1 })
            return [start, end]
        }
        if (calendarView.value === 'month') {
            return { month: selectedDate.value.getMonth(), year: selectedDate.value.getFullYear() }
        }
        return selectedDate.value
    },
    set(value) {
        handleDateSelect(value)
    }
})

const isModalOpen = ref(false)
const isBlockModalOpen = ref(false)
const isDetailsModalOpen = ref(false)
const selectedEventForDetails = ref(null)
const initialAppointmentData = ref(null)
const initialBlockData = ref(null)
const selectedDate = ref(new Date())
const vueCalRef = ref(null)
const calendarView = ref(window.innerWidth <= 768 ? 'day' : 'week')
const isMobile = ref(window.innerWidth <= 768)
// Abaixo disso os filtros ficam no drawer; a coluna lateral (com um calendário inteiro) nem é montada.
const showSidePanel = ref(window.innerWidth > 1024)
const isInitialLoad = ref(true)
const isCalendarLoading = ref(false)
const isFilterDrawerOpen = ref(false)
const isQuickActionMenuOpen = ref(false)
const isConflictResolutionDrawerOpen = ref(false)
const conflictResolutionBlockId = ref(undefined)
const conflictResolutionBlockTitle = ref('')
const conflictResolutionItems = ref([])
const conflictResolutionPendingPayload = ref(null)

const statusOptions = [
  { label: 'Agendado', value: 'Agendado', color: 'bg-blue-100 text-blue-700' },
  { label: 'Confirmado', value: 'Confirmado', color: 'bg-yellow-100 text-yellow-700' },
  { label: 'Realizado', value: 'Realizado', color: 'bg-green-100 text-green-700' },
  { label: 'Cancelado', value: 'Cancelado', color: 'bg-red-100 text-red-700' },
  { label: 'Não Compareceu', value: 'Não Compareceu', color: 'bg-red-100 text-red-700 line-through' },
  { label: 'Em Atendimento', value: 'Iniciado', color: 'bg-purple-100 text-purple-700' },
]

// --- 🔎 FILTROS ---
const selectedDoctorId = ref('') // '' = Todos
// Inicializa com todos os status marcados
const selectedStatuses = ref(statusOptions.map(s => s.value))
const isDoctorSelectOpen = ref(false)

const selectedDoctor = computed(() => {
    if (!selectedDoctorId.value || !clinicStore.currentClinic?.staff) return null
    return clinicStore.currentClinic.staff.find(s => String(s._id) === String(selectedDoctorId.value))
})

function selectDoctor(doc) {
    selectedDoctorId.value = doc ? doc._id : ''
    isDoctorSelectOpen.value = false
}

// Inicializa com todos os status marcados (ou nenhum para significar todos, mas checkboxes geralmente começam marcados ou desmarcados. Vamos assumir que vazio = todos)
// Mas para UX de checkboxes, geralmente é melhor mostrar o que está ativo. Vamos iniciar com vazio (=todos) e se o usuário marcar alguns, filtra.


const weekAppointments = computed(() => appointmentsStore.appointments)
const weekBlocks = computed(() => (can('agenda.bloqueios_view') ? scheduleBlocksStore.blocks : []))

const activeDoctorIds = computed(() => {
  const staff = clinicStore.currentClinic?.staff || []
  return staff
    .filter((member) => (member.role === 'medico' || member.role === 'owner') && member.isActive !== false)
    .map((member) => String(member._id))
})

function getBlockDoctorId(block) {
  return block?.doctor?._id || block?.doctor || null
}

function normalizeDateForSignature(dateLike) {
  if (!dateLike) return ''
  const date = new Date(dateLike)
  return isNaN(date.getTime()) ? String(dateLike) : date.toISOString()
}

function buildBlockSignature(block) {
  if (!block) return ''
  const title = String(block.title || '').trim()
  const type = String(block.type || '').trim()
  const notes = String(block.notes || '').trim()
  const isAllDay = block.isAllDay ? '1' : '0'
  const start = normalizeDateForSignature(block.startAt)
  const end = normalizeDateForSignature(block.endAt)
  const createdBy = String(block.createdBy || '')
  return `${title}|${type}|${notes}|${isAllDay}|${start}|${end}|${createdBy}`
}

const allDoctorsBlockSignatures = computed(() => {
  if (!Array.isArray(weekBlocks.value) || weekBlocks.value.length === 0) return new Set()

  const doctorIds = activeDoctorIds.value
  if (doctorIds.length <= 1) return new Set()

  const signatureToDoctorSet = new Map()
  for (const block of weekBlocks.value) {
    const doctorId = getBlockDoctorId(block)
    if (!doctorId) continue

    const signature = buildBlockSignature(block)
    if (!signature) continue

    if (!signatureToDoctorSet.has(signature)) {
      signatureToDoctorSet.set(signature, new Set())
    }
    signatureToDoctorSet.get(signature).add(String(doctorId))
  }

  const result = new Set()
  for (const [signature, blockDoctorIds] of signatureToDoctorSet.entries()) {
    const isAllDoctorsBlock = doctorIds.every((doctorId) => blockDoctorIds.has(String(doctorId)))
    if (isAllDoctorsBlock) {
      result.add(signature)
    }
  }

  return result
})

const weekStart = computed(() => startOfWeek(selectedDate.value, { weekStartsOn: 1 }))
const weekEnd = computed(() => endOfWeek(selectedDate.value, { weekStartsOn: 1 }))

// --- ✨ LÓGICA DE HORÁRIO DO CALENDÁRIO ATUALIZADA ✨ ---

// Helper para converter "HH:mm" para minutos (mais robusto)
const timeToMinutes = (timeStr) => {
  if (!timeStr || !timeStr.includes(':')) return null
  const [hours, minutes] = timeStr.split(':').map(Number)
  if (isNaN(hours) || isNaN(minutes)) return null
  return hours * 60 + minutes
}

// ✨ NOVO HELPER: Converter minutos para "HH:mm"
const minutesToTime = (totalMinutes) => {
  if (isNaN(totalMinutes) || totalMinutes === Infinity || totalMinutes === -Infinity) {
    return '00:00'
  }
  const hours = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0')
  const minutes = (totalMinutes % 60).toString().padStart(2, '0')
  return `${hours}:${minutes}`
}

// Calcula o iní­cio e fim da exibição do calendário (atualizado)
const calendarTimeRange = computed(() => {
  const defaultRange = { from: 0 * 60, to: 24 * 60 } // Padrão: 00:00 - 24:00
  const clinic = authStore.user?.clinic

  if (!clinic || clinic.allowAppointmentsOutsideWorkingHours === true) {
    return defaultRange
  }

  const workingHours = clinic.workingHours
  if (!workingHours || !Array.isArray(workingHours) || workingHours.length === 0) {
    return defaultRange
  }

  const openDays = workingHours.filter((day) => day.isOpen && day.startTime && day.endTime)

  if (openDays.length === 0) {
    return defaultRange
  }

  try {
    // Mapeia horários, filtrando nulos/inválidos
    const startTimes = openDays
      .map((day) => timeToMinutes(day.startTime))
      .filter((t) => t !== null)
    const endTimes = openDays
      .map((day) => timeToMinutes(day.endTime))
      .filter((t) => t !== null)

    if (startTimes.length === 0 || endTimes.length === 0) {
      return defaultRange
    }

    const minStart = Math.min(...startTimes)
    const maxEnd = Math.max(...endTimes)

    if (minStart === Infinity || maxEnd === -Infinity) {
      return defaultRange
    }

    return { from: minStart, to: maxEnd }
  } catch (error) {
    console.error('Erro ao calcular o intervalo de tempo do calendário:', error)
    return defaultRange
  }
})

const closedTimeEvents = computed(() => {
  const clinic = authStore.user?.clinic
  if (!clinic || clinic.allowAppointmentsOutsideWorkingHours) {
    return []
  }

  const workingHours = clinic.workingHours
  if (!workingHours || !Array.isArray(workingHours)) {
    return []
  }

  const { from: globalMinStart, to: globalMaxEnd } = calendarTimeRange.value
  // Se o range já é 24h (ou padrão), não faz sentido bloquear
  if (globalMinStart === 0 && globalMaxEnd === 24 * 60) {
    return []
  }

  const events = []
  const weekStartDate = weekStart.value // Começa na Segunda (weekStartsOn: 1)
  // Mapeia os dias da semana baseado na ordem do weekStart (iniciando em Segunda)
  const dayMapping = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

  for (let i = 0; i < 7; i++) {
    const currentDate = addDays(weekStartDate, i)
    const dayName = dayMapping[i] // 'Segunda' para i=0, 'Domingo' para i=6
    const dateString = format(currentDate, 'yyyy-MM-dd')

    const dayConfig = workingHours.find((wh) => wh.day === dayName)

    if (!dayConfig || !dayConfig.isOpen) {
      events.push({
        _id: `closed-${dateString}-full`,
        start: `${dateString} ${minutesToTime(globalMinStart)}`,
        end: `${dateString} ${minutesToTime(globalMaxEnd)}`,
        class: 'clinic-closed-event',
        background: true,
      })
      continue // Próximo dia
    }

    // Caso 2: Dia "Aberto", verificar gaps
    const dayStartMinutes = timeToMinutes(dayConfig.startTime)
    const dayEndMinutes = timeToMinutes(dayConfig.endTime)

    if (dayStartMinutes === null || dayEndMinutes === null) {
      events.push({
        _id: `closed-${dateString}-invalid`,
        start: `${dateString} ${minutesToTime(globalMinStart)}`,
        end: `${dateString} ${minutesToTime(globalMaxEnd)}`,
        class: 'clinic-closed-event',
        background: true,
      })
      continue
    }

    // Gap antes de abrir
    if (dayStartMinutes > globalMinStart) {
      events.push({
        _id: `closed-${dateString}-before`,
        start: `${dateString} ${minutesToTime(globalMinStart)}`,
        end: `${dateString} ${minutesToTime(dayStartMinutes)}`,
        class: 'clinic-closed-event',
        background: true,
      })
    }

    // Gap depois de fechar
    if (dayEndMinutes < globalMaxEnd) {
      events.push({
        _id: `closed-${dateString}-after`,
        start: `${dateString} ${minutesToTime(dayEndMinutes)}`,
        end: `${dateString} ${minutesToTime(globalMaxEnd)}`,
        class: 'clinic-closed-event',
        background: true,
      })
    }
  }

  return events
})

// --- ✨ [FIM DAS MUDANÇAS] ✨ ---

const calendarHeader = computed(() => {
  if (calendarView.value === 'day') {
    // 💡 ALTERAÇÃO AQUI: Formato curto (DD/MM/AA) para mobile
    if (isMobile.value) {
      return format(selectedDate.value, 'dd/MM/yy')
    }
    // Formato longo para desktop em vista 'day'
    return format(selectedDate.value, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
  }

  const startMonth = format(weekStart.value, 'MMMM', { locale: ptBR })
  const endMonth = format(weekEnd.value, 'MMMM', { locale: ptBR })
  const year = format(weekStart.value, 'yyyy')

  if (startMonth === endMonth) {
    return `${format(weekStart.value, 'dd')} - ${format(
      weekEnd.value,
      'dd',
    )} de ${startMonth} de ${year}`
  }
  return `${format(weekStart.value, "dd 'de' MMMM")} - ${format(
    weekEnd.value,
    "dd 'de' MMMM 'de' yyyy",
  )}`
})

const getAbbreviatedDay = (fullDay) => {
  const dayName = fullDay.split(' ')[0]
  if (dayName.toLowerCase() === 'sábado') return 'SÁB'
  return dayName.substring(0, 3).toUpperCase()
}

function handleCalendarReady() {
  // console.log('VueCal @ready event fired.')
  isInitialLoad.value = false
}

async function fetchDataForView() {
  let startDate, endDate
  const view = calendarView.value
  if (view === 'day') {
    startDate = format(startOfDay(selectedDate.value), 'yyyy-MM-dd')
    endDate = format(endOfDay(selectedDate.value), 'yyyy-MM-dd')
  } else if (view === 'month') {
    // Para mês, pegamos o mês inteiro. O vue-cal pode mostrar dias de outros meses,
    // mas o foco é o mês selecionado.
    // Melhor: Pegar startOfWeek do inicio do mes e endOfWeek do fim do mes para cobrir tudo.
    const startM = startOfMonth(selectedDate.value)
    const endM = endOfMonth(selectedDate.value)
    startDate = format(startOfWeek(startM, { weekStartsOn: 1 }), 'yyyy-MM-dd')
    endDate = format(endOfWeek(endM, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  } else {
    startDate = format(weekStart.value, 'yyyy-MM-dd')
    endDate = format(endOfWeek(selectedDate.value), 'yyyy-MM-dd')
  }
  isCalendarLoading.value = true
  try {
    await Promise.allSettled([
      appointmentsStore.fetchAppointmentsByDate(startDate, endDate),
      can('agenda.bloqueios_view') ? scheduleBlocksStore.fetchBlocksByDate(startDate, endDate) : Promise.resolve(),
    ])
  } finally {
    isCalendarLoading.value = false
  }
}

function handleEditAction(eventData) {
  // console.log('DEBUG (inicio.vue): handleEditAction chamado com modo:', eventData._mode)
  initialAppointmentData.value = eventData

  // console.log(
  //   'DEBUG (inicio.vue): Dados definidos para o CreateAppointmentModal:',
  //   initialAppointmentData.value,
  // )

  isQuickActionMenuOpen.value = false
  isModalOpen.value = true
}

function openCreateBlockDrawer(baseDate = null) {
  const start = baseDate ? new Date(baseDate) : new Date()
  const end = new Date(start)
  end.setMinutes(end.getMinutes() + 30)

  initialBlockData.value = {
    startAt: start,
    endAt: end,
    // O filtro pode estar em quem já saiu; bloqueio novo é só para a equipe atual.
    doctor: activeDoctorIds.value.includes(String(selectedDoctorId.value)) ? selectedDoctorId.value : null,
  }
  isQuickActionMenuOpen.value = false
  isBlockModalOpen.value = true
}

function openCreateBlockFromMenu() {
  openCreateBlockDrawer(selectedDate.value)
}

function openCreateAppointmentFromMenu() {
  handleEditAction(null)
}

function goToPrevious() {
  const daysToSubtract = calendarView.value === 'day' ? 1 : 7
  selectedDate.value = subDays(selectedDate.value, daysToSubtract)
  fetchDataForView()
}

function goToToday() {
  selectedDate.value = new Date()
  fetchDataForView()
}

function goToNext() {
  const daysToAdd = calendarView.value === 'day' ? 1 : 7
  selectedDate.value = addDays(selectedDate.value, daysToAdd)
  fetchDataForView()
}

const updateCalendarView = () => {
  const isNowMobile = window.innerWidth <= 768
  isMobile.value = isNowMobile
  showSidePanel.value = window.innerWidth > 1024
  const newView = isNowMobile ? 'day' : 'week'

  if (calendarView.value !== newView) {
    calendarView.value = newView
    fetchDataForView()
  }
}

function handleDayHeaderClick(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return
  if (!isMobile.value) {
    selectedDate.value = date
    if (calendarView.value === 'month') {
      calendarView.value = 'week'
    } else if (calendarView.value === 'week') {
      calendarView.value = 'day'
    }
    fetchDataForView()
  }
}

function handleViewChange(event) {
  const newView = event?.view
  if (newView && newView !== calendarView.value) {
    calendarView.value = newView
    fetchDataForView()
  }
}

function backToWeekView() {
  if (!isMobile.value) {
    calendarView.value = 'week'
  }
}

async function maybeOpenCreateBlockFromQuery() {
  if (route.query.newBlock !== '1') return
  if (!can('agenda.bloqueios_manage')) return

  openCreateBlockDrawer(selectedDate.value)

  const { newBlock, ...remainingQuery } = route.query
  await router.replace({ query: remainingQuery })
}

useCreateFromQuery(() => { if (!isModalOpen.value) openCreateAppointmentFromMenu() })

const toolbarRef = ref(null)

// Informa ao botão da Lia onde fica o topo da barra flutuante (px a partir do rodapé da janela)
function syncLiaOffset() {
  const el = toolbarRef.value
  if (!el) return
  const top = el.getBoundingClientRect().top
  document.body.style.setProperty('--lia-toolbar-offset', `${Math.max(0, window.innerHeight - top)}px`)
}

onMounted(async () => {
  document.body.classList.add('has-floating-toolbar')
  updateCalendarView()
  await fetchDataForView()
  await nextTick()
  syncLiaOffset()
  window.addEventListener('resize', syncLiaOffset)
  window.addEventListener('resize', updateCalendarView)
})

watch(
  () => route.query.newBlock,
  () => {
    maybeOpenCreateBlockFromQuery()
  },
  { immediate: true },
)

onUnmounted(() => {
  document.body.classList.remove('has-floating-toolbar')
  document.body.style.removeProperty('--lia-toolbar-offset')
  window.removeEventListener('resize', syncLiaOffset)
  window.removeEventListener('resize', updateCalendarView)
})

function formatToVueCalString(dateString) {
  if (!dateString) return ''
  const d = new Date(dateString)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

const formattedEvents = computed(() => {
  if (!Array.isArray(weekAppointments.value)) return []

  // 1. Filtragem
  let filtered = weekAppointments.value

  // Filtro por Doutor
  if (selectedDoctorId.value) {
    filtered = filtered.filter(appt => {
      if (!appt.doctor) return false
      const id = appt.doctor._id || appt.doctor
      return String(id) === String(selectedDoctorId.value)
    })
  }

  // Filtro por Status
  if (selectedStatuses.value.length > 0) {
    filtered = filtered.filter(appt => {
      // Se o filtro "Iniciado" (Em Atendimento) estiver ativo, aceita tanto "Iniciado" quanto "Em Atendimento"
      if (selectedStatuses.value.includes('Iniciado') && appt.status === 'Em Atendimento') {
        return true
      }
      return selectedStatuses.value.includes(appt.status)
    })
  }

  // 2. Mapeamento
  return filtered.map((appt) => {
    if (!appt.startTime || !appt.endTime) return null

    // Tratamento seguro para status
    const rawStatus = appt.status || 'Agendado'
    const status = rawStatus.toLowerCase().replace(/ /g, '-')

    const startTime = new Date(appt.startTime)
    const endTime = new Date(appt.endTime)

    // Validação de datas
    if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) return null

    const duration = (endTime.getTime() - startTime.getTime()) / (1000 * 60) // duração em minutos

    return {
      start: formatToVueCalString(appt.startTime),
      end: formatToVueCalString(appt.endTime),
      title: appt.patient ? (appt.patient.name || 'Sem Nome') : 'Paciente Desconhecido',
      class: `clinic-event status--${status}`,
      originalEvent: appt,
      duration: duration,
      status: status,
    }
  }).filter(evt => evt !== null) // Remove nulos gerados por dados inválidos
})

const formattedBlockEvents = computed(() => {
  if (!Array.isArray(weekBlocks.value)) return []

  let filtered = weekBlocks.value

  if (selectedDoctorId.value) {
    filtered = filtered.filter((block) => {
      const doctorId = getBlockDoctorId(block)
      return String(doctorId) === String(selectedDoctorId.value)
    })
  } else {
    const sharedSignatures = allDoctorsBlockSignatures.value
    const hasMultipleDoctors = activeDoctorIds.value.length > 1
    if (hasMultipleDoctors) {
      const uniqueBlocksBySignature = new Map()
      for (const block of filtered) {
        const signature = buildBlockSignature(block)
        if (!sharedSignatures.has(signature)) continue
        if (!uniqueBlocksBySignature.has(signature)) {
          uniqueBlocksBySignature.set(signature, block)
        }
      }
      filtered = Array.from(uniqueBlocksBySignature.values())
    }
  }

  return filtered
    .map((block) => {
      if (!block?.startAt || !block?.endAt) return null

      const startTime = new Date(block.startAt)
      const endTime = new Date(block.endAt)
      if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) return null

      const duration = (endTime.getTime() - startTime.getTime()) / (1000 * 60)

      return {
        start: formatToVueCalString(block.startAt),
        end: formatToVueCalString(block.endAt),
        title: block.title || 'Bloqueio',
        class: 'clinic-closed-event clinic-doctor-block-event',
        background: true,
        originalEvent: block,
        duration,
        status: 'bloqueio',
        isScheduleBlock: true,
      }
    })
    .filter((event) => event !== null)
})

const allCalendarEvents = computed(() => {
  // Mantém eventos de fundo primeiro para não influenciar visualmente os cards de agendamento.
  return [...closedTimeEvents.value, ...formattedBlockEvents.value, ...formattedEvents.value]
})

// Mapa de contagem de agendamentos por dia (yyyy-MM-dd -> count)
const appointmentsCountByDay = computed(() => {
  const countMap = {}

  for (const evt of formattedEvents.value || []) {
    if (!evt?.start) continue

    const startStr = String(evt.start)
    const safeIso = startStr.includes(' ')
      ? startStr.replace(' ', 'T')
      : startStr

    const d = new Date(safeIso)
    if (isNaN(d.getTime())) continue

    const key = format(d, 'yyyy-MM-dd')
    countMap[key] = (countMap[key] || 0) + 1
  }

  return countMap
})

function getAppointmentCount(dateLike) {
  if (!dateLike) return 0
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike)
  if (isNaN(d.getTime())) return 0

  const key = format(d, 'yyyy-MM-dd')
  return appointmentsCountByDay.value[key] || 0
}

// --- ✨ LÓGICA DE NAVEGAÇÃO ENTRE AGENDAMENTOS ✨ ---
const sortedCalendarEvents = computed(() => {
  if (!formattedEvents.value) return []
  return [...formattedEvents.value].sort((a, b) => {
    if (a.start < b.start) return -1
    if (a.start > b.start) return 1
    return 0
  })
})

const currentAppointmentIndex = computed(() => {
  if (!selectedEventForDetails.value || !sortedCalendarEvents.value.length) return -1

  const currentId = selectedEventForDetails.value.originalEvent?._id
  if (!currentId) return -1

  return sortedCalendarEvents.value.findIndex(e => e.originalEvent._id === currentId)
})

const totalAppointmentsCount = computed(() => sortedCalendarEvents.value.length)

const hasPreviousAppointment = computed(() => currentAppointmentIndex.value > 0)
const hasNextAppointment = computed(() => currentAppointmentIndex.value !== -1 && currentAppointmentIndex.value < totalAppointmentsCount.value - 1)

function handlePreviousAppointment() {
  if (hasPreviousAppointment.value) {
    selectedEventForDetails.value = sortedCalendarEvents.value[currentAppointmentIndex.value - 1]
  }
}

function handleNextAppointment() {
  if (hasNextAppointment.value) {
    selectedEventForDetails.value = sortedCalendarEvents.value[currentAppointmentIndex.value + 1]
  }
}

// Criar um formatador é lento; este é reaproveitado em todos os eventos.
const timeFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })

function formatTime(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  return isNaN(date.getTime()) ? '' : timeFormat.format(date)
}

function parseCalendarDateTime(value) {
  if (!value) return null
  const date =
    value instanceof Date ? value : new Date(String(value).includes(' ') ? String(value).replace(' ', 'T') : value)
  return isNaN(date.getTime()) ? null : date
}

function getBlockLabelTopPercent(blockEvent) {
  const blockStart = parseCalendarDateTime(blockEvent?.start)
  const blockEnd = parseCalendarDateTime(blockEvent?.end)
  if (!blockStart || !blockEnd || blockEnd <= blockStart) return 50

  const blockDurationMinutes = (blockEnd.getTime() - blockStart.getTime()) / (1000 * 60)
  if (blockDurationMinutes <= 0) return 50

  const occupiedRanges = formattedEvents.value
    .map((appointment) => {
      const appointmentStart = parseCalendarDateTime(appointment?.start)
      const appointmentEnd = parseCalendarDateTime(appointment?.end)
      if (!appointmentStart || !appointmentEnd) return null
      if (appointmentEnd <= blockStart || appointmentStart >= blockEnd) return null

      const overlapStart = appointmentStart > blockStart ? appointmentStart : blockStart
      const overlapEnd = appointmentEnd < blockEnd ? appointmentEnd : blockEnd
      if (overlapEnd <= overlapStart) return null

      return {
        start: (overlapStart.getTime() - blockStart.getTime()) / (1000 * 60),
        end: (overlapEnd.getTime() - blockStart.getTime()) / (1000 * 60),
      }
    })
    .filter((range) => range !== null)
    .sort((a, b) => a.start - b.start)

  if (occupiedRanges.length === 0) return 50

  const mergedRanges = []
  for (const range of occupiedRanges) {
    const last = mergedRanges[mergedRanges.length - 1]
    if (!last || range.start > last.end) {
      mergedRanges.push({ ...range })
      continue
    }
    last.end = Math.max(last.end, range.end)
  }

  const freeRanges = []
  let cursor = 0
  for (const range of mergedRanges) {
    if (range.start > cursor) freeRanges.push({ start: cursor, end: range.start })
    cursor = Math.max(cursor, range.end)
  }
  if (cursor < blockDurationMinutes) freeRanges.push({ start: cursor, end: blockDurationMinutes })

  if (freeRanges.length === 0) return 8

  const minUsefulSlot = 20
  const bestRange =
    freeRanges
      .filter((range) => range.end - range.start >= minUsefulSlot)
      .sort((a, b) => b.end - b.start - (a.end - a.start))[0] ||
    freeRanges.sort((a, b) => b.end - b.start - (a.end - a.start))[0]

  const centerMinute = (bestRange.start + bestRange.end) / 2
  const topPercent = (centerMinute / blockDurationMinutes) * 100
  return Math.max(8, Math.min(92, topPercent))
}

function getScheduleBlockLabelStyle(blockEvent) {
  return {
    '--block-label-top': `${getBlockLabelTopPercent(blockEvent)}%`,
  }
}

function handleCellClick(payload) {
  // Clicar na célula cria agendamento: só para quem pode agendar.
  if (!can('atendimentos.create')) return
  const appointmentData = getCalendarCellAppointmentData(payload)
  if (!appointmentData) return
  initialAppointmentData.value = appointmentData
  isModalOpen.value = true
}

function handleEventClick(event, e) {
  // Prevent propagation if needed, though vue-cal usually handles this
  if (e && e.stopPropagation) e.stopPropagation()

  if (event?.isScheduleBlock) {
    if (!can('agenda.bloqueios_manage')) return
    initialBlockData.value = event.originalEvent
    isBlockModalOpen.value = true
    return
  }

  if (event.class && event.class.includes('clinic-closed-event')) {
    return
  }

  const currentSelectedId = selectedEventForDetails.value?.originalEvent?._id
  const clickedId = event?.originalEvent?._id
  if (isDetailsModalOpen.value && currentSelectedId && clickedId && currentSelectedId === clickedId) {
    return
  }

  console.log('DEBUG: Event clicked', event)
  selectedEventForDetails.value = event

  // Ensure modal opens after state update
  nextTick(() => {
    isDetailsModalOpen.value = true
  })
}

// Removed redundant onEventClick function as it was identical/unused


function closeModal() {
  isModalOpen.value = false
  initialAppointmentData.value = null
}

function handleAppointmentSaved() {
  fetchDataForView()
  closeModal()
}

function closeDetailsModal() {
  isDetailsModalOpen.value = false
  fetchDataForView()
}

function closeBlockModal() {
  isBlockModalOpen.value = false
  initialBlockData.value = null
}

function handleBlockSaved(blockPayload = null) {
  fetchDataForView()
  closeBlockModal()
  const conflicts = blockPayload?.conflictSummary?.conflicts || []
  if (!Array.isArray(conflicts) || conflicts.length === 0) return

  openConflictResolutionDrawer({
    blockId: blockPayload?._id || undefined,
    title: blockPayload?.title || 'Bloqueio de Agenda',
    conflicts,
    pendingPayload: null,
  })
}

function handleResolveBeforeSaveBlock({ operation = 'create', blockId = null, payload, conflicts }) {
  closeBlockModal()

  openConflictResolutionDrawer({
    blockId: undefined,
    title: payload?.title || 'Bloqueio de Agenda',
    conflicts: conflicts || [],
    pendingPayload: payload ? { operation, blockId, payload } : null,
  })
}

function openConflictResolutionDrawer({ blockId = undefined, title = 'Bloqueio de Agenda', conflicts = [], pendingPayload = null }) {
  if (!Array.isArray(conflicts) || conflicts.length === 0) return

  conflictResolutionBlockId.value = blockId
  conflictResolutionBlockTitle.value = title
  conflictResolutionPendingPayload.value = pendingPayload
  conflictResolutionItems.value = conflicts
  isConflictResolutionDrawerOpen.value = true
}

function closeConflictResolutionDrawer() {
  isConflictResolutionDrawerOpen.value = false
  conflictResolutionBlockId.value = undefined
  conflictResolutionBlockTitle.value = ''
  conflictResolutionPendingPayload.value = null
  conflictResolutionItems.value = []
  fetchDataForView()
}

async function handleConflictsResolved() {
  if (conflictResolutionPendingPayload.value?.payload) {
    const { operation = 'create', blockId = null, payload: basePayload } = conflictResolutionPendingPayload.value
    const payload = { ...basePayload, requireNoConflicts: true }

    const result =
      operation === 'update' && blockId
        ? await scheduleBlocksStore.updateBlock(blockId, payload)
        : await scheduleBlocksStore.createBlock(payload)
    const { success, error } = result

    if (!success) {
      const conflictSummary = error?.response?.data?.error?.details?.conflictSummary
      const conflictItems = conflictSummary?.conflicts || []

      if (error?.response?.status === 409 && conflictItems.length > 0) {
        toast.warning(
          operation === 'update'
            ? 'Ainda existem conflitos pendentes. Resolva-os para concluir a atualização do bloqueio.'
            : 'Ainda existem conflitos pendentes. Resolva-os para concluir a criação do bloqueio.'
        )
        openConflictResolutionDrawer({
          blockId: undefined,
          title: payload.title || 'Bloqueio de Agenda',
          conflicts: conflictItems,
          pendingPayload: conflictResolutionPendingPayload.value,
        })
        return
      }

      toast.error(
        error?.response?.data?.message ||
          (operation === 'update'
            ? 'Não foi possível atualizar o bloqueio após resolver os conflitos.'
            : 'Não foi possível criar o bloqueio após resolver os conflitos.')
      )
      return
    }

    toast.success(operation === 'update' ? 'Bloqueio atualizado com sucesso.' : 'Bloqueio criado com sucesso.')
  }

  closeConflictResolutionDrawer()
}

function handleReschedule(appointmentToReschedule) {
  // ✨ DEBUG 3: Ver o que o handleReschedule recebeu
  // console.log('DEBUG (inicio.vue): handleReschedule foi chamado.')
  // console.log(
  //   'DEBUG (inicio.vue): Recebido (deve ser o objeto do agendamento):',
  //   appointmentToReschedule,
  // )

  // A 'appointmentToReschedule' JÁ É o originalEvent (o agendamento em si)
  // ✨ A verificação de BUG estava aqui.
  if (!appointmentToReschedule) {
    console.error('DEBUG (inicio.vue): Erro! O objeto do agendamento é nulo ou indefinido.')
    toast.error('Erro ao carregar dados do agendamento.')
    closeDetailsModal()
    return
  }

  // 1. Define os dados iniciais para o modo "Reagendar" (Update)
  const patientData = appointmentToReschedule.patient
  const patientId = typeof patientData === 'object' ? patientData._id : patientData

  if (!patientId) {
    toast.error('Não foi possível identificar o paciente para o reagendamento.')
    closeDetailsModal()
    return
  }

  initialAppointmentData.value = {
    patient: patientId,
    doctor: appointmentToReschedule.doctor?._id || appointmentToReschedule.doctor || null,
    notes: appointmentToReschedule.notes || '',
    _id: appointmentToReschedule._id, // ID do agendamento para update
    _mode: 'rebook', // Modo de atualização
    startTime: appointmentToReschedule.startTime,
    endTime: appointmentToReschedule.endTime,
    date: appointmentToReschedule.startTime // Data atual para referência
  }

  isDetailsModalOpen.value = false
  nextTick(() => {
    isModalOpen.value = true
  })
}

function handleReturn(appointment) {
  const patientData = appointment.originalEvent.patient
  const patientId = typeof patientData === 'object' ? patientData._id : patientData

  if (!patientId) {
    toast.error('Não foi possível identificar o paciente.')
    return
  }

  initialAppointmentData.value = {
    patient: patientId,
    _mode: 'reschedule', // Modo de retorno (cria novo com isReturn: true)
  }

  isDetailsModalOpen.value = false
  nextTick(() => {
    isModalOpen.value = true
  })
}

function switchView(view) {
    // Normaliza o selectedDate caso esteja no formato array do week-picker
    if (Array.isArray(selectedDate.value)) {
        selectedDate.value = new Date(selectedDate.value[0])
    }
    calendarView.value = view
    fetchDataForView()
}

function toggleStatus(statusValue) {
    if (selectedStatuses.value.includes(statusValue)) {
        selectedStatuses.value = selectedStatuses.value.filter(s => s !== statusValue)
    } else {
        selectedStatuses.value.push(statusValue)
    }
}
// Helper seguro para obter o dia do mês
const getDayNumber = (heading) => {
  if (!heading || !heading.date || typeof heading.date.getDate !== 'function') {
    return ''
  }
  return heading.date.getDate()
}
</script>

<template>
  <div class="calendar-page-wrapper">
    <!-- Layout Grid: Sidebar + Calendar -->
    <div class="calendar-layout">

        <!-- SIDEBAR (Menu Direito/Esquerdo - O usuário pediu "Lado Direito") -->
        <!-- Vou colocar na esquerda pois é padrão UX, mas se ele pediu direito, podemos inverter via CSS -->
        <!-- O prompt diz: "Na aba do calendario do lado direito coloque um menu..." -->
        <!-- Se ele quer um menu NA aba do calendário, DO lado direito. Pode ser um painel lateral a direita. -->
        <!-- Vou fazer um layout com sidebar na direita (order-2) -->

        <main class="calendar-main-content">
             <!-- Botão de Filtros Mobile (Superior Direito - Minimalista) -->
             <button
               v-if="isMobile"
               @click="isFilterDrawerOpen = true"
               class="filter-fab-mobile-minimal"
             >
               <Filter :size="18" />
             </button>

	             <CreateAppointmentModal
	                v-if="isModalOpen"
	                :initial-data="initialAppointmentData"
	                @close="closeModal"
	                @saved="handleAppointmentSaved"
	                />
	            <ScheduleBlockModal
	              v-if="isBlockModalOpen"
	              :initial-data="initialBlockData"
	              @close="closeBlockModal"
	              @saved="handleBlockSaved"
                @resolve-before-save="handleResolveBeforeSaveBlock"
	            />
              <ScheduleBlockConflictResolutionDrawer
                v-if="isConflictResolutionDrawerOpen"
                :block-id="conflictResolutionBlockId"
                :block-title="conflictResolutionBlockTitle"
                :initial-conflicts="conflictResolutionItems"
                :pending-block-payload="conflictResolutionPendingPayload"
                @close="closeConflictResolutionDrawer"
                @resolved="handleConflictsResolved"
              />
	            <AppointmentDetailsModal
	                v-if="isDetailsModalOpen"
                :event="selectedEventForDetails"
                :has-previous="hasPreviousAppointment"
                :has-next="hasNextAppointment"
                :current-index="currentAppointmentIndex"
                :total-count="totalAppointmentsCount"
                @close="isDetailsModalOpen = false"
                @edit="handleEditAction"
                @previous="handlePreviousAppointment"
                @next="handleNextAppointment"
                @return="handleReturn(selectedEventForDetails)"
                @reschedule="handleReschedule(selectedEventForDetails.originalEvent)"
            />

	            <div class="calendar-container" :class="{ 'is-loading': isCalendarLoading }">
	                <div v-if="isCalendarLoading" class="loading-overlay">
                    <div class="loading-animation">
                    <LoaderCircle :size="32" class="animate-spin" />
                    <span>Carregando...</span>
                    </div>
                </div>
                <vue-cal
                    ref="vueCalRef"
                    @ready="handleCalendarReady"
                    class="vuecal--full-height-delete"
                    :selected-date="selectedDate"
                    :events="allCalendarEvents" :active-view="calendarView" :disable-views="['years', 'year']"
                    :on-event-click="handleEventClick"
                    :drag-to-create-event="!isMobile"
                    hide-view-selector
                    :time-from="calendarTimeRange.from"
                    :time-to="calendarTimeRange.to"
                    :time-step="30"
                    :time-cell-height="64"
                    :snap-to-time="15"
                    :min-cell-width="120"
                    locale="pt-br"
                    @cell-click="handleCellClick"
                    @event-click="handleEventClick"
                    @view-change="handleViewChange"
                    no-events-text=""
                >
                    <template #weekday-heading="{ heading }">
                    <div class="custom-weekday-heading" @click.stop="heading.date && handleDayHeaderClick(heading.date)">
                        <div class="day-name">{{ getAbbreviatedDay(heading.label) }}</div>
                        <div class="day-number" :class="{ 'is-today': heading.today }">
                        {{ getDayNumber(heading) }}
                        </div>
                    </div>
                    </template>

	                    <template #event="{ event }">
	                    <div v-if="event.class?.includes('clinic-closed-event') && !event.isScheduleBlock" class="closed-event-content">
	                        {{ event.title || 'Fechado' }}
	                    </div>

	                    <div
                        v-else-if="event.isScheduleBlock"
                        class="schedule-block-content"
                        :style="getScheduleBlockLabelStyle(event)"
                      >
                        <span class="schedule-block-title">{{ event.title }}</span>
	                    </div>

	                    <div
                        v-else-if="event.duration <= 30"
                        class="custom-event-content-short"
                        :title="`${event.title} (${formatTime(event.start)} - ${formatTime(event.end)})`"
                    >
                        <span class="event-title-short">{{ event.title }}</span>
                        <span class="event-time-short">{{ formatTime(event.start) }} - {{ formatTime(event.end) }}</span>
                    </div>

                    <div v-else class="custom-event-content-long" :title="`${event.title} (${formatTime(event.start)} - ${formatTime(event.end)})`">
                        <div class="event-title-long">{{ event.title }}</div>
                        <div class="event-time-long">
                        {{ formatTime(event.start) }} - {{ formatTime(event.end) }}
                        </div>
                    </div>
                    </template>

                    <template #cell-content="{ cell, view }">
                      <div
                        v-if="view?.id === 'month' && cell?.date"
                        class="month-cell-content"
                        @click.stop="handleDayHeaderClick(cell.date instanceof Date ? cell.date : new Date(cell.date))"
                      >
                        <span class="month-cell-day-number">
                          {{ (cell.date instanceof Date ? cell.date : new Date(cell.date)).getDate() }}
                        </span>

                        <div
                          v-if="getAppointmentCount(cell.date) > 0"
                          class="events-count-badge"
                        >
                          {{ getAppointmentCount(cell.date) }}
                        </div>
                      </div>
                    </template>
                </vue-cal>
            </div>
             <!-- Toolbar Flutuante (apenas navegação) -->
            <footer ref="toolbarRef" class="calendar-toolbar-floating">
            <div class="calendar-nav">
                <button @click="goToPrevious" class="nav-btn" title="Anterior">
                <ChevronLeft :size="20" />
                </button>

                <div class="nav-center-content">
                <button
                    v-if="calendarView === 'day' && !isMobile"
                    @click="backToWeekView"
                    class="today-btn week-btn"
                >
                    <ChevronLeft :size="16" />
                    Semana
                </button>
                <button @click="goToToday" class="today-btn">Hoje</button>

                 <!-- Aqui ficava o DatePicker, removido -->
                 <span class="calendar-header-display">{{ calendarHeader }}</span>

                </div>

                <button @click="goToNext" class="nav-btn" title="Próximo">
                <ChevronRight :size="20" />
                </button>

	                <div class="separator-vertical"></div>
	                <div v-if="can('atendimentos.create') || can('agenda.bloqueios_manage')" class="quick-actions-wrapper" v-click-outside="() => (isQuickActionMenuOpen = false)">
	                  <button class="new-appointment-btn" @click.stop="isQuickActionMenuOpen = !isQuickActionMenuOpen" title="Novo">
	                    <Plus :size="20" />
	                  </button>

	                  <div v-if="isQuickActionMenuOpen" class="quick-actions-menu">
	                    <button v-if="can('atendimentos.create')" class="quick-action-item" @click="openCreateAppointmentFromMenu">
	                      <CalendarPlus :size="14" />
	                      Criar agendamento
	                    </button>
	                    <button v-if="can('agenda.bloqueios_manage')" class="quick-action-item" @click="openCreateBlockFromMenu">
	                      <CalendarMinus :size="14" />
	                      Adicionar Bloqueio
	                    </button>
	                  </div>
	                </div>
	            </div>
	            </footer>
	        </main>

        <!-- SIDEBAR - Lado Direito -->
        <aside v-if="showSidePanel" class="calendar-sidebar-panel">
            <CalendarFilterPanel
                v-model:calendarView="calendarView"
                v-model:datePickerModel="datePickerModel"
                v-model:selectedDoctorId="selectedDoctorId"
                v-model:selectedStatuses="selectedStatuses"
                :statusOptions="statusOptions"
                :is-mobile="isMobile"
                @switchView="switchView"
                @selectDoctor="selectDoctor"
                @toggleStatus="toggleStatus"
            />
        </aside>

        <!-- Drawer de Filtros (Mobile) -->
        <StepDrawer
            v-if="isFilterDrawerOpen"
            size="lg"
            title="Filtros e opções"
            subtitle="Personalize sua visualização do calendário."
            cancel-label="Fechar"
            finish-label="Aplicar filtros"
            @finish="isFilterDrawerOpen = false"
            @close="isFilterDrawerOpen = false"
        >

            <CalendarFilterPanel
                v-model:calendarView="calendarView"
                v-model:datePickerModel="datePickerModel"
                v-model:selectedDoctorId="selectedDoctorId"
                v-model:selectedStatuses="selectedStatuses"
                :statusOptions="statusOptions"
                :is-mobile="isMobile"
                @switchView="switchView"
                @selectDoctor="selectDoctor"
                @toggleStatus="toggleStatus"
            />

        </StepDrawer>
    </div>
  </div>
</template>

<style src="./calendario.global.css"></style>

<style scoped src="./calendario.css"></style>
