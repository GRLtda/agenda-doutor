<script setup>
import { usePermissions } from '@/composables/usePermissions'
import AppDateRangePicker from '@/components/global/AppDateRangePicker.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import { onMounted, onUnmounted, computed, nextTick, ref, watch } from 'vue'
import { useAppointmentsStore } from '@/stores/appointments'
import { getAppointmentById } from '@/api/appointments'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { User, CalendarDays, Plus, CheckCircle, Clock, Search, Check, Play, X, CalendarPlus, Bell, AlertCircle, Ban, LayoutGrid, List, Activity, Calendar, Settings } from 'lucide-vue-next'
import { formatPhone } from '@/directives/phone-mask'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import AppointmentDetailsModal from '@/components/pages/dashboard/AppointmentDetailsModal.vue'
import { useToast } from '@/lib/toast'
import { apiMessage } from '@/utils/apiError'
import { format } from 'date-fns'
import { useStatusBadge } from '@/composables/useStatusBadge'
import EarlyStartDialog from '@/components/pages/atendimentos/EarlyStartDialog.vue'
import { useEarlyStart } from '@/composables/useEarlyStart'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTableList from '@/components/global/AppTableList.vue'
import CancelAppointmentSheet from '@/components/pages/dashboard/CancelAppointmentSheet.vue'
import PatientPhoneDisplay from '@/components/global/PatientPhoneDisplay.vue'
import { formatTime } from '@/utils/format'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
// Rodapé do card só existe se sobrar alguma ação permitida (sem faixa vazia no card).
function hasCardActions(appt) {
  if (appt.status === 'Cancelado') return false
  if (appt.status === 'Agendado') return can('atendimentos.edit') || can('atendimentos.cancelar')
  if (appt.status === 'Confirmado' || appt.status === 'Iniciado') return can('atendimentos.iniciar')
  if (appt.status === 'Não Compareceu') return can('atendimentos.create')
  return true
}

const appointmentsStore = useAppointmentsStore()
const authStore = useAuthStore()
const router = useRouter()
const route = useRoute()
const toast = useToast()

const isModalOpen = ref(false)
const modalInitialData = ref(null)
const isDetailsModalOpen = ref(false)
const selectedAppointment = ref(null)
const detailsLoading = ref(false)
const detailsError = ref('')
let detailsController
let detailsVersion = 0
const searchQuery = ref('')
const viewMode = ref('kanban') // 'kanban' | 'list'
const early = useEarlyStart()
const pendingStatusUpdates = ref(new Set())
const canUseKanbanDrag = ref(false)
const draggedAppointment = ref(null)
const dragOriginalStatus = ref(null)
const dragPosition = ref({ x: 0, y: 0 })
const dragStartPosition = ref({ x: 0, y: 0 })
const activeDropStatus = ref(null)
const isDraggingCard = ref(false)
const suppressCardClick = ref(false)
let dragPointerId = null
let kanbanDragMediaQuery = null

// Data Inicial: Hoje
const today = new Date()
const dateRange = ref([today, today])
const isHydratingAppointmentsFilters = ref(true)
const APPOINTMENTS_FILTER_QUERY_KEYS = ['from', 'to', 'view', 'q']

const getSingleQueryValue = (queryValue) => {
  if (Array.isArray(queryValue)) return queryValue[0]
  return typeof queryValue === 'string' ? queryValue : ''
}

const parseQueryDate = (value) => {
  if (!value || typeof value !== 'string') return null
  const parts = value.split('-')
  if (parts.length !== 3) return null

  const [year, month, day] = parts.map(Number)
  if (!year || !month || !day) return null

  const parsedDate = new Date(year, month - 1, day, 12, 0, 0, 0)
  if (Number.isNaN(parsedDate.getTime())) return null
  return parsedDate
}

const normalizeQueryObject = (query) => {
  return Object.fromEntries(
    Object.entries(query)
      .map(([key, value]) => [key, Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '')])
      .filter(([, value]) => value !== '')
      .sort(([a], [b]) => a.localeCompare(b))
  )
}

const getDateRangeForRequest = () => {
  if (!dateRange.value || !dateRange.value[0]) return { start: null, end: null }

  const startDateObj = new Date(dateRange.value[0])
  const endDateObj = new Date(dateRange.value[1] || dateRange.value[0])
  const from = startDateObj <= endDateObj ? startDateObj : endDateObj
  const to = startDateObj <= endDateObj ? endDateObj : startDateObj

  return {
    start: format(from, 'yyyy-MM-dd'),
    end: format(to, 'yyyy-MM-dd')
  }
}

const appointmentsActiveFiltersCount = computed(() => {
  let count = 0
  const defaultDay = format(today, 'yyyy-MM-dd')
  const { start, end } = getDateRangeForRequest()

  if (start && end && (start !== defaultDay || end !== defaultDay)) {
    count += 1
  }

  if (searchQuery.value.trim()) {
    count += 1
  }

  return count
})

// Definição das colunas do Kanban
const kanbanColumns = [
  { key: 'Agendado', label: 'Agendado', icon: CalendarDays, color: '#3b82f6', bgColor: '#eff6ff' },
  { key: 'Confirmado', label: 'Confirmado', icon: CheckCircle, color: '#22c55e', bgColor: '#f0fdf4' },
  { key: 'Iniciado', label: 'Em Atendimento', icon: Play, color: '#8b5cf6', bgColor: '#f5f3ff' },
  { key: 'Realizado', label: 'Realizado', icon: Check, color: '#10b981', bgColor: '#ecfdf5' },
  { key: 'Não Compareceu', label: 'Não Compareceu', icon: AlertCircle, color: '#f59e0b', bgColor: '#fffbeb' },
  { key: 'Cancelado', label: 'Cancelado', icon: Ban, color: '#ef4444', bgColor: '#fef2f2' },
]

const draggedColumn = computed(() => {
  return kanbanColumns.find(column => column.key === dragOriginalStatus.value) || kanbanColumns[0]
})

function getStatusIcon(status) {
  switch (status) {
    case 'Confirmado': return CheckCircle
    case 'Agendado': return CalendarDays
    case 'Iniciado': return Play
    case 'Finalizado': return Check
    case 'Não Compareceu': return AlertCircle
    case 'Cancelado': return Ban
    default: return Clock
  }
}

// Filtra appointments pela busca e usa a lista genérica
const filteredAppointments = computed(() => {
  // ✨ Switch to generic appointments list
  const source = appointmentsStore.appointments
  if (!source || source.length === 0) return []

  const query = searchQuery.value.toLowerCase()
  const filtered = source.filter((appt) =>
    appt.patient?.name?.toLowerCase().includes(query)
  )

  // Sort by Date (Newest > Oldest)
  return filtered.sort((a, b) => new Date(b.startTime) - new Date(a.startTime))
})

// Agrupa appointments por status para o Kanban
const appointmentsByStatus = computed(() => {
  const grouped = {}
  kanbanColumns.forEach(col => {
    grouped[col.key] = []
  })

  filteredAppointments.value.forEach(appt => {
    if (grouped[appt.status]) {
      grouped[appt.status].push(appt)
    }
  })

  // Ordena cada grupo pelo horário
  Object.keys(grouped).forEach(status => {
    grouped[status].sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
  })

  return grouped
})

// Contagem total
const totalAppointments = computed(() => filteredAppointments.value.length)

// ✨ Fetch appointments based on date range
async function fetchAppointments() {
  const { start, end } = getDateRangeForRequest()
  if (!start || !end) return

  await appointmentsStore.fetchAppointmentsByDate(start, end)
}

function formatDateDisplay(dateInput) {
  if (!dateInput) return ''
  const date = new Date(dateInput)
  return date.toLocaleDateString('pt-BR')
}

function openCreateModal() {
  modalInitialData.value = null
  isModalOpen.value = true
}

function openDetailsModal(appointment) {
  detailsController?.abort()
  detailsVersion++
  detailsLoading.value = false
  detailsError.value = ''
  // Formatar para o mesmo formato que o calendário usa
  selectedAppointment.value = {
    originalEvent: appointment,
    start: appointment.startTime,
    end: appointment.endTime,
    title: appointment.patient?.name || 'Paciente'
  }
  isDetailsModalOpen.value = true
}

function closeDetailsModal() {
  detailsController?.abort()
  detailsVersion++
  isDetailsModalOpen.value = false
  selectedAppointment.value = null
  detailsLoading.value = false
  detailsError.value = ''
  if (route.query.appointment) {
    const { appointment, ...query } = route.query
    void router.replace({ query })
  }
}

async function openAppointmentFromQuery() {
  const id = getSingleQueryValue(route.query.appointment)
  if (!id) return
  detailsController?.abort()
  const controller = new AbortController()
  detailsController = controller
  const version = ++detailsVersion
  isDetailsModalOpen.value = true
  selectedAppointment.value = null
  detailsError.value = ''
  detailsLoading.value = false
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    detailsError.value = 'O link deste atendimento está incompleto. Abra a lista de atendimentos e selecione a consulta.'
    return
  }
  detailsLoading.value = true
  try {
    const { data } = await getAppointmentById(id, { signal: controller.signal })
    if (version !== detailsVersion || controller.signal.aborted) return
    openDetailsModal(data)
  } catch (error) {
    if (version !== detailsVersion || controller.signal.aborted) return
    const status = error.response?.status
    detailsError.value = status === 404
      ? 'Este atendimento foi removido ou não está disponível para sua clínica.'
      : status === 403
        ? 'Seu acesso atual não permite consultar este atendimento.'
        : 'Não foi possível abrir este atendimento. Tente novamente.'
  } finally {
    if (version === detailsVersion) detailsLoading.value = false
  }
}

function setStatusPending(appointmentId, isPending) {
  const nextPending = new Set(pendingStatusUpdates.value)
  if (isPending) {
    nextPending.add(appointmentId)
  } else {
    nextPending.delete(appointmentId)
  }
  pendingStatusUpdates.value = nextPending
}

function isStatusPending(appointmentId) {
  return pendingStatusUpdates.value.has(appointmentId)
}

async function persistStatusChange(appointment, newStatus, { successMessage = null, refetch = false } = {}) {
  if (!appointment?._id || isStatusPending(appointment._id) || appointment.status === newStatus) return false

  const oldStatus = appointment.status
  setStatusPending(appointment._id, true)
  appointmentsStore.updateLocalStatus(appointment._id, newStatus)

  try {
    const { success, error } = await appointmentsStore.updateAppointmentStatus(appointment._id, newStatus, { refetch })

    if (success) {
      if (successMessage) toast.success(successMessage)
    } else {
      appointmentsStore.updateLocalStatus(appointment._id, oldStatus)
      toast.error(apiMessage(error, 'Não foi possível atualizar o status. Tente novamente.'))
    }

    return success
  } catch (error) {
    appointmentsStore.updateLocalStatus(appointment._id, oldStatus)
    toast.error('Erro ao atualizar status.')
    return false
  } finally {
    setStatusPending(appointment._id, false)
  }
}

async function handleStatusChange(appointment, newStatus) {
  await persistStatusChange(appointment, newStatus)
}

// Lógica de Cancelamento
const cancellationConfig = computed(() => {
  return authStore.user?.clinic?.config?.cancellationReason || 'opcional'
})

const showCancelInput = ref(false)
const apptToCancel = ref(null)
const isCancelling = ref(false)

function initiateCancel(appt) {
    if (isStatusPending(appt?._id)) return
    const requirement = cancellationConfig.value
    if (requirement === 'desativado') {
        handleStatusChange(appt, 'Cancelado')
    } else {
        apptToCancel.value = appt
        showCancelInput.value = true
    }
}

async function handleCancelConfirm(reason) {
   const requirement = cancellationConfig.value
   if (requirement === 'obrigatorio' && (!reason || !String(reason).trim())) {
      toast.warning('Por favor, informe o motivo do cancelamento.')
      return
   }
   if (!apptToCancel.value?._id || isStatusPending(apptToCancel.value._id)) return

   const appointment = apptToCancel.value
   const oldStatus = appointment.status
   isCancelling.value = true
   setStatusPending(appointment._id, true)
   appointmentsStore.updateLocalStatus(appointment._id, 'Cancelado')
   try {
       const payload = { status: 'Cancelado' }
       if (reason && String(reason).trim()) payload.cancellationReason = String(reason).trim()

       const result = await appointmentsStore.updateAppointment(appointment._id, payload, { refetch: false, setLoading: false })
       if (result.success) {
           toast.success('Agendamento cancelado com sucesso.')
           showCancelInput.value = false
           apptToCancel.value = null
       } else {
           throw result.error
       }
   } catch (error) {
       appointmentsStore.updateLocalStatus(appointment._id, oldStatus)
       toast.error(apiMessage(error, 'Não foi possível cancelar o agendamento. Tente novamente.'))
   } finally {
       setStatusPending(appointment._id, false)
       isCancelling.value = false
   }
}

function cancelCancellation() {
    showCancelInput.value = false
    apptToCancel.value = null
}

function goToAppointmentPage(appointment) {
  if (isStatusPending(appointment?._id)) return
  router.push({
    name: 'atendimento-em-andamento',
    params: {
      appointmentId: appointment._id,
      patientId: appointment.patient._id
    }
  })
}

function rebookAppointment(appointment) {
  if (isStatusPending(appointment?._id)) return
  modalInitialData.value = {
    ...appointment,
    _mode: 'rebook'
  }
  isModalOpen.value = true
}

function handleEditAction(eventData) {
  modalInitialData.value = eventData
  isModalOpen.value = true
}

// Arrastar muda o status: exige editar ou cancelar; o destino é conferido ao soltar.
const canDragCards = computed(() => can('atendimentos.edit') || can('atendimentos.cancelar'))

function isFinePointerDragEnabled(event) {
  return canUseKanbanDrag.value && canDragCards.value && event.pointerType !== 'touch' && event.button === 0
}

function getDropStatusFromPoint(x, y) {
  const element = document.elementFromPoint(x, y)
  return element?.closest?.('[data-kanban-status]')?.dataset?.kanbanStatus || null
}

function startCardDrag(appointment, event) {
  if (!isFinePointerDragEnabled(event) || isStatusPending(appointment?._id)) return

  draggedAppointment.value = appointment
  dragOriginalStatus.value = appointment.status
  dragPointerId = event.pointerId
  dragStartPosition.value = { x: event.clientX, y: event.clientY }
  dragPosition.value = { x: event.clientX, y: event.clientY }

  window.addEventListener('pointermove', handleCardDragMove, { passive: false })
  window.addEventListener('pointerup', finishCardDrag)
  window.addEventListener('pointercancel', cancelCardDrag)
}

function handleCardDragMove(event) {
  if (!draggedAppointment.value || event.pointerId !== dragPointerId) return

  const distanceX = event.clientX - dragStartPosition.value.x
  const distanceY = event.clientY - dragStartPosition.value.y
  const distance = Math.hypot(distanceX, distanceY)

  if (!isDraggingCard.value && distance < 6) return

  event.preventDefault()
  isDraggingCard.value = true
  document.body.classList.add('is-kanban-card-dragging')
  dragPosition.value = { x: event.clientX, y: event.clientY }
  activeDropStatus.value = getDropStatusFromPoint(event.clientX, event.clientY)
}

function cleanupCardDrag() {
  window.removeEventListener('pointermove', handleCardDragMove)
  window.removeEventListener('pointerup', finishCardDrag)
  window.removeEventListener('pointercancel', cancelCardDrag)
  dragPointerId = null
  activeDropStatus.value = null
  document.body.classList.remove('is-kanban-card-dragging')
}

function cancelCardDrag() {
  cleanupCardDrag()
  draggedAppointment.value = null
  dragOriginalStatus.value = null
  isDraggingCard.value = false
}

async function finishCardDrag(event) {
  if (!draggedAppointment.value || event.pointerId !== dragPointerId) return

  const appointment = draggedAppointment.value
  const targetStatus = isDraggingCard.value
    ? getDropStatusFromPoint(event.clientX, event.clientY)
    : null
  const shouldDrop = Boolean(targetStatus && targetStatus !== dragOriginalStatus.value)

  cleanupCardDrag()
  draggedAppointment.value = null
  dragOriginalStatus.value = null
  suppressCardClick.value = isDraggingCard.value
  isDraggingCard.value = false
  window.setTimeout(() => {
    suppressCardClick.value = false
  }, 80)

  if (!shouldDrop) return
  if (!can(targetStatus === 'Cancelado' ? 'atendimentos.cancelar' : 'atendimentos.edit')) return

  if (targetStatus === 'Cancelado') {
    initiateCancel(appointment)
    return
  }

  if (['Iniciado', 'Realizado'].includes(targetStatus) && !(await early.confirmEarly(appointment))) return
  persistStatusChange(appointment, targetStatus)
}

function handleCardClick(appointment) {
  if (isDraggingCard.value || suppressCardClick.value) return
  openDetailsModal(appointment)
}

function syncKanbanDragCapability() {
  canUseKanbanDrag.value = Boolean(kanbanDragMediaQuery?.matches)
}

function handleReschedule(appointment) {
  const patientId = typeof appointment.patient === 'object' ? appointment.patient._id : appointment.patient

  modalInitialData.value = {
    patient: patientId,
    _id: appointment._id,
    _mode: 'rebook',
    startTime: appointment.startTime,
    endTime: appointment.endTime,
    date: appointment.startTime
  }

  isDetailsModalOpen.value = false
  isModalOpen.value = true
}

function handleReturn(event) {
  const appointment = event.originalEvent
  const patientId = typeof appointment.patient === 'object' ? appointment.patient._id : appointment.patient

  modalInitialData.value = {
    patient: patientId,
    _mode: 'reschedule'
  }

  isDetailsModalOpen.value = false
  isModalOpen.value = true
}

const getAppointmentsFiltersFromState = () => {
  const query = {}
  const { start, end } = getDateRangeForRequest()
  const defaultDay = format(today, 'yyyy-MM-dd')

  if (start && end && (start !== defaultDay || end !== defaultDay)) {
    query.from = start
    query.to = end
  }

  if (viewMode.value === 'list') {
    query.view = viewMode.value
  }

  if (searchQuery.value.trim()) {
    query.q = searchQuery.value.trim()
  }

  return query
}

const syncAppointmentsFiltersToQuery = async () => {
  const baseQuery = { ...route.query }
  APPOINTMENTS_FILTER_QUERY_KEYS.forEach((key) => delete baseQuery[key])

  const nextQuery = { ...baseQuery, ...getAppointmentsFiltersFromState() }
  const currentNormalized = normalizeQueryObject(route.query)
  const nextNormalized = normalizeQueryObject(nextQuery)

  if (JSON.stringify(currentNormalized) === JSON.stringify(nextNormalized)) return
  await router.replace({ query: nextQuery })
}

const applyAppointmentsFiltersFromQuery = () => {
  const fromQuery = parseQueryDate(getSingleQueryValue(route.query.from))
  const toQuery = parseQueryDate(getSingleQueryValue(route.query.to))
  const viewQuery = getSingleQueryValue(route.query.view)
  const searchQueryParam = getSingleQueryValue(route.query.q)

  if (fromQuery) {
    dateRange.value = [fromQuery, toQuery || fromQuery]
  } else {
    dateRange.value = [today, today]
  }

  viewMode.value = viewQuery === 'list' ? 'list' : 'kanban'
  searchQuery.value = searchQueryParam || ''
}

watch(dateRange, async () => {
  if (isHydratingAppointmentsFilters.value) return
  await fetchAppointments()
  await syncAppointmentsFiltersToQuery()
}, { deep: true })

watch(viewMode, async () => {
  if (isHydratingAppointmentsFilters.value) return
  await syncAppointmentsFiltersToQuery()
})

watch(searchQuery, async () => {
  if (isHydratingAppointmentsFilters.value) return
  await syncAppointmentsFiltersToQuery()
})

watch(() => route.query.appointment, id => {
  if (id) void openAppointmentFromQuery()
  else closeDetailsModal()
}, { immediate: true })

watch(() => [authStore.user?._id, authStore.user?.clinic?._id || authStore.user?.clinic], closeDetailsModal)

onMounted(async () => {
  kanbanDragMediaQuery = window.matchMedia('(hover: hover) and (pointer: fine)')
  syncKanbanDragCapability()
  kanbanDragMediaQuery.addEventListener('change', syncKanbanDragCapability)
  applyAppointmentsFiltersFromQuery()
  // Deixa os watchers rodarem ainda como hidratação; senão a agenda é buscada duas vezes.
  await nextTick()
  isHydratingAppointmentsFilters.value = false
  await syncAppointmentsFiltersToQuery()
  await fetchAppointments()
})

onUnmounted(() => {
  detailsController?.abort()
  detailsVersion++

  kanbanDragMediaQuery?.removeEventListener('change', syncKanbanDragCapability)
  cleanupCardDrag()
})
</script>

<template>
  <div class="appointments-page" :class="{ 'is-kanban-card-dragging': isDraggingCard }">
    <header class="page-header">
      <div>
        <h1 class="title">Atendimentos</h1>
        <p class="subtitle">Confirme a chegada e inicie os atendimentos dos seus pacientes.</p>
      </div>
      <div class="header-actions">

        <!-- Período compartilhado com Financeiro → A receber -->
        <div class="date-picker-wrapper">
          <AppDateRangePicker class="period-picker" v-model="dateRange" />
        </div>

        <!-- <div v-if="appointmentsActiveFiltersCount > 0" class="active-filters-indicator">
          <Filter :size="13" />
          <span>{{ appointmentsActiveFiltersCount }}</span>
        </div> -->

        <!-- ✨ View Switcher -->
        <div class="view-switcher">
          <button
            @click="viewMode = 'kanban'"
            class="view-btn"
            :class="{ active: viewMode === 'kanban' }"
            title="Visualização Kanban"
          >
            <LayoutGrid :size="18" />
          </button>
          <button
            @click="viewMode = 'list'"
            class="view-btn"
            :class="{ active: viewMode === 'list' }"
            title="Visualização em Lista"
          >
            <List :size="18" />
          </button>
        </div>

      </div>
    </header>

    <div class="content-wrapper">
      <!-- Empty State -->
      <!-- <div
        v-if="!appointmentsStore.isLoading && totalAppointments === 0"
        class="empty-state"
      >
        <div class="empty-state-icon">
          <CalendarDays :size="48" />
        </div>
        <h2 class="empty-state-title">Nenhum atendimento para hoje</h2>
        <p class="empty-state-text">
          Aproveite para organizar a agenda ou marque o próximo atendimento.
        </p>
        <AppButton variant="primary" @click="openCreateModal">
          <Plus :size="16" />
          Marcar Atendimento
        </AppButton>
      </div> -->

      <!-- Kanban Board -->
      <div v-if="viewMode === 'kanban'" class="kanban-container">
        <div class="kanban-board">
          <div
            v-for="column in kanbanColumns"
            :key="column.key"
            class="kanban-column"
            :class="{ 'is-drop-target': activeDropStatus === column.key }"
            :data-kanban-status="column.key"
          >
            <!-- Column Header -->
            <div class="column-header" :style="{ '--column-color': column.color, '--column-bg': column.bgColor }">
              <div class="column-title-wrapper">
                <component :is="column.icon" :size="16" class="column-icon" />
                <span class="column-title">{{ column.label }}</span>
              </div>
              <span class="column-count">{{ appointmentsByStatus[column.key]?.length || 0 }}</span>
            </div>

            <!-- Column Content -->
            <div class="column-content">
              <!-- Skeleton Loading -->
              <template v-if="appointmentsStore.isLoading">
                <div v-for="n in 2" :key="`skel-${column.key}-${n}`" class="skeleton-card">
                  <div class="skeleton-header">
                    <AppSkeleton width="40px" height="40px" borderRadius="10px" />
                    <div class="skeleton-info">
                      <AppSkeleton width="120px" height="14px" />
                      <AppSkeleton width="90px" height="12px" />
                    </div>
                  </div>
                  <div class="skeleton-body">
                    <AppSkeleton width="80px" height="22px" borderRadius="6px" />
                  </div>
                  <div class="skeleton-footer">
                    <AppSkeleton width="100%" height="32px" borderRadius="8px" />
                  </div>
                </div>
              </template>

              <!-- Appointment Cards -->
              <template v-else>
                <TransitionGroup name="card" tag="div" class="cards-wrapper">
                  <div
                    v-for="appt in appointmentsByStatus[column.key]"
                    :key="appt._id"
                    class="appointment-card"
                    :class="{
                      'is-drag-source': isDraggingCard && draggedAppointment?._id === appt._id,
                      'is-status-pending': isStatusPending(appt._id),
                      'is-draggable': canUseKanbanDrag && canDragCards
                    }"
                    @pointerdown="startCardDrag(appt, $event)"
                    @click="handleCardClick(appt)"
                  >
                    <div class="card-header">
                      <div class="patient-info">
                        <div class="patient-avatar" :style="{ '--avatar-color': column.color }">
                          {{ appt.patient.name.charAt(0) }}
                        </div>
                        <div class="patient-details">
                          <span class="patient-name">{{ appt.patient.name }}</span>
                          <PatientPhoneDisplay
                             v-if="appt.patient.phone"
                             :phone="appt.patient.phone"
                             :country-code="appt.patient.countryCode"
                             :show-flag="false"
                             class="patient-phone"
                          />
                          <span v-else class="patient-phone">Sem telefone</span>
                        </div>
                      </div>
                      <div class="status-wrapper">
                        <span
                          :class="['status-badge-pill', useStatusBadge(appt.status).badgeClass]"
                          :style="useStatusBadge(appt.status).badgeStyle"
                        >
                          <component :is="getStatusIcon(appt.status)" :size="12" />
                          {{ useStatusBadge(appt.status).displayText }}
                        </span>
                      </div>
                    </div>

                    <div class="card-body">
                      <div class="tags-row" v-if="appt.sendReminder">
                        <span class="tag-pill tag-reminder" title="Lembretes Ativos">
                          <Bell :size="12" /> Lembretes
                        </span>
                      </div>

                      <div class="time-row">
                        <div class="time-badge">
                          <Clock :size="14" />
                          <span>{{ formatTime(appt.startTime) }} - {{ formatTime(appt.endTime) }}</span>
                        </div>
                      </div>
                    </div>

                    <div class="card-footer" v-if="hasCardActions(appt)">
                      <template v-if="appt.status === 'Agendado'">
                        <AppButton
                          v-if="can('atendimentos.edit')"
                          @click.stop="handleStatusChange(appt, 'Confirmado')"
                          variant="secondary"
                          size="sm"
                          title="Confirmar Chegada"
                          class="flex-grow"
                          :disabled="isStatusPending(appt._id)"
                          :loading="isStatusPending(appt._id)"
                        >
                          <Check :size="16" /> Confirmar
                        </AppButton>
                        <AppButton
                          v-if="can('atendimentos.cancelar')"
                          @click.stop="initiateCancel(appt)"
                          variant="dangerous"
                          size="sm"
                          title="Cancelar"
                          class="cancel-btn"
                          :disabled="isStatusPending(appt._id)"
                        >
                          <X :size="18" />
                          <span class="btn-text">Cancelar</span>
                        </AppButton>
                      </template>
                      <template v-else-if="appt.status === 'Confirmado'">
                        <AppButton v-if="can('atendimentos.iniciar')" @click.stop="goToAppointmentPage(appt)" variant="primary" size="sm" class="flex-grow" :disabled="isStatusPending(appt._id)">
                          <Play :size="16" /> Iniciar
                        </AppButton>
                      </template>
                      <template v-else-if="appt.status === 'Iniciado'">
                        <AppButton v-if="can('atendimentos.iniciar')" @click.stop="goToAppointmentPage(appt)" variant="primary" size="sm" class="flex-grow" :disabled="isStatusPending(appt._id)">
                          <Play :size="16" /> Continuar
                        </AppButton>
                      </template>
                      <template v-else-if="appt.status === 'Não Compareceu'">
                        <AppButton v-if="can('atendimentos.create')" @click.stop="rebookAppointment(appt)" variant="warning" size="sm" class="flex-grow" :disabled="isStatusPending(appt._id)">
                          <CalendarPlus :size="16" /> Reagendar
                        </AppButton>
                      </template>
                      <template v-else>
                        <AppButton @click.stop="can('atendimentos.iniciar') ? goToAppointmentPage(appt) : openDetailsModal(appt)" variant="default" size="sm" class="flex-grow" :disabled="isStatusPending(appt._id)">
                          Ver detalhes
                        </AppButton>
                      </template>
                    </div>
                  </div>
                </TransitionGroup>

                <!-- Empty column state -->
                <div v-if="!appointmentsByStatus[column.key]?.length" class="empty-column">
                  <component :is="column.icon" :size="24" class="empty-icon" />
                  <span>Nenhum atendimento</span>
                </div>
              </template>
            </div>
          </div>
        </div>
        <div
          v-if="isDraggingCard && draggedAppointment"
          class="drag-ghost-card"
          :style="{
            '--ghost-color': draggedColumn.color,
            transform: `translate3d(${dragPosition.x + 14}px, ${dragPosition.y + 14}px, 0)`
          }"
        >
          <div class="ghost-header">
            <div class="patient-avatar" :style="{ '--avatar-color': draggedColumn.color }">
              {{ draggedAppointment.patient?.name?.charAt(0) || '?' }}
            </div>
            <div class="patient-details">
              <span class="patient-name">{{ draggedAppointment.patient?.name || 'Paciente' }}</span>
              <span class="patient-phone">{{ formatTime(draggedAppointment.startTime) }} - {{ formatTime(draggedAppointment.endTime) }}</span>
            </div>
          </div>
        </div>
      </div>
      <!-- ✨ List View -->
      <div v-else-if="viewMode === 'list'" class="list-container">
        <AppTableList
          :loading="appointmentsStore.isLoading"
          :is-empty="!appointmentsStore.isLoading && filteredAppointments.length === 0"
          empty-title="Nenhum atendimento encontrado"
          empty-message="Tente ajustar os filtros ou busque por outro termo."
          :hide-header="true"
        >
          <div class="appointments-table-wrapper">
            <table class="appointments-table">
              <thead>
                <tr>
                  <th>
                     <div class="th-content">
                        <User :size="16" class="icon-slate" />
                        Paciente
                     </div>
                  </th>
                  <th>
                     <div class="th-content centered">
                        <Activity :size="16" class="icon-slate" />
                        Status
                     </div>
                  </th>
                  <th>
                     <div class="th-content centered">
                         <Calendar :size="16" class="icon-slate" />
                         Data e Hora
                     </div>
                  </th>
                  <th class="centered-header">
                     <div class="th-content centered">
                        <Settings :size="16" class="icon-slate" />
                        Ações
                     </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="appt in filteredAppointments" :key="appt._id" class="appointment-row" @click="openDetailsModal(appt)">
                  <td>
                    <div class="mobile-label">
                      <!-- Responsive Avatar in Label -->
                      <div class="patient-avatar-sm" :style="{ '--avatar-color': '#3b82f6' }">
                        {{ appt.patient?.name?.charAt(0) || '?' }}
                      </div>
                      <span>Paciente</span>
                    </div>
                    <div class="patient-cell">
                      <!-- Content Avatar (Hidden on mobile via CSS) -->
                      <div class="patient-avatar-sm" :style="{ '--avatar-color': '#3b82f6' }">
                        {{ appt.patient?.name?.charAt(0) || '?' }}
                      </div>
                      <div class="patient-info-col">
                         <span class="patient-name-list">{{ appt.patient?.name || 'Sem nome' }}</span>
                         <PatientPhoneDisplay
                            v-if="appt.patient?.phone"
                            :phone="appt.patient.phone"
                            :country-code="appt.patient.countryCode"
                            :show-flag="false"
                            class="patient-phone-list"
                         />
                         <span v-else class="patient-phone-list">Sem telefone</span>
                      </div>
                    </div>
                  </td>
                  <td class="cell-center">
                    <div class="mobile-label">
                      <Activity :size="16" class="icon-slate" />
                      <span>Status</span>
                    </div>
                    <span
                      :class="['status-badge-list', useStatusBadge(appt.status).badgeClass]"
                      :style="useStatusBadge(appt.status).badgeStyle"
                    >
                      <component :is="getStatusIcon(appt.status)" :size="14" />
                      {{ useStatusBadge(appt.status).displayText }}
                    </span>
                  </td>
                  <td class="cell-center">
                    <div class="mobile-label">
                      <Calendar :size="16" class="icon-slate" />
                      <span>Data e Hora</span>
                    </div>
                    <div class="datetime-cell centered">
                      <span class="date">{{ formatDateDisplay(appt.startTime) }}</span>
                      <span class="time">{{ formatTime(appt.startTime) }} - {{ formatTime(appt.endTime) }}</span>
                    </div>
                  </td>
                  <td class="actions-cell">
                    <div class="mobile-label">
                      <Settings :size="16" class="icon-slate" />
                      <span>Ações</span>
                    </div>
                    <AppDropdownActions :disabled="isStatusPending(appt._id)">
                      <template #default="{ close }">
                        <template v-if="appt.status === 'Agendado' && can('atendimentos.edit')">
                          <button
                            @click.stop="close(), handleStatusChange(appt, 'Confirmado')"
                            class="dropdown-item success"
                            :disabled="isStatusPending(appt._id)"
                          >
                            <Check :size="16" />
                            Confirmar
                          </button>
                        </template>
                        <template v-if="(appt.status === 'Confirmado' || appt.status === 'Iniciado') && can('atendimentos.iniciar')">
                          <button
                            @click.stop="close(), goToAppointmentPage(appt)"
                            class="dropdown-item primary"
                            :disabled="isStatusPending(appt._id)"
                          >
                            <Play :size="16" />
                            Atender
                          </button>
                        </template>
                        <button
                          @click.stop="close(), openDetailsModal(appt)"
                          class="dropdown-item"
                        >
                          <Search :size="16" />
                          Detalhes
                        </button>
                      </template>
                    </AppDropdownActions>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </AppTableList>
      </div>
    </div>
  </div>

  <EarlyStartDialog :early="early" />

  <AppointmentDetailsModal
    v-if="isDetailsModalOpen"
    :event="selectedAppointment"
    :loading="detailsLoading"
    :error="detailsError"
    @retry="openAppointmentFromQuery"
    @close="closeDetailsModal"
    @edit="handleEditAction"
    @return="handleReturn(selectedAppointment)"
    @reschedule="handleReschedule(selectedAppointment.originalEvent)"
  />

  <CreateAppointmentModal
    v-if="isModalOpen"
    :initial-data="modalInitialData"
    @close="isModalOpen = false"
  />

  <!-- Modal de Cancelamento (BottomSheet adaptado) -->
  <CancelAppointmentSheet
    v-if="showCancelInput"
    :loading="isCancelling"
    @close="cancelCancellation"
    @confirm="handleCancelConfirm"
  />
</template>

<style scoped>
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.title {
  font-size: 2rem;
  font-weight: 700;
  color: var(--ds-slate-800);
  margin-bottom: 0.25rem;
  letter-spacing: -0.02em;
}

.subtitle {
  color: var(--ds-slate-500);
  font-size: 0.95rem;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.active-filters-indicator {
  height: 34px;
  min-width: 34px;
  padding: 0 0.55rem;
  display: none;
  border-radius: 999px;
  border: 1px solid var(--ds-brand-100);
  background: var(--ds-brand-75);
  color: var(--azul-principal);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  font-size: 0.76rem;
  font-weight: 700;
  line-height: 1;
}

.content-wrapper {
  min-height: calc(100vh - 280px);
}

.date-picker-wrapper {
  width: auto;
}

@media (max-width: 768px) {
  .page-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }

  .header-actions {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
  }

  .date-picker-wrapper {
    width: 100%;
  }

  .active-filters-indicator {
    align-self: flex-start;
    display: none;
  }

  /* Make buttons full width inside header-actions if they aren't already */
  .header-actions > button,
  .header-actions .view-switcher {
     width: 100%;
     display: flex;
     justify-content: center;
  }

  .view-switcher {
      justify-content: center;
  }
}

.separator {
  color: var(--ds-slate-400);
  font-size: 0.85rem;
  font-weight: 400;
}

/* Kanban Container */
.kanban-container {
  width: 100%;
}

.kanban-board {
  display: flex;
  gap: 0.3rem;
  width: 100%;
}

/* Kanban Column */
.kanban-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background-color: var(--ds-slate-50);
  border-radius: 0.75rem;
  border: 1px solid var(--ds-slate-200);
  height: 75vh;
  transition: border-color 0.22s ease, box-shadow 0.22s ease, background-color 0.22s ease;
}

.kanban-column.is-drop-target {
  background-color: var(--branco);
  border-color: var(--ds-brand-200);
  box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.1), 0 6px 16px rgba(15, 23, 42, 0.04);
}

.column-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 0.75rem;
  border-bottom: 1px solid var(--ds-slate-200);
  background: var(--column-bg);
  border-radius: 0.75rem 0.75rem 0 0;
  overflow: hidden;
  gap: 0.5rem;
}

.column-title-wrapper {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  overflow: hidden;
}

.column-icon {
  color: var(--column-color);
}

.column-title {
  font-weight: 600;
  font-size: 0.95rem;
  color: var(--ds-slate-800);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 1;
}

.column-count {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 0.5rem;
  border-radius: 9999px;
  background-color: var(--column-color);
  color: white;
  font-size: 0.75rem;
  font-weight: 600;
}

.column-content {
  flex: 1;
  overflow-y: auto;
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.cards-wrapper {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

/* Appointment Card */
.appointment-card {
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.5rem;
  padding: 0.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  transition: all 0.2s ease;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  touch-action: manipulation;
  user-select: none;
}

.appointment-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  border-color: var(--ds-slate-300);
}

.appointment-card.is-draggable {
  cursor: grab;
}

.appointment-card.is-draggable:active {
  cursor: grabbing;
}

.appointments-page.is-kanban-card-dragging,
.appointments-page.is-kanban-card-dragging *,
:global(body.is-kanban-card-dragging),
:global(body.is-kanban-card-dragging *) {
  cursor: grabbing !important;
}

.appointment-card.is-drag-source {
  opacity: 0.35;
  transform: scale(0.98);
  box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.18);
}

.appointment-card.is-status-pending {
  opacity: 0.74;
}

.drag-ghost-card {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 3000;
  width: min(260px, calc(100vw - 32px));
  pointer-events: none;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(148, 163, 184, 0.35);
  border-top-color: color-mix(in srgb, var(--ghost-color) 45%, var(--branco));
  border-radius: 14px;
  padding: 0.65rem;
  box-shadow: 0 18px 44px rgba(15, 23, 42, 0.18), 0 0 0 4px rgba(255, 255, 255, 0.35);
  backdrop-filter: blur(10px);
  animation: dragBubbleIn 0.16s cubic-bezier(0.2, 0.9, 0.2, 1.2);
  will-change: transform;
}

.ghost-header {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem;
}

.patient-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
  min-width: 0;
}

.patient-avatar {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: linear-gradient(135deg, var(--ds-slate-50) 0%, var(--ds-slate-200) 100%);
  color: var(--avatar-color, var(--azul-principal));
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 0.75rem;
  flex-shrink: 0;
  border: 1px solid var(--ds-slate-200);
}

.patient-details {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.patient-name {
  font-weight: 600;
  color: var(--ds-slate-800);
  font-size: 0.75rem;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.patient-phone {
  font-size: 0.65rem;
  color: var(--ds-slate-400);
}

.status-wrapper {
  flex-shrink: 0;
}

.status-badge-pill {
  display: none;
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.tags-row {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.tag-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.15rem 0.4rem;
  border-radius: 4px;
  font-size: 0.6rem;
  font-weight: 500;
}

.tag-reminder {
  background-color: var(--ds-amber-50);
  color: var(--ds-amber-700);
  border: 1px solid var(--ds-amber-200);
}

.time-row {
  display: flex;
  align-items: center;
}

.time-badge {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  background-color: var(--ds-slate-50);
  padding: 0.25rem 0.4rem;
  border-radius: 4px;
  color: var(--ds-slate-600);
  font-weight: 500;
  font-size: 0.7rem;
  border: 1px solid var(--ds-slate-200);
}

.card-footer {
  display: flex;
  gap: 0.35rem;
  margin-top: auto;
  padding-top: 0.4rem;
  border-top: 1px solid var(--ds-slate-100);
  flex-wrap: wrap; /* ✨ Allow buttons to wrap on small screens */
}

/* ✨ Responsive Button Text and Layout */
.cancel-btn {
  flex-grow: 1; /* Allow it to fill space if needed */
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
}

.cancel-btn .btn-text {
  display: inline; /* ✨ Show text by default as requested */
  font-size: 0.85rem;
}

/* Force buttons to fill width when they wrap */
.card-footer > button {
  flex: 1 1 120px; /* Base width before wrapping */
  justify-content: center;
  white-space: nowrap;
}

@media (max-width: 1024px) {
  .card-footer {
    gap: 0.5rem;
  }

  .card-footer > button {
    flex: 1 1 100%; /* Force buttons to stack on smaller mobile-like views */
  }
}

.flex-grow {
  flex-grow: 1;
}

/* Empty Column State */
.empty-column {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem 1rem;
  color: var(--ds-slate-400);
  gap: 0.5rem;
  text-align: center;
}

.empty-icon {
  opacity: 0.5;
}

.empty-column span {
  font-size: 0.85rem;
}

/* Empty State */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 4rem 2rem;
  background-color: var(--branco);
  border-radius: 1rem;
  border: 1px dashed var(--ds-slate-200);
}

.empty-state-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background-color: var(--ds-slate-50);
  margin-bottom: 1.5rem;
  color: var(--ds-slate-400);
}

.empty-state-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--ds-slate-800);
  margin-bottom: 0.5rem;
}

.empty-state-text {
  color: var(--ds-slate-500);
  max-width: 400px;
  margin-bottom: 1.5rem;
}

/* Skeleton Card */
.skeleton-card {
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.skeleton-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.skeleton-info {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.skeleton-body {
  padding: 0.25rem 0;
}

.skeleton-footer {
  padding-top: 0.75rem;
  border-top: 1px solid var(--ds-slate-100);
}

/* Card Transitions */
.card-enter-active,
.card-leave-active {
  transition: opacity 0.24s ease, transform 0.34s cubic-bezier(0.18, 0.89, 0.32, 1.16);
}

.card-enter-from {
  opacity: 0;
  transform: translateY(-10px) scale(0.98);
}

.card-leave-to {
  opacity: 0;
  transform: translateX(18px) scale(0.98);
}

.card-move {
  transition: transform 0.34s cubic-bezier(0.18, 0.89, 0.32, 1.16);
}

@keyframes dragBubbleIn {
  from {
    opacity: 0;
    /* filter: blur(1px); */
  }
  to {
    opacity: 1;
    /* filter: blur(0); */
  }
}

/* Responsividade */
@media (max-width: 1400px) {
  .kanban-board {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.75rem;
  }

  .kanban-column {
    height: 40vh;
    min-height: 300px;
  }
}

/* ✨ Header Controls Styles */

.date-input {
  border: none;
  background: transparent;
  font-family: inherit;
  font-size: 0.9rem;
  color: var(--ds-slate-700);
  outline: none;
  cursor: pointer;
}

.date-separator {
  color: var(--ds-slate-400);
  font-size: 0.85rem;
}

.view-switcher {
  display: flex;
  background: var(--ds-slate-100);
  padding: 0.2rem;
  border-radius: 0.5rem;
  border: 1px solid var(--ds-slate-200);
}

.view-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  color: var(--ds-slate-500);
  border-radius: 0.35rem;
  cursor: pointer;
  transition: all 0.2s;
}

.view-btn:hover {
  background: rgba(255,255,255,0.5);
  color: var(--ds-slate-700);
}

.view-btn.active {
  background: white;
  color: var(--azul-principal);
  box-shadow: 0 1px 2px rgba(0,0,0,0.05);
}

/* ✨ List View Styles */
.list-container {
  width: 100%;
  background: white;
  border-radius: 0.75rem;
  overflow: hidden;
  /* Make container fill remaining space but with a safe bottom margin */
  height: calc(100vh - 220px);
  display: flex;
  flex-direction: column;
}

.appointments-table-wrapper {
  overflow-y: auto; /* Enable vertical scrolling */
  overflow-x: auto;
  flex: 1; /* Allow wrapper to fill container */
}

/* Fix table header */
.appointments-table {
  width: 100%;
  border-collapse: collapse;
}

.appointments-table th {
  position: sticky;
  top: 0;
  z-index: 10;
  text-align: left;
  padding: 1rem;
  background: var(--ds-slate-50);
  color: var(--ds-slate-500);
  font-weight: 600;
  font-size: 0.85rem;
  border-bottom: 1px solid var(--ds-slate-200);
  box-shadow: 0 1px 2px rgba(0,0,0,0.05); /* Subtle shadow for sticky header */
}

.appointments-table td {
  padding: 1rem;
  border-bottom: 1px solid var(--ds-slate-100);
  color: var(--ds-slate-700);
  font-size: 0.95rem;
}

.appointment-row {
  cursor: pointer;
  transition: background 0.1s;
}

.appointment-row:hover {
  background: var(--ds-slate-50);
}

.status-badge-list {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.25rem 0.6rem;
  border-radius: 9999px;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
}

.patient-cell {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.patient-avatar-sm {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--ds-brand-75);
  color: var(--ds-blue-500);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 0.8rem;
}

.datetime-cell {
  display: flex;
  flex-direction: column;
}

.datetime-cell .date {
  font-weight: 500;
  color: var(--ds-slate-800);
}

.datetime-cell .time {
  font-size: 0.8rem;
  color: var(--ds-slate-500);
}

.text-right {
  text-align: right;
}

@media (max-width: 1400px) {
  .page-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }

  .header-actions {
    width: 100%;
    flex-direction: row;
    align-items: stretch;
  }

  .search-input {
    width: 100%;
  }

  .kanban-board {
    grid-template-columns: repeat(2, 1fr);
  }

  .kanban-column {
    height: 35vh;
    min-height: 280px;
  }
}

@media (max-width: 640px) {
  .title {
    font-size: 1.5rem;
  }

  .kanban-board {
    grid-template-columns: 1fr;
  }

  .kanban-column {
    height: auto;
    min-height: 200px;
    max-height: 50vh;
  }
}

/* Centered Alignment Helpers */
.datetime-cell.centered {
  align-items: center;
  justify-content: center;
  text-align: center;
  margin: 0 auto;
}

/* Updated Patient and Action Styles */
.patient-cell {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.patient-info-col {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  overflow: hidden; /* Ensure container clips content */
  min-width: 0; /* Flexbox ellipsis fix */
  flex: 1;
}

.patient-name-list {
  font-weight: 600;
  color: var(--ds-slate-800);
  font-size: 0.95rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.patient-phone-list {
  font-size: 0.8rem;
  color: var(--ds-slate-500);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.actions-cell {
  position: relative; /* Ensure dropdown positioning context */
}

/* Action Menu */
/* Custom Alignment Classes (No Tailwind) */
.th-content {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.th-content.centered {
  justify-content: center;
}

.icon-slate {
  color: var(--ds-slate-400); /* slate-400 equivalent */
}

.centered-header {
  text-align: center;
}

.cell-center {
  text-align: center;
}

/* Ensure flex parents in cells center their content if needed */
.cell-center .status-badge-list {
  margin: 0 auto;
  width: fit-content;
}

/* Mobile Label (Hidden on Desktop) */
.mobile-label {
  display: none;
}

/* Responsive Table (Card View) */
@media screen and (max-width: 768px) {
  .appointments-table thead {
    display: none;
  }

  .appointments-table,
  .appointments-table tbody,
  .appointments-table tr,
  .appointments-table td {
    display: block;
    width: 100%;
  }

  .appointments-table tr {
    margin-bottom: 1rem;
    background: white;
    border: 1px solid var(--ds-slate-200);
    border-radius: 0.75rem;
    box-shadow: 0 1px 2px rgba(0,0,0,0.05);
    padding: 0.5rem;
  }

  .appointments-table td {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem 0.5rem;
    border-bottom: 1px solid var(--ds-slate-100);
    text-align: right;
  }

  .appointments-table td:last-child {
    border-bottom: none;
  }

  /* Reveal Mobile Label */
  .mobile-label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 600;
    font-size: 0.85rem;
    color: var(--ds-slate-500);
  }

  /* Reset alignment for mobile card view */
  .cell-center,
  .appointments-table td.cell-center {
    text-align: right !important;
  }

  /* Override center margin on badge to allow space-between to work */
  .cell-center .status-badge-list {
    margin: 0 !important;
  }

  .datetime-cell.centered {
    align-items: flex-end !important;
    text-align: right !important;
    margin: 0 !important;
  }

  /* Hide the original avatar in the content cell on mobile since it's in the label now */
  .patient-cell .patient-avatar-sm {
    display: none;
  }

  .patient-cell {
     justify-content: flex-end; /* Align text to right on mobile */
  }

  .patient-info-col {
     align-items: stretch; /* Align text stack to right on mobile */
     max-width: 160px; /* Fixed width to force ellipsis on long names */
  }
}

/* Celular estreito: período em cima, seletor de visualização embaixo (senão ele sai da tela). */
@media (max-width: 360px) {
  .header-actions {
    flex-direction: column;
  }
}

@media (max-width: 768px) {
  .patient-phone,
  .tag-pill,
  .time-badge {
    font-size: 0.75rem;
  }
}
</style>
