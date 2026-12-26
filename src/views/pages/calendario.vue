<script setup>
// Calendário: cabeçalho, filtros e as visões de dia, semana e mês. Documentação: docs/calendario.md
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Ban, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, PanelRightClose, PanelRightOpen, Plus, SlidersHorizontal } from 'lucide-vue-next'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import AppButton from '@/components/global/AppButton.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import CalendarFilters from '@/components/pages/calendario/CalendarFilters.vue'
import CalendarGrid from '@/components/pages/calendario/CalendarGrid.vue'
import CalendarJump from '@/components/pages/calendario/CalendarJump.vue'
import CalendarMini from '@/components/pages/calendario/CalendarMini.vue'
import CalendarMonth from '@/components/pages/calendario/CalendarMonth.vue'
import CalendarQuickCard from '@/components/pages/calendario/CalendarQuickCard.vue'
import CalendarWeekStrip from '@/components/pages/calendario/CalendarWeekStrip.vue'
import ScheduleBlockConflictResolutionDrawer from '@/components/pages/calendario/ScheduleBlockConflictResolutionDrawer.vue'
import ScheduleBlockModal from '@/components/pages/calendario/ScheduleBlockModal.vue'
import AppointmentDetailsModal from '@/components/pages/dashboard/AppointmentDetailsModal.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import { useAgendaLive } from '@/composables/useAgendaLive'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'
import { useFormerProfessionals, withFormer } from '@/composables/useFormerProfessionals'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { useAppointmentsStore } from '@/stores/appointments'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'
import { useScheduleBlocksStore } from '@/stores/scheduleBlocks'
import { appointmentTypeLabel } from '@/utils/appointmentReturn'
import { APPOINTMENT_STATUSES, statusOf, statusTones } from '@/utils/appointmentStatus'
import { clipToDay, closedSpans, dayKey, visibleRange } from '@/utils/calendarLayout'
import { formatTime } from '@/utils/format'
import { apiMessage } from '@/utils/apiError'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can, scopeOf } = usePermissions()
const appointmentsStore = useAppointmentsStore()
const scheduleBlocksStore = useScheduleBlocksStore()
const authStore = useAuthStore()
const clinicStore = useClinicStore()
const router = useRouter()
const route = useRoute()
const toast = useToast()

// --- Visão e período ---
const isMobile = ref(window.innerWidth <= 768)
const isWide = ref(window.innerWidth >= 1280)
// O painel abre e fecha; a escolha fica guardada neste navegador.
const PANEL_KEY = 'calendario-painel'
const isPanelOpen = ref(localStorage.getItem(PANEL_KEY) !== 'fechado')
function togglePanel() {
  isPanelOpen.value = !isPanelOpen.value
  localStorage.setItem(PANEL_KEY, isPanelOpen.value ? 'aberto' : 'fechado')
}
const isAddOpen = ref(false)
const calendarView = ref(isMobile.value ? 'day' : 'week')
const selectedDate = ref(new Date())
// Para que lado o conteúdo desliza ao trocar de data (1 frente, -1 volta).
const direction = ref(0)
watch(selectedDate, (date, before) => { direction.value = Math.sign(date - before) }, { flush: 'sync' })
const views = computed(() => [{ key: 'day', label: 'Dia' }, { key: 'week', label: 'Semana' }, { key: 'month', label: 'Mês' }].filter(view => !(isMobile.value && view.key === 'week')))

const weekStart = computed(() => startOfWeek(selectedDate.value, { weekStartsOn: 1 }))
const weekDates = computed(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart.value, i)))
const monthDates = computed(() => {
  const first = startOfWeek(startOfMonth(selectedDate.value), { weekStartsOn: 1 })
  const last = endOfWeek(endOfMonth(selectedDate.value), { weekStartsOn: 1 })
  const dates = []
  for (let date = first; date <= last; date = addDays(date, 1)) dates.push(date)
  return dates
})

const yearSuffix = date => (date.getFullYear() === new Date().getFullYear() ? '' : ` de ${date.getFullYear()}`)
const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1)
const say = (date, pattern) => format(date, pattern, { locale: ptBR })
const title = computed(() => {
  const date = selectedDate.value
  // No celular o título divide a linha com os botões: "Dezembro", "Dez 2026".
  if (isMobile.value) return capitalize(say(date, calendarView.value === 'day' && !yearSuffix(date) ? 'MMMM' : 'MMM yyyy').replace('.', ''))
  if (calendarView.value === 'month') return capitalize(say(date, 'MMMM')) + (yearSuffix(date) || ` de ${date.getFullYear()}`)
  if (calendarView.value === 'day') return capitalize(say(date, "EEEE, d 'de' MMMM").replace('-feira', '')) + yearSuffix(date)
  const [start, end] = [weekStart.value, weekDates.value[6]]
  if (isSameMonth(start, end)) return `${start.getDate()} a ${say(end, "d 'de' MMMM")}${yearSuffix(end)}`
  return `${say(start, "d 'de' MMM")} a ${say(end, "d 'de' MMM")}${yearSuffix(end)}`.replaceAll('.', '')
})

// O dia usa a semana inteira já carregada: trocar de dia não espera a internet.
const period = computed(() => {
  const dates = calendarView.value === 'month' ? monthDates.value : weekDates.value
  return { start: dayKey(dates[0]), end: dayKey(dates[dates.length - 1]) }
})
const loadedPeriod = ref('')
const periodKey = computed(() => `${period.value.start}|${period.value.end}`)
const isLoading = computed(() => loadedPeriod.value !== periodKey.value)

async function fetchDataForView() {
  const key = periodKey.value
  const { start, end } = period.value
  await Promise.allSettled([
    appointmentsStore.fetchAppointmentsByDate(start, end),
    can('agenda.bloqueios_view') ? scheduleBlocksStore.fetchBlocksByDate(start, end) : Promise.resolve(),
  ])
  if (key === periodKey.value) loadedPeriod.value = key
}
watch(periodKey, fetchDataForView)

// Alguém da equipe marcou, remarcou ou bloqueou: aparece aqui sem recarregar.
useAgendaLive(async () => {
  const [events, blocks] = await Promise.all([
    appointmentsStore.peekAppointments(),
    can('agenda.bloqueios_view') ? scheduleBlocksStore.peekBlocks() : null,
  ])
  if (isConfirming.value) return false
  if (events && events.isCurrent()) appointmentsStore.showAppointments(events.list)
  if (blocks && blocks.isCurrent()) scheduleBlocksStore.showBlocks(blocks.list)
  return events !== false && blocks !== false
}, { busy: () => isConfirming.value || isLoading.value })

function move(direction) {
  const date = selectedDate.value
  selectedDate.value = calendarView.value === 'month' ? addMonths(date, direction) : addDays(date, calendarView.value === 'day' ? direction : direction * 7)
}
function goToToday() { selectedDate.value = new Date() }
// "Hoje" só aparece quando o período aberto não tem o dia de hoje.
const showsToday = computed(() => {
  if (calendarView.value === 'month') return isSameMonth(selectedDate.value, now.value)
  if (calendarView.value === 'week') return weekDates.value.some(date => isSameDay(date, now.value))
  return isSameDay(selectedDate.value, now.value)
})
function openDay(date) {
  selectedDate.value = date
  calendarView.value = 'day'
}

function onResize() {
  isWide.value = window.innerWidth >= 1280
  const mobile = window.innerWidth <= 768
  if (mobile === isMobile.value) return
  isMobile.value = mobile
  if (mobile && calendarView.value === 'week') calendarView.value = 'day'
  if (!mobile && calendarView.value === 'day') calendarView.value = 'week'
}

const now = ref(new Date())
let clock
onMounted(() => {
  void fetchDataForView()
  clock = setInterval(() => { now.value = new Date() }, 30000)
  window.addEventListener('resize', onResize)
})
onUnmounted(() => {
  clearInterval(clock)
  window.removeEventListener('resize', onResize)
})

// No celular, arrastar a grade para o lado troca o dia (ou o mês).
let dragStart = null
let hasSwiped = false
function swipeStart(event) {
  hasSwiped = false
  dragStart = isMobile.value ? { x: event.clientX, y: event.clientY } : null
}
function swipeEnd(event) {
  if (!dragStart) return
  const x = event.clientX - dragStart.x
  const y = event.clientY - dragStart.y
  dragStart = null
  if (Math.abs(x) < 60 || Math.abs(x) < Math.abs(y) * 2) return
  hasSwiped = true
  move(x < 0 ? 1 : -1)
}
// O clique que vem no fim do arrasto não pode abrir um agendamento.
function swipeClick(event) {
  if (hasSwiped) event.stopPropagation()
  hasSwiped = false
}

// --- Filtros ---
const isFilterOpen = ref(false)
const selectedDoctorId = ref('') // '' = todos
const hiddenStatuses = ref(new Set())
const { formerProfessionals } = useFormerProfessionals()
const hasFilter = computed(() => Boolean(selectedDoctorId.value || hiddenStatuses.value.size))
function toggleStatus(key) {
  const hidden = new Set(hiddenStatuses.value)
  if (!hidden.delete(key)) hidden.add(key)
  // Esconder todas deixaria a agenda parecendo vazia: volta a mostrar tudo.
  hiddenStatuses.value = hidden.size === APPOINTMENT_STATUSES.length ? new Set() : hidden
}

// --- Atendimentos ---
const statusKey = status => (status === 'Em Atendimento' ? 'Iniciado' : status || 'Agendado')
const KINDS = { Realizado: 'done', 'Não Compareceu': 'done', Cancelado: 'canceled' }

const allEvents = computed(() => (appointmentsStore.appointments || [])
  .map((appointment) => {
    const start = new Date(appointment.startTime)
    const end = new Date(appointment.endTime)
    if (!appointment.startTime || !appointment.endTime || Number.isNaN(+start) || Number.isNaN(+end)) return null
    const status = statusOf(statusKey(appointment.status))
    const name = appointment.patient ? appointment.patient.name || 'Sem nome' : 'Paciente desconhecido'
    return {
      id: appointment._id,
      startsAt: start,
      endsAt: end,
      title: name,
      start: formatTime(start),
      time: `${formatTime(start)} até ${formatTime(end)}`,
      status: status.key,
      statusLabel: status.label,
      color: status.color,
      tones: statusTones(status),
      kind: KINDS[status.key] || 'open',
      doctorId: String(appointment.doctor?._id || appointment.doctor || ''),
      doctor: appointment.doctor?.name || '',
      detail: appointment.notes || appointmentTypeLabel(appointment),
      // Formato que o AppointmentDetailsModal recebe.
      source: { start: format(start, 'yyyy-MM-dd HH:mm'), end: format(end, 'yyyy-MM-dd HH:mm'), title: name, status: status.key, duration: (end - start) / 60000, originalEvent: appointment },
    }
  })
  .filter(Boolean)
  .sort((a, b) => a.startsAt - b.startsAt))
const doctorEvents = computed(() => (selectedDoctorId.value ? allEvents.value.filter(event => event.doctorId === selectedDoctorId.value) : allEvents.value))
const events = computed(() => doctorEvents.value.filter(event => !hiddenStatuses.value.has(event.status)))
const eventsOn = (date, list = events.value) => list.flatMap((event) => {
  const span = clipToDay(event.startsAt, event.endsAt, date)
  return span ? [{ ...event, ...span }] : []
})
// Cancelado aparece na grade, mas não conta como atendimento do dia (igual ao Resumo).
const partsOf = list => APPOINTMENT_STATUSES.filter(({ key }) => key !== 'Cancelado').map(({ key, color }) => ({ key, color, count: list.filter(event => event.status === key).length })).filter(({ count }) => count)
const countOf = list => list.filter(event => event.status !== 'Cancelado').length

// Resumo e filtros falam do período à mostra.
const inPeriod = (list) => {
  const dates = calendarView.value === 'day' ? [selectedDate.value] : calendarView.value === 'week' ? weekDates.value : monthDates.value.filter(date => isSameMonth(date, selectedDate.value))
  return list.filter(event => dates.some(date => isSameDay(date, event.startsAt)))
}
const filters = computed(() => {
  const list = inPeriod(doctorEvents.value)
  const everyone = inPeriod(allEvents.value)
  const options = withFormer(
    (clinicStore.currentClinic?.staff || [])
      .filter(member => member.role === 'medico' || member.role === 'owner')
      .map(member => ({ value: String(member._id), label: member.name, person: member })),
    formerProfessionals.value,
  )
  return {
    statuses: APPOINTMENT_STATUSES.map(({ key, label, color }) => ({ key, label, color, count: list.filter(event => event.status === key).length, active: !hiddenStatuses.value.has(key) })),
    doctors: options.map(option => ({ ...option, value: String(option.value), count: countOf(everyone.filter(event => event.doctorId === String(option.value))) })),
    doctorId: selectedDoctorId.value,
    total: countOf(list),
    period: { day: isSameDay(selectedDate.value, now.value) ? 'hoje' : 'neste dia', week: 'nesta semana', month: 'neste mês' }[calendarView.value],
    loading: isLoading.value,
  }
})

// --- Bloqueios ---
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

// Sem filtro e com mais de um profissional, só aparece o bloqueio que vale para todos.
const visibleBlocks = computed(() => {
  const blocks = weekBlocks.value || []
  if (selectedDoctorId.value) return blocks.filter(block => String(getBlockDoctorId(block)) === String(selectedDoctorId.value))
  if (activeDoctorIds.value.length <= 1) return blocks
  const unique = new Map()
  for (const block of blocks) {
    const signature = buildBlockSignature(block)
    if (allDoctorsBlockSignatures.value.has(signature) && !unique.has(signature)) unique.set(signature, block)
  }
  return [...unique.values()]
})
const blocksOn = (date, blocks) => blocks.flatMap((block) => {
  const span = clipToDay(new Date(block.startAt), new Date(block.endAt), date)
  return span ? [{ id: block._id, title: block.title || 'Bloqueio', source: block, ...span }] : []
})

// --- Colunas da grade ---
const clinic = computed(() => authStore.user?.clinic)
const isSplitByDoctor = computed(() => calendarView.value === 'day' && !isMobile.value && !selectedDoctorId.value && scopeOf('agenda.view') !== 'own')
const dayDoctors = computed(() => {
  if (!isSplitByDoctor.value) return []
  const staff = clinicStore.currentClinic?.staff || []
  const dayEvents = eventsOn(selectedDate.value, doctorEvents.value)
  const doctors = new Map(staff.filter(member => member.role === 'medico' && member.isActive !== false).map(member => [String(member._id), member]))
  for (const event of dayEvents) {
    if (!doctors.has(event.doctorId)) doctors.set(event.doctorId, staff.find(member => String(member._id) === event.doctorId) || { _id: event.doctorId, name: event.doctor || 'Sem profissional' })
  }
  return doctors.size > 1 ? [...doctors.entries()] : []
})
const range = computed(() => visibleRange(clinic.value, (calendarView.value === 'day' ? [selectedDate.value] : weekDates.value).flatMap(date => eventsOn(date))))

function columnFor(date, list, blocks, extra) {
  return { date, isToday: isSameDay(date, now.value), events: list, blocks: blocksOn(date, blocks), closed: closedSpans(clinic.value, date, range.value), count: countOf(list), ...extra }
}
const dayColumn = date => columnFor(date, eventsOn(date), visibleBlocks.value, { key: dayKey(date), name: capitalize(say(date, 'EEEEEE')), number: date.getDate(), doctorId: selectedDoctorId.value })
const weekColumns = computed(() => weekDates.value.map(dayColumn))
const columns = computed(() => {
  if (calendarView.value === 'week') return weekColumns.value
  const date = selectedDate.value
  if (!dayDoctors.value.length) return [dayColumn(date)]
  const list = eventsOn(date)
  return dayDoctors.value.map(([id, person]) => columnFor(date, list.filter(event => event.doctorId === id), weekBlocks.value.filter(block => String(getBlockDoctorId(block)) === id), { key: id || 'none', name: person.name, person, doctorId: id }))
})
const showDoctor = computed(() => !selectedDoctorId.value && !dayDoctors.value.length && activeDoctorIds.value.length > 1)

const monthDays = computed(() => monthDates.value.map((date) => {
  const list = eventsOn(date)
  return {
    key: dayKey(date), date, number: date.getDate(), label: say(date, "d 'de' MMMM"), events: list.filter(event => event.status !== 'Cancelado'), parts: partsOf(list), count: countOf(list),
    isToday: isSameDay(date, now.value), isOutside: !isSameMonth(date, selectedDate.value), isClosed: isDayClosed(date),
  }
}))
function isDayClosed(date) {
  const spans = closedSpans(clinic.value, date, { from: 0, to: 1440 })
  return spans.length === 1 && spans[0].from === 0 && spans[0].to === 1440
}

// --- Janelas ---
const isModalOpen = ref(false)
const isBlockModalOpen = ref(false)
const isDetailsModalOpen = ref(false)
const selectedEventForDetails = ref(null)
const initialAppointmentData = ref(null)
const initialBlockData = ref(null)
const isConflictResolutionDrawerOpen = ref(false)
const conflictResolutionBlockId = ref(undefined)
const conflictResolutionBlockTitle = ref('')
const conflictResolutionItems = ref([])
const conflictResolutionPendingPayload = ref(null)

function handleEditAction(eventData) {
  initialAppointmentData.value = eventData
  isModalOpen.value = true
}

function handleSlot({ date, doctor }) {
  // Clicar num horário vago cria agendamento: só para quem pode agendar.
  if (!can('atendimentos.create')) return
  handleEditAction({ date, startTime: format(date, 'HH:mm'), doctor })
}

// No computador, o clique abre primeiro o cartão rápido; no celular, direto o detalhe.
const quick = shallowRef(null) // { id, anchor }
const quickEvent = computed(() => (quick.value && events.value.find(({ id }) => id === quick.value.id)?.source) || null)
const isConfirming = ref(false)
function openEvent(event, anchor) {
  if (isMobile.value) openDetails(event)
  else quick.value = { id: event.originalEvent._id, anchor }
}
function openQuickDetails() {
  const event = quickEvent.value
  quick.value = null
  openDetails(event)
}
async function confirmAppointment(appointment) {
  isConfirming.value = true
  // A cor muda na hora; se a API recusar, volta.
  appointmentsStore.updateLocalStatus(appointment._id, 'Confirmado')
  const { success, error } = await appointmentsStore.updateAppointmentStatus(appointment._id, 'Confirmado', { refetch: false })
  if (!success) {
    appointmentsStore.updateLocalStatus(appointment._id, 'Agendado')
    toast.error(apiMessage(error, 'Não foi possível confirmar. Tente novamente.'))
  }
  isConfirming.value = false
}
const attend = appointment => router.push({ name: 'atendimento-em-andamento', params: { appointmentId: appointment._id, patientId: appointment.patient?._id } })
watch([periodKey, calendarView], () => { quick.value = null })

function openDetails(event) {
  selectedEventForDetails.value = event
  isDetailsModalOpen.value = true
}

function openBlock(block) {
  if (!can('agenda.bloqueios_manage')) return
  initialBlockData.value = block
  isBlockModalOpen.value = true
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
  isFilterOpen.value = false
  isBlockModalOpen.value = true
}

async function maybeOpenCreateBlockFromQuery() {
  if (route.query.newBlock !== '1') return
  if (!can('agenda.bloqueios_manage')) return

  openCreateBlockDrawer(selectedDate.value)

  const { newBlock, ...remainingQuery } = route.query
  await router.replace({ query: remainingQuery })
}

useCreateFromQuery(() => { if (!isModalOpen.value) handleEditAction(null) })
watch(() => route.query.newBlock, () => { void maybeOpenCreateBlockFromQuery() }, { immediate: true })

// Anterior e próximo dentro do detalhe.
const sortedCalendarEvents = computed(() => events.value.map(event => event.source))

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
    patient: patientData,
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
    patient: patientData,
    _mode: 'reschedule', // Modo de retorno (cria novo com isReturn: true)
  }

  isDetailsModalOpen.value = false
  nextTick(() => {
    isModalOpen.value = true
  })
}
</script>

<template>
  <div class="calendar-page" :class="`is-${calendarView}`" :style="{ '--dir': direction }">
    <header class="page-header">
      <!-- As setas ficam antes da data, para não saírem do lugar quando o texto muda de tamanho. -->
      <div class="period">
        <div v-if="!isMobile || calendarView === 'month'" class="stepper">
          <button type="button" aria-label="Anterior" title="Anterior" @click="move(-1)"><ChevronLeft :size="20" /></button>
          <button type="button" aria-label="Próximo" title="Próximo" @click="move(1)"><ChevronRight :size="20" /></button>
        </div>
        <CalendarJump v-model="selectedDate" :label="title" />
        <Transition name="today"><button v-if="!showsToday" type="button" class="today" @click="goToToday">Hoje</button></Transition>
      </div>
      <div class="actions">
        <div class="switcher only-desktop">
          <button v-for="view in views" :key="view.key" type="button" :class="{ active: calendarView === view.key }" :aria-pressed="calendarView === view.key" @click="calendarView = view.key">{{ view.label }}</button>
        </div>
        <button v-if="isMobile" type="button" class="square" aria-label="Filtros e opções" :class="{ 'has-filter': hasFilter }" @click="isFilterOpen = true"><SlidersHorizontal :size="18" /></button>
        <PopoverRoot v-else-if="!isWide">
          <PopoverTrigger class="square labeled" :class="{ 'has-filter': hasFilter }"><SlidersHorizontal :size="16" /> Filtros</PopoverTrigger>
          <PopoverPortal>
            <PopoverContent align="end" :side-offset="8" :collision-padding="12" style="z-index: 1200; outline: none">
              <div class="floating"><CalendarFilters v-bind="filters" @toggle="toggleStatus" @update:doctor-id="selectedDoctorId = $event" /></div>
            </PopoverContent>
          </PopoverPortal>
        </PopoverRoot>
        <!-- Bloquear fica junto do botão de agendar: na setinha ou, no celular, dentro do +. -->
        <div class="add in-tab-bar">
          <AppButton v-if="!isMobile && can('atendimentos.create')" variant="primary" @click="handleEditAction(null)"><Plus :size="18" /> Novo agendamento</AppButton>
          <PopoverRoot v-if="can('agenda.bloqueios_manage') || (isMobile && can('atendimentos.create'))" v-model:open="isAddOpen">
            <PopoverTrigger as-child>
              <AppButton variant="primary" class="more" :aria-label="isMobile ? 'Adicionar' : 'Mais opções'"><ChevronDown v-if="!isMobile && can('atendimentos.create')" :size="16" /><Plus v-else :size="18" /></AppButton>
            </PopoverTrigger>
            <PopoverPortal>
              <PopoverContent align="end" :side-offset="8" :collision-padding="12" style="z-index: 1200; outline: none">
                <div class="floating add-menu">
                  <button v-if="can('atendimentos.create')" type="button" @click="isAddOpen = false; handleEditAction(null)"><CalendarPlus :size="18" /> Novo agendamento</button>
                  <button v-if="can('agenda.bloqueios_manage')" type="button" @click="isAddOpen = false; openCreateBlockDrawer(selectedDate)"><Ban :size="18" class="block-icon" /> Bloquear horário</button>
                </div>
              </PopoverContent>
            </PopoverPortal>
          </PopoverRoot>
        </div>
        <button v-if="isWide" type="button" class="square" :class="{ 'has-filter': hasFilter && !isPanelOpen }" :aria-expanded="isPanelOpen" :aria-label="isPanelOpen ? 'Fechar painel' : 'Abrir painel'" :title="isPanelOpen ? 'Fechar painel' : 'Abrir painel'" @click="togglePanel"><component :is="isPanelOpen ? PanelRightClose : PanelRightOpen" :size="18" /></button>
      </div>
    </header>

    <CalendarWeekStrip v-if="isMobile && calendarView === 'day'" class="strip" v-model="selectedDate" :today="now" />
    <div class="content" @pointerdown="swipeStart" @pointerup="swipeEnd" @pointercancel="dragStart = null" @click.capture="swipeClick">
      <CalendarMonth v-if="calendarView === 'month'" :days="monthDays" :loading="isLoading" @day="openDay" @open="openEvent" />
      <CalendarGrid
        v-else :columns="columns" :range="range" :now="now" :loading="isLoading" :show-doctor="showDoctor" :hide-heads="columns.length === 1" :wide="calendarView === 'day' && !isMobile"
        :can-create="can('atendimentos.create')" :can-edit-blocks="can('agenda.bloqueios_manage')"
        @create="handleSlot" @open="openEvent" @block="openBlock" @day="openDay"
      />
      <Transition name="panel">
        <aside v-if="isWide && isPanelOpen" class="panel" aria-label="Painel do calendário">
          <div class="panel-card"><CalendarMini v-model="selectedDate" :week="calendarView === 'week'" @browse="selectedDate = $event" /></div>
          <div class="panel-card is-scrollable"><CalendarFilters v-bind="filters" @toggle="toggleStatus" @update:doctor-id="selectedDoctorId = $event" /></div>
        </aside>
      </Transition>
    </div>
    <CalendarQuickCard :event="quickEvent" :anchor="quick?.anchor" :pending="isConfirming" @close="quick = null" @details="openQuickDetails" @confirm="confirmAppointment" @attend="attend" />

    <CreateAppointmentModal v-if="isModalOpen" :initial-data="initialAppointmentData" @close="closeModal" @saved="handleAppointmentSaved" />
    <ScheduleBlockModal v-if="isBlockModalOpen" :initial-data="initialBlockData" @close="closeBlockModal" @saved="handleBlockSaved" @resolve-before-save="handleResolveBeforeSaveBlock" />
    <ScheduleBlockConflictResolutionDrawer
      v-if="isConflictResolutionDrawerOpen" :block-id="conflictResolutionBlockId" :block-title="conflictResolutionBlockTitle" :initial-conflicts="conflictResolutionItems"
      :pending-block-payload="conflictResolutionPendingPayload" @close="closeConflictResolutionDrawer" @resolved="handleConflictsResolved"
    />
    <AppointmentDetailsModal
      v-if="isDetailsModalOpen" :event="selectedEventForDetails" :has-previous="hasPreviousAppointment" :has-next="hasNextAppointment"
      :current-index="currentAppointmentIndex" :total-count="totalAppointmentsCount" @close="isDetailsModalOpen = false" @edit="handleEditAction"
      @previous="handlePreviousAppointment" @next="handleNextAppointment" @return="handleReturn(selectedEventForDetails)" @reschedule="handleReschedule(selectedEventForDetails.originalEvent)"
    />

    <StepDrawer v-if="isFilterOpen" size="lg" title="Filtros e opções" subtitle="Escolha o que aparece no calendário." cancel-label="Fechar" finish-label="Aplicar filtros" @finish="isFilterOpen = false" @close="isFilterOpen = false">
      <div class="sheet">
        <div class="switcher"><button v-for="view in views" :key="view.key" type="button" :class="{ active: calendarView === view.key }" :aria-pressed="calendarView === view.key" @click="calendarView = view.key">{{ view.label }}</button></div>
        <CalendarFilters v-bind="filters" @toggle="toggleStatus" @update:doctor-id="selectedDoctorId = $event" />
      </div>
    </StepDrawer>
  </div>
</template>

<style scoped>
/* Fundo branco, como em Atendimentos e no Resumo. A página tem a altura da tela; quem rola é a grade. */
:global(.app-layout .main-content:has(.calendar-page)) { overflow: hidden; background-color: var(--ds-surface); }
.calendar-page { display: flex; flex-direction: column; height: 100%; padding: 1.5rem; font-family: var(--fonte-principal); color: var(--ds-text); }

/* Folga no fim da rolagem para o botão da Lia não cobrir o último horário. */
/* No celular a grade passa por trás da barra de vidro. */
:global(.app-layout .main-content.has-tab-bar:has(.calendar-page)) { padding-bottom: 0; }
:global(.main-content.has-lia .calendar-page :is(.grid .inner, .month .days, .panel .is-scrollable)) { padding-bottom: 4rem; }
:global(.main-content.has-tab-bar .calendar-page :is(.grid .inner, .month)) { padding-bottom: calc(var(--lia-toolbar-offset, 5rem) + .5rem); }
:global(.main-content.has-tab-bar.has-lia .calendar-page :is(.grid .inner, .month)) { padding-bottom: calc(var(--lia-toolbar-offset, 5rem) + 4rem); }

.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); margin-bottom: var(--ds-space-4); }
.actions { display: flex; align-items: center; gap: var(--ds-space-2); }
.switcher { display: flex; height: var(--ds-control-height-md); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); }
.period { display: flex; align-items: center; gap: var(--ds-space-3); min-width: 0; }
.stepper { display: flex; margin-left: -8px; }
.stepper button { display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--ds-text-secondary); cursor: pointer; }
.stepper button:hover { background: var(--ds-surface-muted); }
.today { flex-shrink: 0; height: 32px; padding: 0 14px; border: 0; border-radius: 99px; background: var(--ds-brand-75); font: inherit; font-size: var(--ds-font-sm); font-weight: 600; color: var(--azul-principal); cursor: pointer; transition: background-color var(--ds-duration-base) ease, opacity var(--ds-duration-base) ease, transform var(--ds-duration-base) var(--ds-ease-out); }
.today:hover { background: var(--ds-brand-100); }
.today-enter-from, .today-leave-to { opacity: 0; transform: scale(.85); }
.switcher { gap: 2px; padding: 3px; background: var(--ds-surface-muted); }
.switcher button { flex: 1; padding: 0 var(--ds-space-3); border: 0; border-radius: 7px; background: none; font: inherit; font-size: var(--ds-font-base); font-weight: 500; color: var(--ds-text-muted); cursor: pointer; }
.switcher button.active { background: var(--ds-surface); color: var(--azul-principal); box-shadow: var(--ds-shadow-xs, none); }
.square { position: relative; display: grid; place-items: center; width: 40px; height: 40px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); background: var(--ds-surface); color: var(--ds-text-secondary); cursor: pointer; }
.square:hover { background: var(--ds-surface-muted); }
.square.has-filter::after { content: ''; position: absolute; top: -3px; right: -3px; width: 10px; height: 10px; border: 2px solid var(--ds-surface); border-radius: 50%; background: var(--azul-principal); }
:is(.stepper, .switcher) button:focus-visible, .today:focus-visible, .square:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }

.labeled { display: inline-flex; align-items: center; gap: 6px; width: auto; padding: 0 var(--ds-space-3); font: inherit; font-size: var(--ds-font-base); font-weight: 500; cursor: pointer; }
.labeled:hover { background: var(--ds-surface-muted); }
.floating { width: 288px; max-height: min(560px, 80vh); overflow-y: auto; padding: var(--ds-space-5, 20px); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); font-family: var(--fonte-principal); }

.add-menu { display: grid; width: 220px; padding: 6px; }
.add-menu button { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 var(--ds-space-3); border: 0; border-radius: 10px; background: none; font: inherit; font-size: var(--ds-font-base); font-weight: 500; text-align: left; color: var(--ds-text); cursor: pointer; }
.add-menu button:hover { background: var(--ds-surface-muted); }
.add-menu button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.add-menu svg { color: var(--azul-principal); }
.add-menu .block-icon { color: var(--ds-red-500); }
.add { display: flex; }
.add .more { width: 40px; min-width: 0; padding: 0; }
.add > :not(:only-child):first-child { border-radius: var(--ds-radius-control) 0 0 var(--ds-radius-control); }
.add > .more:not(:only-child) { width: 34px; margin-left: 1px; border-radius: 0 var(--ds-radius-control) var(--ds-radius-control) 0; }

.content { flex: 1; display: flex; min-height: 0; }
.panel { display: flex; flex-direction: column; flex-shrink: 0; gap: var(--ds-space-3); width: 252px; margin-left: var(--ds-space-3); overflow: hidden; }
.panel > * { flex-shrink: 0; width: 252px; }
.panel-enter-active, .panel-leave-active { transition: width 260ms var(--ds-ease-out), margin 260ms var(--ds-ease-out), opacity 200ms ease; }
.panel-enter-from, .panel-leave-to { width: 0; margin-left: 0; opacity: 0; }
/* O mês fica parado; quem rola, se faltar altura, é o cartão de baixo, por dentro. */
.panel .is-scrollable { flex: 0 1 auto; min-height: 0; overflow: hidden auto; scrollbar-width: none; }
.panel-card { --day: 31px; --day-height: 30px; padding: 14px var(--ds-space-4); border-radius: 16px; background: var(--ds-surface-subtle); }
.sheet { display: grid; gap: var(--ds-space-6); }

@media (max-width: 1180px) and (min-width: 769px) {
  .page-header { flex-wrap: wrap; }
}
@media (max-width: 768px) {
  .calendar-page { padding: var(--ds-space-3) 0 0; }
  .page-header { gap: var(--ds-space-2); padding: 0 var(--ds-space-4); }
  .only-desktop { display: none; }
  .period { gap: var(--ds-space-2); }
  .stepper button { width: 32px; }
  .today { padding: 0 var(--ds-space-3); }
  .is-month .page-header :deep(h1) { font-size: 1.25rem; }
  .strip { margin: 0 var(--ds-space-1) var(--ds-space-3); }
  .content { touch-action: pan-y; }
}
@media (prefers-reduced-motion: reduce) { .panel-enter-active, .panel-leave-active, .today { transition: none; } }
</style>
