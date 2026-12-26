<script setup>
import { usePermissions } from '@/composables/usePermissions'
// Tela do atendimento em andamento. Fica montada no AttendanceHost (DefaultLayout)
// para poder ser minimizada sem perder o editor, o salvamento e o cronômetro.
// Documentação: docs/atendimento.md
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getAttendance, updateAppointment } from '@/api/appointments'
import { apiMessage } from '@/utils/apiError'
import { returnDate } from '@/utils/appointmentReturn'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import { useAppointmentsStore } from '@/stores/appointments'
import { useRecordsStore } from '@/stores/records'
import { usePatientsStore } from '@/stores/patients'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { useProceduresStore } from '@/stores/procedures'
import { usePatientNotesStore } from '@/stores/patientNotes'
import { useLayoutStore } from '@/stores/layout'
import { useAuthStore } from '@/stores/auth'
import { useAttendanceSessionStore, formatElapsed } from '@/stores/attendanceSession'
import {
  describeAttendanceLoadError,
  describeRecordSaveError,
  describeCheckoutError,
  nextRetryDelay,
} from '@/utils/attendanceErrors'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import BubbleMenuExtension from '@tiptap/extension-bubble-menu'

import EditorToolbar from '@/components/shared/EditorToolbar.vue'
import RecordRefineButton from '@/components/pages/appointments/RecordRefineButton.vue'
import RecordRefinementReview from '@/components/pages/appointments/RecordRefinementReview.vue'
import { useLiaStore } from '@/stores/lia'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppButton from '@/components/global/AppButton.vue'
import RecordAttachments from '@/components/pages/appointments/RecordAttachments.vue'
import AnamnesisAnswersModal from '@/components/pages/dashboard/AnamnesisAnswersModal.vue'
import AttendanceOverview from '@/components/pages/atendimentos/AttendanceOverview.vue'

import {
  LayoutDashboard,
  FileText,
  Image,
  ChevronRight,
  LogOut,
  Menu,
  X,
  Check,
  Clock,
  RotateCcw,
  Syringe,
  ScanFace,
  FileSignature,
  AlertCircle,
  WifiOff,
  Info,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  LoaderCircle,
  ChevronDown,
  ExternalLink,
  CalendarDays,
  Stethoscope,
} from 'lucide-vue-next'
import { useToast } from '@/lib/toast'

import EarlyStartDialog from '@/components/pages/atendimentos/EarlyStartDialog.vue'
import { useEarlyStart } from '@/composables/useEarlyStart'
import CheckoutModal from '@/components/modals/CheckoutModal.vue'
import { useBudgetsStore } from '@/stores/budgets'
import { agreedPayments } from '@/utils/budgets'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import AttendanceConsentTermsTab from '@/components/pages/atendimentos/AttendanceConsentTermsTab.vue'
import AssignAnamnesisModal from '@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'
import AttendanceProceduresTab from '@/components/pages/atendimentos/AttendanceProceduresTab.vue'
import PatientNotesTab from '@/components/pages/pacientes/PatientNotesTab.vue'
import FacialPlanningHofTab from '@/components/pages/pacientes/FacialPlanningHofTab.vue'

const props = defineProps({
  appointmentId: { type: String, required: true },
  patientId: { type: String, required: true },
})

const router = useRouter()
const appointmentsStore = useAppointmentsStore()
const recordsStore = useRecordsStore()
const patientsStore = usePatientsStore()
const anamnesisStore = useAnamnesisStore()
const proceduresStore = useProceduresStore()
const notesStore = usePatientNotesStore()
const layoutStore = useLayoutStore()
const authStore = useAuthStore()
const budgetsStore = useBudgetsStore()
const session = useAttendanceSessionStore()
const toast = useToast()

const appointmentId = props.appointmentId
const patientId = props.patientId
const DRAFT_KEY = `attendance-draft:${appointmentId}`

const appointment = ref(null)
const patient = ref(null)
const summary = ref(null)
const activeTab = ref('overview')
const selectedModel = ref(null)
const isViewMode = ref(false)
const isLoadingData = ref(true)
const loadError = ref(null)
let isUnmounted = false

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
// Sem prontuarios.edit o prontuário abre só para leitura (sem editor, modelos, IA nem autosave).
const canEditRecord = computed(() => can('prontuarios.edit'))

const isMobile = ref(false)
const isKeyboardOpen = ref(false)
const mobileToolbarStyle = ref({})
const isSidebarOpen = ref(false)

const currentRecord = computed(() => recordsStore.currentRecord)
const clinicName = computed(() => authStore.user?.clinic?.name || 'Clínica')
const isOwnSession = computed(() => session.appointmentId === appointmentId)

// ---------- Navegação lateral ----------
// Lista única, sem rótulos de seção.
// Abas do atendimento por permissão; sem a permissão a aba nem aparece.
const menuItems = computed(() => [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard, permission: 'atendimentos.iniciar' },
  { id: 'record', label: 'Prontuário', icon: FileText, permission: 'prontuarios.view' },
  { id: 'procedures', label: 'Procedimentos', icon: Syringe, permission: 'atendimentos.finalizar' },
  { id: 'facial-planning', label: 'Planejamento facial', icon: ScanFace, permission: 'planejamento_facial.view' },
  { id: 'consent-terms', label: 'Termos', icon: FileSignature, permission: 'termos.view' },
  { id: 'images', label: 'Fotos e anexos', icon: Image, permission: 'prontuarios.anexos' },
].filter((item) => can(item.permission)))
watch(menuItems, (items) => {
  if (!items.some((item) => item.id === activeTab.value) && items[0]) activeTab.value = items[0].id
}, { immediate: true })
const isCollapsed = computed(() => layoutStore.isSidebarCollapsed && !isMobile.value)

function selectTab(id) {
  activeTab.value = id
  isSidebarOpen.value = false
}

// O widget minimizado pode pedir para voltar direto numa aba (ex.: prontuário).
watch(() => session.requestedTab, (tab) => {
  if (!tab || !isOwnSession.value) return
  activeTab.value = tab
  session.requestedTab = null
}, { immediate: true })

// ---------- Anamneses ----------
const selectedAnamnesis = ref(null)
const showAnamnesisModal = ref(false)
const isEditingAnamnesis = ref(false)
const showAssignAnamnesisModal = ref(false)

function openAnamnesisModal(anamnesis, editMode = false) {
  selectedAnamnesis.value = anamnesis
  isEditingAnamnesis.value = editMode
  showAnamnesisModal.value = true
}

async function handleAnamnesisSaved(updatedData) {
  isEditingAnamnesis.value = false
  await anamnesisStore.fetchAnamnesisForPatient(patientId)
  if (selectedAnamnesis.value) {
    const refreshed = anamnesisStore.patientAnamneses.find(
      (anamnesis) => anamnesis._id === (updatedData?._id || selectedAnamnesis.value._id),
    )
    selectedAnamnesis.value = refreshed ? { ...refreshed } : { ...selectedAnamnesis.value, ...updatedData }
  }
}

async function handleAnamnesisAssigned() {
  await anamnesisStore.fetchAnamnesisForPatient(patientId)
}

// ---------- Notas (gaveta com a tela completa de notas) ----------
const showNotesDrawer = ref(false)
function closeNotesDrawer() {
  showNotesDrawer.value = false
  // A gaveta já buscou as notas: atualiza o resumo sem nova chamada.
  if (summary.value && notesStore.notes.length) {
    const ordered = [...notesStore.notes]
    summary.value = {
      ...summary.value,
      notes: ordered.slice(0, 5).map((note) => ({ _id: note._id, content: note.content, isPinned: !!note.isPinned, createdAt: note.createdAt })),
      hasMoreNotes: ordered.length > 5 || Boolean(notesStore.pagination?.hasMore),
    }
  } else if (summary.value) {
    summary.value = { ...summary.value, notes: [], hasMoreNotes: false }
  }
}

// ---------- Checkout / retorno ----------
const showCheckoutModal = ref(false)
const early = useEarlyStart()
const isProcessingCheckout = ref(false)
const checkoutError = ref('')
const isFinishing = ref(false)
const showReturnAppointmentModal = ref(false)
const returnAppointmentInitialData = ref(null)

// ---------- Horários e cronômetro ----------
const timeFmt = (value) => (value ? new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')
const scheduledMinutes = computed(() => {
  if (!appointment.value?.startTime || !appointment.value?.endTime) return 0
  return Math.max(0, Math.round((new Date(appointment.value.endTime) - new Date(appointment.value.startTime)) / 60000))
})
// "Mariana Couto Ferreira · atendimento de hoje, 14:00" no painel de adicionar procedimento.
const procedureDrawerSubtitle = computed(() => {
  if (!patient.value?.name || !appointment.value?.startTime) return patient.value?.name || ''
  const start = new Date(appointment.value.startTime)
  const today = start.toDateString() === new Date().toDateString()
  const day = today ? 'atendimento de hoje' : `atendimento de ${start.toLocaleDateString('pt-BR')}`
  return `${patient.value.name} · ${day}, ${timeFmt(appointment.value.startTime)}`
})
const scheduledLabel = computed(() => appointment.value ? `${timeFmt(appointment.value.startTime)} – ${timeFmt(appointment.value.endTime)}` : '')
const startedLabel = computed(() => (appointment.value?.startedAt ? timeFmt(appointment.value.startedAt) : session.startedAtMs && isOwnSession.value ? timeFmt(session.startedAtMs) : '—'))
const elapsedSeconds = computed(() => (isOwnSession.value ? session.elapsedSeconds : 0))
const elapsedLabel = computed(() => formatElapsed(elapsedSeconds.value))
const timerProgress = computed(() => (scheduledMinutes.value ? Math.min(1, elapsedSeconds.value / (scheduledMinutes.value * 60)) : 0))
const isOvertime = computed(() => scheduledMinutes.value > 0 && elapsedSeconds.value > scheduledMinutes.value * 60)
const isNearEnd = computed(() => !isOvertime.value && scheduledMinutes.value > 0 && scheduledMinutes.value * 60 - elapsedSeconds.value <= 300)
const RING = 94.25
const ringOffset = computed(() => RING * (1 - timerProgress.value))
const remainingShort = computed(() => {
  if (!scheduledMinutes.value) return 'sem duração prevista'
  const diff = Math.round((scheduledMinutes.value * 60 - elapsedSeconds.value) / 60)
  if (diff > 0) return `faltam ${diff} min`
  if (diff === 0) return 'no horário'
  return `+${Math.abs(diff)} min`
})
const remainingLong = computed(() => {
  if (!scheduledMinutes.value) return 'Sem duração prevista no agendamento'
  const diff = Math.round((scheduledMinutes.value * 60 - elapsedSeconds.value) / 60)
  if (diff > 0) return `Faltam ${diff} min dos ${scheduledMinutes.value} agendados`
  if (diff === 0) return 'No horário previsto de término'
  return `${Math.abs(diff)} min além dos ${scheduledMinutes.value} agendados`
})

// Painel do relógio: tocar no cronômetro abre os detalhes do atendimento
// (horários, salvamento, minimizar). No celular é onde ficam as informações que
// não cabem no topo. Fecha ao tocar fora, no relógio de novo ou com Esc.
const isSessionSheetOpen = ref(false)
function toggleSessionSheet() { isSessionSheetOpen.value = !isSessionSheetOpen.value }
function closeSessionSheet() { isSessionSheetOpen.value = false }
// A barra do topo escurece junto com a tela enquanto a camada escura (scrim) existe. Ao fechar, ela
// só volta a ficar acima do scrim quando ele termina de sumir (250ms); sem isso, a barra "acendia"
// em branco de uma vez enquanto o resto da tela ainda clareava aos poucos.
const isTopbarDimmed = ref(false)
let dimTimer = null
watch(isSessionSheetOpen, (open) => {
  clearTimeout(dimTimer)
  if (open) { isTopbarDimmed.value = true; return }
  dimTimer = setTimeout(() => { isTopbarDimmed.value = false }, 280)
})
onBeforeUnmount(() => clearTimeout(dimTimer))
const sheetSaveLabel = computed(() => {
  if (saveStatus.value === 'error') return { tone: 'error', text: 'Não salvo' }
  if (saveStatus.value === 'offline') return { tone: 'offline', text: 'Neste aparelho' }
  if (saveStatus.value === 'saving') return { tone: 'muted', text: 'Salvando…' }
  if (lastSaved.value) return { tone: 'ok', text: `Salvo às ${timeFmt(lastSaved.value)}` }
  return { tone: 'muted', text: 'Sem alterações' }
})
function onGlobalKeydown(event) {
  if (event.key !== 'Escape') return
  if (isSessionSheetOpen.value) { closeSessionSheet(); return }
  if (isSidebarOpen.value) isSidebarOpen.value = false
}
onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKeydown))

const finishedDuration = computed(() => {
  const a = appointment.value
  if (!a?.startedAt || !a?.finishedAt) return ''
  const minutes = Math.round((new Date(a.finishedAt) - new Date(a.startedAt)) / 60000)
  return minutes > 0 ? `${minutes} min` : ''
})

function patientAgeYears(birthDate) {
  if (!birthDate) return null
  const birth = new Date(birthDate)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--
  return age
}
// Card da paciente na sidebar
const patientLine = computed(() => {
  const parts = []
  const age = patientAgeYears(patient.value?.birthDate)
  if (age !== null) parts.push(`${age} anos`)
  if (appointment.value?.isReturn) parts.push('Retorno')
  return parts.join(' · ')
})
const appointmentDayLabel = computed(() => {
  if (!appointment.value?.startTime) return 'Agendado'
  const day = new Date(appointment.value.startTime)
  if (day.toDateString() === new Date().toDateString()) return 'Hoje'
  return day.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
})
const appointmentTypeLabel = computed(() => appointment.value?.type || '')
const topbarSubtitle = computed(() => {
  const parts = []
  const age = patientAgeYears(patient.value?.birthDate)
  if (age !== null) parts.push(`${age} anos`)
  if (appointment.value?.isReturn) parts.push('Retorno')
  if (appointment.value?.type) parts.push(appointment.value.type)
  return parts.join(' · ')
})

// ---------- Teclado virtual (barra do editor no celular) ----------
const handleViewportChange = () => {
  const isNowMobile = window.innerWidth <= 768
  isMobile.value = isNowMobile
  if (isNowMobile && window.visualViewport) {
    const viewport = window.visualViewport
    const keyboardHeight = window.innerHeight - (viewport.height + viewport.offsetTop)
    const isKeyboardUp = keyboardHeight > 100
    if (isKeyboardOpen.value !== isKeyboardUp) isKeyboardOpen.value = isKeyboardUp
    mobileToolbarStyle.value = isKeyboardUp
      ? { transform: `translateY(-${keyboardHeight}px)`, visibility: 'visible' }
      : { transform: 'translateY(100%)', visibility: 'hidden' }
  } else {
    isKeyboardOpen.value = false
    mobileToolbarStyle.value = { transform: 'translateY(100%)', visibility: 'hidden' }
  }
}

// ---------- Salvamento do prontuário ----------
// Estados: idle | saving | saved | error | offline. Rascunho local em
// localStorage até o servidor confirmar. Ver docs/atendimento.md#salvamento-do-prontuário
const saveStatus = ref('idle')
const lastSaved = ref(null)
const saveError = ref(null)
const draftRestored = ref(false)
let debounceTimeout = null
let draftTimeout = null
let retryTimeout = null
let retryAttempt = 0
let savingPromise = null
let saveAgain = false

watch(saveStatus, (value) => {
  if (isOwnSession.value) session.saveState = value
})

function writeDraft(content) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ content, at: Date.now() }))
  } catch { /* armazenamento cheio ou modo privado: segue só com o servidor */ }
}
function readDraft() {
  try {
    const value = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
    return value && typeof value.content === 'string' ? value : null
  } catch {
    return null
  }
}
function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY) } catch { /* nada a limpar */ }
}

function clearRetry() {
  clearTimeout(retryTimeout)
  retryTimeout = null
}

function scheduleRetry() {
  clearRetry()
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return // volta no evento "online"
  retryTimeout = setTimeout(() => { autoSave() }, nextRetryDelay(retryAttempt))
  retryAttempt++
}

async function autoSave(contentOverride) {
  if (isViewMode.value || !canEditRecord.value || loadError.value || isLoadingData.value) return
  if (savingPromise) {
    saveAgain = true
    return savingPromise
  }
  const content = contentOverride ?? editor.value?.getHTML()
  if (content == null) return
  if (recordsStore.currentRecord && recordsStore.currentRecord.content === content) {
    saveStatus.value = 'saved'
    saveError.value = null
    clearDraft()
    return
  }

  clearRetry()
  saveStatus.value = 'saving'
  savingPromise = (async () => {
    const recordId = recordsStore.currentRecord?._id
    const recordData = { patientId, appointmentId, content }
    const result = recordId
      ? await recordsStore.updateRecord(recordId, recordData)
      : await recordsStore.createRecord(recordData)

    if (result.success) {
      retryAttempt = 0
      saveError.value = null
      saveStatus.value = 'saved'
      lastSaved.value = new Date()
      if (editor.value?.getHTML() === content) clearDraft()
      return
    }
    const info = describeRecordSaveError(result.cause, { at: timeFmt(new Date()) })
    saveError.value = info
    saveStatus.value = info.state
    if (info.retryable) scheduleRetry()
  })()

  try {
    await savingPromise
  } finally {
    savingPromise = null
    if (saveAgain && !isUnmounted) {
      saveAgain = false
      await autoSave()
    }
  }
}

function retrySaveNow() {
  retryAttempt = 0
  clearRetry()
  autoSave()
}

const hasUnsavedChanges = computed(() => ['saving', 'error', 'offline'].includes(saveStatus.value))

function handleOnline() {
  if (saveStatus.value === 'offline' || saveStatus.value === 'error') retrySaveNow()
}
function handleOffline() {
  if (saveStatus.value === 'saving' || debounceTimeout) {
    saveStatus.value = 'offline'
    saveError.value = describeRecordSaveError(null)
  }
}
function handleBeforeUnload(event) {
  if (!hasUnsavedChanges.value) return
  event.preventDefault()
  event.returnValue = ''
}

// --- Refinar com IA: a Lia só melhora a escrita; a pessoa decide se aceita ---
const liaStore = useLiaStore()
const refineLoading = ref(false)
const refineAccepting = ref(false)
const refinement = ref(null)
const editorHasText = computed(() => (editor.value?.getText().trim().length || 0) >= 15)
const canRefine = computed(() => Boolean(editor.value) && !isViewMode.value && canEditRecord.value && !isLoadingData.value && !loadError.value && editorHasText.value && !refinement.value)

async function refineWithLia() {
  if (!canRefine.value || refineLoading.value) return
  refineLoading.value = true
  editor.value.setEditable(false)
  try {
    // A Lia lê o texto salvo no servidor: salva o que está na tela antes de pedir.
    clearTimeout(debounceTimeout)
    await autoSave()
    const recordId = recordsStore.currentRecord?._id
    if (saveStatus.value === 'error' || !recordId) {
      toast.error('Não foi possível salvar o prontuário antes de refinar. Confira sua conexão e tente de novo.')
      return
    }
    const result = await recordsStore.refineRecord(recordId)
    if (isUnmounted) return
    if (!result.success) {
      toast.error(result.error)
    } else if (!result.data.changed) {
      toast.info(result.data.message)
    } else {
      refinement.value = { recordId, ...result.data }
    }
  } finally {
    refineLoading.value = false
    if (!isViewMode.value && canEditRecord.value && !isUnmounted) editor.value?.setEditable(true)
  }
}

async function acceptRefinement() {
  if (!refinement.value || refineAccepting.value) return
  refineAccepting.value = true
  try {
    const result = await recordsStore.acceptRefinement(refinement.value.recordId, refinement.value.refinementId)
    if (isUnmounted) return
    if (!result.success) {
      toast.error(result.error)
      refinement.value = null
      return
    }
    // Troca o texto sem disparar o salvamento automático: o servidor já gravou.
    isLoadingData.value = true
    editor.value.commands.setContent(result.data.content)
    isLoadingData.value = false
    saveStatus.value = 'saved'
    lastSaved.value = new Date()
    refinement.value = null
    toast.success('Melhoria aplicada. A versão anterior ficou guardada no histórico do prontuário.')
  } finally {
    refineAccepting.value = false
  }
}

function rejectRefinement() {
  if (!refinement.value || refineAccepting.value) return
  void recordsStore.rejectRefinement(refinement.value.recordId, refinement.value.refinementId)
  refinement.value = null
}

const editor = useEditor({
  content: '',
  extensions: [StarterKit, Underline, BubbleMenuExtension],
  editorProps: { attributes: { class: 'prose focus:outline-none max-w-none', 'aria-label': 'Anotações do atendimento' } },
  onUpdate({ editor: instance }) {
    if (isViewMode.value || !canEditRecord.value || isLoadingData.value || loadError.value) return
    if (saveStatus.value !== 'offline') saveStatus.value = 'saving'
    clearTimeout(draftTimeout)
    draftTimeout = setTimeout(() => writeDraft(instance.getHTML()), 300)
    clearTimeout(debounceTimeout)
    debounceTimeout = setTimeout(() => {
      debounceTimeout = null
      autoSave()
    }, 1500)
  },
})

const saveBanner = computed(() => {
  if (!saveError.value || saveStatus.value === 'saved' || saveStatus.value === 'saving') return null
  return {
    tone: saveStatus.value === 'offline' ? 'warning' : 'error',
    icon: saveStatus.value === 'offline' ? WifiOff : AlertCircle,
    title: saveError.value.title,
    message: saveError.value.message,
    action: saveStatus.value === 'offline' ? null : 'Tentar salvar agora',
  }
})

// ---------- Carregamento ----------
async function loadAttendance() {
  isLoadingData.value = true
  loadError.value = null
  draftRestored.value = false
  recordsStore.currentRecord = null
  try {
    const { data } = await getAttendance(appointmentId)
    if (isUnmounted) return
    if (String(data.patient?._id) !== String(patientId)) {
      throw Object.assign(new Error('patient mismatch'), { code: 'ATTENDANCE_PATIENT_MISMATCH' })
    }
    patient.value = data.patient
    patientsStore.selectedPatient = data.patient
    appointment.value = data.appointment
    summary.value = data.summary || null
    recordsStore.currentRecord = data.record
    anamnesisStore.patientAnamneses = data.anamneses
    proceduresStore.procedures = data.procedures

    isViewMode.value = appointment.value.status === 'Realizado'

    // Marca como iniciado pela rota auditada; a API grava startedAt na primeira vez.
    if (!isViewMode.value && appointment.value.status !== 'Iniciado') {
      // Marcado para outro dia: só inicia se a pessoa confirmar.
      if (!(await early.confirmEarly({ ...appointment.value, patient: data.patient }))) {
        if (!isUnmounted) { session.close(); router.replace('/atendimentos') }
        return
      }
      if (isUnmounted) return
      const { data: updated } = await updateAppointment(appointmentId, { status: 'Iniciado' })
      if (isUnmounted) return
      appointment.value = { ...appointment.value, status: 'Iniciado', startedAt: updated?.startedAt || appointment.value.startedAt }
      appointmentsStore.updateLocalStatus(appointmentId, 'Iniciado')
    }

    editor.value.setEditable(!isViewMode.value && canEditRecord.value)
    const serverContent = currentRecord.value?.content || ''
    editor.value.commands.setContent(serverContent, false)
    if (currentRecord.value) {
      saveStatus.value = 'saved'
      lastSaved.value = new Date(currentRecord.value.updatedAt)
    } else {
      saveStatus.value = 'idle'
    }

    // Rascunho local mais novo que o servidor (queda de conexão, aba fechada).
    const draft = readDraft()
    const serverAt = currentRecord.value?.updatedAt ? new Date(currentRecord.value.updatedAt).getTime() : 0
    if (draft && !isViewMode.value && draft.content !== serverContent && draft.at > serverAt) {
      editor.value.commands.setContent(draft.content, false)
      draftRestored.value = true
    } else if (draft) {
      clearDraft()
    }

    if (isOwnSession.value) {
      session.summary = {
        patientName: patient.value.name || '',
        subtitle: [appointment.value.isReturn ? 'Retorno' : appointment.value.type, scheduledLabel.value].filter(Boolean).join(' · '),
        scheduledMinutes: scheduledMinutes.value,
      }
      if (isViewMode.value) session.stopTicker()
      else session.setTiming(appointment.value.startedAt)
    }
  } catch (error) {
    loadError.value = describeAttendanceLoadError(error)
  } finally {
    isLoadingData.value = false
  }
  if (draftRestored.value) autoSave()
}

onMounted(() => {
  loadAttendance()
  window.addEventListener('resize', handleViewportChange)
  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
  window.addEventListener('beforeunload', handleBeforeUnload)
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', handleViewportChange)
    window.visualViewport.addEventListener('scroll', handleViewportChange)
  }
  handleViewportChange()
})

onBeforeUnmount(() => {
  // Troca de atendimento ou saída: envia o que ainda não foi salvo (o rascunho local cobre falhas).
  if (!isViewMode.value && !loadError.value && editor.value && (debounceTimeout || hasUnsavedChanges.value)) {
    const content = editor.value.getHTML()
    writeDraft(content)
    clearTimeout(debounceTimeout)
    debounceTimeout = null
    autoSave(content)
  }
  isUnmounted = true
  clearTimeout(draftTimeout)
  clearRetry()
  editor.value?.destroy()
  window.removeEventListener('resize', handleViewportChange)
  window.removeEventListener('online', handleOnline)
  window.removeEventListener('offline', handleOffline)
  window.removeEventListener('beforeunload', handleBeforeUnload)
  if (window.visualViewport) {
    window.visualViewport.removeEventListener('resize', handleViewportChange)
    window.visualViewport.removeEventListener('scroll', handleViewportChange)
  }
})

// ---------- Modelos do prontuário ----------
const recordModels = ref([
  { label: 'Anamnese Geral', value: 'anamnese-geral' },
  { label: 'Retorno', value: 'retorno' },
  { label: 'Avaliação Inicial', value: 'avaliacao-inicial' },
])

function loadModel(modelValue) {
  let content = ''
  if (modelValue === 'anamnese-geral') {
    content = `
      <h2>Queixa Principal:</h2><p>...</p>
      <h2>Histórico da Doença Atual (HDA):</h2><p>...</p>
      <h2>Histórico Médico Pregresso (HMP):</h2><p>...</p>
      <h2>Exame Físico:</h2><p>...</p>
      <h2>Condutas/Plano Terapêutico:</h2><p>...</p>
    `
  } else if (modelValue === 'retorno') {
    content = `
      <h2>Evolução:</h2><p>...</p>
      <h2>Novas Queixas:</h2><p>...</p>
      <h2>Ajustes no Plano:</h2><p>...</p>
    `
  } else if (modelValue === 'avaliacao-inicial') {
    content = `
      <h2>Dados da Avaliação Inicial:</h2><p></p>
      <h2>Primeiras Impressões:</h2><p></p>
      <h2>Plano de Ação Inicial:</h2><p></p>
    `
  }
  editor.value.commands.setContent(content)
  saveStatus.value = 'saving'
  writeDraft(content)
  clearTimeout(debounceTimeout)
  debounceTimeout = setTimeout(() => {
    debounceTimeout = null
    autoSave()
  }, 500)
}

const focusEditor = () => {
  if (editor.value && !editor.value.isFocused) editor.value.commands.focus()
}

// ---------- Finalizar, minimizar, sair ----------
async function saveAndFinish() {
  if (!appointment.value) return
  isFinishing.value = true
  try {
    clearTimeout(debounceTimeout)
    debounceTimeout = null
    await autoSave()
  } finally {
    isFinishing.value = false
  }
  if (saveStatus.value === 'error' || saveStatus.value === 'offline') {
    // O aviso no topo já explica o motivo; leva o médico até o prontuário.
    activeTab.value = 'record'
    return
  }
  checkoutError.value = ''
  // O combinado no orçamento aparece no recebimento. Se a busca falhar, o checkout abre sem a sugestão.
  if (can('orcamentos.view') && can('financeiro.valores')) await budgetsStore.fetchBudgetsByPatient(patientId)
  showCheckoutModal.value = true
}

function minimizeAttendance() {
  isSessionSheetOpen.value = false
  isSidebarOpen.value = false
  session.minimize()
  router.push(session.returnRoute || '/atendimentos')
}

async function leaveAttendance() {
  if (debounceTimeout) {
    clearTimeout(debounceTimeout)
    debounceTimeout = null
    await autoSave()
  }
  if (hasUnsavedChanges.value && !window.confirm('As últimas alterações do prontuário ainda não foram salvas no servidor. Elas continuam guardadas neste navegador e serão enviadas quando você abrir o atendimento de novo. Sair mesmo assim?')) {
    return
  }
  session.close()
  router.push('/atendimentos')
}

function openReturnAppointmentModal(returnInDays = 0) {
  showCheckoutModal.value = false
  returnAppointmentInitialData.value = {
    patient: patient.value?._id ? patient.value : patientId,
    doctor: appointment.value?.doctor?._id || appointment.value?.doctor || null,
    notes: '',
    _mode: 'reschedule',
    ...(returnInDays > 0 ? { date: returnDate(returnInDays) } : {}),
  }
  showReturnAppointmentModal.value = true
}

function closeReturnAppointmentModal() {
  showReturnAppointmentModal.value = false
  returnAppointmentInitialData.value = null
}

async function handleCheckoutConfirm(checkoutData, { returnInDays = 0 } = {}) {
  isProcessingCheckout.value = true
  checkoutError.value = ''
  try {
    const result = await patientsStore.checkout(checkoutData)
    if (result.success) {
      toast.success('Atendimento finalizado com sucesso!')
      if (returnInDays > 0) await saveRecommendedReturn(returnInDays)
      showCheckoutModal.value = false
      clearDraft()
      session.close()
      router.push('/atendimentos')
    } else {
      checkoutError.value = describeCheckoutError(result.cause || { response: { status: 400, data: { message: result.error } } })
    }
  } catch (error) {
    checkoutError.value = describeCheckoutError(error)
  } finally {
    isProcessingCheckout.value = false
  }
}

// O atendimento já foi finalizado: se só isto falhar, avisa e não refaz o checkout.
async function saveRecommendedReturn(returnInDays) {
  const { success, error } = await appointmentsStore.updateAppointment(appointmentId, { returnInDays }, { setLoading: false, refetch: false })
  if (!success) toast.error(`O atendimento foi finalizado, mas o retorno recomendado não foi salvo. ${apiMessage(error, 'Agende o retorno pelo calendário.')}`)
}

async function reopenAppointment() {
  if (!confirm('Deseja reabrir este atendimento? Isso permitirá alterá-lo novamente.')) return
  try {
    isLoadingData.value = true
    const result = await appointmentsStore.updateAppointmentStatus(appointmentId, 'Iniciado')
    if (!result.success) {
      toast.error(apiMessage(result.error, 'Não foi possível reabrir o atendimento. Tente novamente.'))
      return
    }
    toast.success('Atendimento reaberto!')
    const [appointmentResult] = await Promise.all([
      appointmentsStore.fetchAppointmentById(appointmentId),
      recordsStore.fetchRecordByAppointmentId(appointmentId),
    ])
    if (appointmentResult.success) {
      appointment.value = appointmentResult.data
      isViewMode.value = false
      editor.value.setEditable(true)
      if (isOwnSession.value) session.setTiming(appointment.value.startedAt)
    }
  } catch {
    toast.error('Não foi possível reabrir o atendimento. Confira a internet e tente novamente.')
  } finally {
    isLoadingData.value = false
  }
}

function openPatientProfile() {
  const routeData = router.resolve({ name: 'detalhes-paciente', params: { id: patientId } })
  window.open(routeData.href, '_blank', 'noopener')
}
</script>

<template>
  <div class="att-shell" :class="{ 'is-collapsed': isCollapsed }" :aria-busy="isLoadingData">
    <RecordRefinementReview
      v-if="refinement"
      :original-content="refinement.originalContent"
      :refined-content="refinement.refinedContent"
      :accepting="refineAccepting"
      @accept="acceptRefinement"
      @reject="rejectRefinement"
    />
    <EarlyStartDialog :early="early" />
    <CheckoutModal
      v-if="showCheckoutModal"
      :procedures="currentRecord?.procedures || []"
      :patient-id="patientId"
      :appointment-id="appointmentId"
      :patient-name="patient?.name || 'Paciente'"
      :appointment-date="appointment ? new Date(appointment.startTime).toLocaleDateString('pt-BR') : ''"
      :appointment-time="appointment ? timeFmt(appointment.startTime) : ''"
      :is-loading="isProcessingCheckout"
      :submit-error="checkoutError"
      :agreed-payments="agreedPayments(budgetsStore.budgets, appointmentId)"
      @close="showCheckoutModal = false"
      @schedule-return="openReturnAppointmentModal"
      @confirm="handleCheckoutConfirm"
      @dismiss-error="checkoutError = ''"
    />

    <CreateAppointmentModal
      v-if="showReturnAppointmentModal"
      :initial-data="returnAppointmentInitialData"
      @close="closeReturnAppointmentModal"
      @saved="closeReturnAppointmentModal"
    />

    <Transition name="att-fade">
      <div v-if="isSidebarOpen" class="att-overlay" @click="isSidebarOpen = false"></div>
    </Transition>

    <!-- Sidebar no mesmo estilo da sidebar padrão da plataforma -->
    <nav class="att-sidebar" :class="{ 'is-mobile-open': isSidebarOpen }" aria-label="Seções do atendimento">
      <!-- Paciente e agendamento no lugar do nome da clínica -->
      <div class="att-patient-card" :class="{ 'is-collapsed': isCollapsed }">
        <button type="button" class="att-icon-btn att-mobile-close" aria-label="Fechar menu do atendimento" @click="isSidebarOpen = false">
          <X :size="18" />
        </button>
        <template v-if="isLoadingData">
          <div class="att-pc-row" aria-hidden="true">
            <AppSkeleton width="40px" height="40px" />
            <div v-if="!isCollapsed" class="att-topbar-skeleton"><AppSkeleton width="120px" height="14px" /><AppSkeleton width="80px" height="12px" /></div>
          </div>
        </template>
        <template v-else-if="patient">
          <component
            :is="can('pacientes.view') ? 'button' : 'div'"
            :type="can('pacientes.view') ? 'button' : undefined"
            class="att-pc-row att-pc-patient"
            :class="{ 'is-static': !can('pacientes.view') }"
            :title="can('pacientes.view') ? (isCollapsed ? `${patient.name} · abrir perfil` : 'Abrir perfil em nova aba') : patient.name"
            @click="can('pacientes.view') && openPatientProfile()"
          >
            <span class="att-pc-avatar" aria-hidden="true">{{ patient.name?.charAt(0) }}</span>
            <span v-if="!isCollapsed" class="att-pc-names">
              <strong>{{ patient.name }}</strong>
              <span>{{ patientLine }}</span>
            </span>
          </component>
          <template v-if="!isCollapsed && appointment">
            <div class="att-pc-divider" aria-hidden="true"></div>
            <dl class="att-pc-appt">
              <div><dt><CalendarDays :size="14" aria-hidden="true" />{{ appointmentDayLabel }}</dt><dd>{{ scheduledLabel }}</dd></div>
              <div v-if="appointmentTypeLabel"><dt><Stethoscope :size="14" aria-hidden="true" />Tipo</dt><dd :title="appointmentTypeLabel">{{ appointmentTypeLabel }}</dd></div>
              <div><dt><Clock :size="14" aria-hidden="true" />Início</dt><dd>{{ startedLabel }}</dd></div>
            </dl>
          </template>
        </template>
        <div v-else class="att-pc-row">
          <span class="att-pc-avatar" aria-hidden="true">{{ clinicName.charAt(0) }}</span>
          <span v-if="!isCollapsed" class="att-pc-names"><strong>Atendimento</strong></span>
        </div>
      </div>

      <div class="att-nav-group">
        <button
          v-for="item in menuItems"
          :key="item.id"
          type="button"
          class="att-nav-link"
          :class="{ 'is-active': activeTab === item.id }"
          :aria-current="activeTab === item.id ? 'page' : undefined"
          :title="isCollapsed ? item.label : undefined"
          :disabled="isLoadingData || !!loadError"
          @click="selectTab(item.id)"
        >
          <component :is="item.icon" :size="20" stroke-width="2" aria-hidden="true" />
          <span v-if="!isCollapsed">{{ item.label }}</span>
        </button>
      </div>

      <div class="att-nav-footer">
        <AppButton
          v-if="!loadError && !isViewMode"
          variant="outline"
          class="att-nav-action"
          :title="isCollapsed ? 'Minimizar atendimento' : undefined"
          aria-label="Minimizar atendimento e navegar pela plataforma"
          @click="minimizeAttendance"
        >
          <Minimize2 :size="16" aria-hidden="true" />
          <span v-if="!isCollapsed">Minimizar atendimento</span>
        </AppButton>
        <AppButton
          variant="default"
          class="att-nav-action"
          :title="isCollapsed ? 'Sair do atendimento' : undefined"
          aria-label="Sair do atendimento e voltar à lista de atendimentos"
          @click="leaveAttendance"
        >
          <LogOut :size="16" aria-hidden="true" />
          <span v-if="!isCollapsed">Sair do atendimento</span>
        </AppButton>
      </div>
    </nav>

    <div class="att-main">
      <header class="att-topbar" :class="{ 'is-sheet-open': isTopbarDimmed }">
        <button type="button" class="att-icon-btn att-menu-btn" aria-label="Abrir menu do atendimento" @click="isSidebarOpen = true">
          <Menu :size="20" />
        </button>
        <button
          type="button"
          class="att-icon-btn att-collapse-btn"
          :aria-label="isCollapsed ? 'Expandir menu' : 'Recolher menu'"
          :title="isCollapsed ? 'Expandir menu' : 'Recolher menu'"
          @click="layoutStore.toggleSidebar()"
        >
          <PanelLeftOpen v-if="isCollapsed" :size="18" />
          <PanelLeftClose v-else :size="18" />
        </button>
        <div class="att-topbar-divider att-collapse-btn" aria-hidden="true"></div>

        <div v-if="isLoadingData" class="att-topbar-patient" aria-hidden="true">
          <AppSkeleton width="150px" height="44px" />
        </div>
        <span v-else-if="loadError" class="att-topbar-title">Atendimento</span>

        <template v-if="!isLoadingData && !loadError && appointment">
          <div class="att-times">
            <div v-if="isViewMode" class="att-time-col">
              <span>Finalizado</span>
              <strong>{{ appointment.finishedAt ? timeFmt(appointment.finishedAt) : 'Realizado' }}{{ finishedDuration ? ` · ${finishedDuration}` : '' }}</strong>
            </div>
            <div v-else class="att-timer-wrap">
            <button
              type="button"
              class="att-timer"
              :class="{ 'is-overtime': isOvertime, 'is-near-end': isNearEnd, 'is-open': isSessionSheetOpen }"
              :aria-expanded="isSessionSheetOpen ? 'true' : 'false'"
              aria-controls="att-session-sheet"
              :aria-label="`Tempo de atendimento ${elapsedLabel}, ${remainingShort}. Abrir detalhes do atendimento`"
              @click="toggleSessionSheet"
            >
              <svg width="28" height="28" viewBox="0 0 36 36" aria-hidden="true" class="att-ring">
                <circle cx="18" cy="18" r="15" fill="none" stroke="#e6eaf0" stroke-width="3" />
                <circle class="att-ring-value" cx="18" cy="18" r="15" fill="none" stroke-width="3" stroke-linecap="round" :stroke-dasharray="RING" :stroke-dashoffset="ringOffset" />
              </svg>
              <div class="att-timer-text">
                <strong role="timer" aria-live="off">{{ elapsedLabel }}</strong>
                <span>{{ remainingShort }}</span>
              </div>
              <ChevronDown :size="16" class="att-timer-chevron" aria-hidden="true" />
            </button>
            <Transition name="att-sheet">
              <section
                v-if="isSessionSheetOpen && !isViewMode && patient && appointment"
                id="att-session-sheet"
                class="att-sheet"
                :class="{ 'is-overtime': isOvertime, 'is-near-end': isNearEnd }"
                aria-label="Detalhes do atendimento"
              >
                <div class="att-sheet-head att-sheet-item">
                  <div class="att-avatar" aria-hidden="true">{{ patient.name?.charAt(0) }}</div>
                  <div class="att-sheet-names">
                    <strong>{{ patient.name }}</strong>
                    <span>{{ topbarSubtitle }}</span>
                  </div>
                </div>
                <div class="att-sheet-clock att-sheet-item">
                  <strong>{{ elapsedLabel }}</strong>
                  <span>{{ remainingLong }}</span>
                  <div class="att-sheet-bar" aria-hidden="true"><div :style="{ transform: `scaleX(${timerProgress})` }"></div></div>
                </div>
                <dl class="att-sheet-grid att-sheet-item">
                  <div><dt>Agendado</dt><dd>{{ scheduledLabel }}</dd></div>
                  <div><dt>Início</dt><dd>{{ startedLabel }}</dd></div>
                  <div><dt>Prontuário</dt><dd :class="`is-${sheetSaveLabel.tone}`">{{ sheetSaveLabel.text }}</dd></div>
                </dl>
                <button v-if="saveStatus === 'error'" type="button" class="att-sheet-retry att-sheet-item" @click="retrySaveNow">
                  <RotateCcw :size="15" aria-hidden="true" />Tentar salvar de novo
                </button>
                <div class="att-sheet-actions att-sheet-item">
                  <button type="button" class="att-sheet-btn is-primary" @click="minimizeAttendance">
                    <Minimize2 :size="16" aria-hidden="true" />Minimizar atendimento
                  </button>
                  <button v-if="can('pacientes.view')" type="button" class="att-sheet-btn" @click="closeSessionSheet(); openPatientProfile()">
                    <ExternalLink :size="16" aria-hidden="true" />Ver perfil
                  </button>
                </div>
              </section>
            </Transition>
            </div>
          </div>

          <div class="att-topbar-spacer" aria-hidden="true"></div>

          <div class="att-actions">
            <template v-if="!isViewMode">
              <span v-if="saveStatus === 'saved' && lastSaved" class="att-save is-ok att-hide-sm"><Check :size="14" stroke-width="2.5" />Salvo às {{ timeFmt(lastSaved) }}</span>
              <span v-else-if="saveStatus === 'saving'" class="att-save att-hide-sm"><LoaderCircle :size="14" class="att-spin" />Salvando…</span>
              <span v-else-if="saveStatus === 'offline'" class="att-save is-offline"><Clock :size="14" /><span class="att-hide-sm">Salvo neste aparelho</span></span>
              <button v-else-if="saveStatus === 'error'" type="button" class="att-save-retry" @click="retrySaveNow">
                <RotateCcw :size="14" /><span class="att-hide-sm">Não salvo · tentar de novo</span>
              </button>
              <AppButton v-if="can('atendimentos.finalizar')" variant="secondary" :loading="isFinishing" :disabled="isFinishing" @click="saveAndFinish">
                <span>Finalizar</span>
                <ChevronRight :size="16" />
              </AppButton>
            </template>
            <AppButton v-else-if="can('atendimentos.edit')" variant="default" size="sm" @click="reopenAppointment">
              <RotateCcw :size="16" />
              <span>Reabrir</span>
            </AppButton>
          </div>
        </template>
      </header>
      <Transition name="att-fade">
        <div v-if="isSessionSheetOpen" class="att-sheet-scrim" @click="closeSessionSheet"></div>
      </Transition>

      <main
        class="att-content"
        :class="{
          'is-flush': activeTab === 'record' && !loadError && !isLoadingData,
          'is-plain': activeTab === 'facial-planning',
          'keyboard-open-padding': isMobile && isKeyboardOpen,
        }"
      >
        <div v-if="saveBanner" class="att-banner" :class="`is-${saveBanner.tone}`" role="alert">
          <component :is="saveBanner.icon" :size="18" class="att-banner-icon" aria-hidden="true" />
          <div class="att-banner-text"><strong>{{ saveBanner.title }}</strong><span>{{ saveBanner.message }}</span></div>
          <button v-if="saveBanner.action" type="button" class="att-banner-btn" @click="retrySaveNow">{{ saveBanner.action }}</button>
        </div>
        <div v-else-if="draftRestored" class="att-banner is-info" role="status">
          <Info :size="18" class="att-banner-icon" aria-hidden="true" />
          <div class="att-banner-text"><strong>Recuperamos o texto que não tinha sido salvo</strong><span>O prontuário tinha alterações guardadas só neste navegador. Elas já foram colocadas no editor e estão sendo enviadas.</span></div>
          <button type="button" class="att-banner-btn" @click="draftRestored = false">Entendi</button>
        </div>

        <div v-if="isLoadingData" class="att-skeleton" role="status" aria-label="Carregando atendimento">
          <AppSkeleton height="84px" />
          <div class="att-skeleton-grid" aria-hidden="true">
            <div v-for="column in 3" :key="column" class="att-skeleton-col">
              <AppSkeleton height="120px" />
              <AppSkeleton height="220px" />
            </div>
          </div>
        </div>

        <div v-else-if="loadError" class="att-load-error" role="alert">
          <div class="att-load-error-icon"><AlertCircle :size="26" /></div>
          <div class="att-load-error-text">
            <h1>{{ loadError.title }}</h1>
            <p>{{ loadError.message }}</p>
          </div>
          <div class="att-load-error-actions">
            <AppButton v-if="loadError.actions.includes('back')" variant="outline" @click="leaveAttendance">Voltar aos atendimentos</AppButton>
            <AppButton v-if="loadError.actions.includes('retry')" variant="primary" @click="loadAttendance"><RotateCcw :size="16" />Tentar novamente</AppButton>
          </div>
        </div>

        <AttendanceOverview
          v-else-if="activeTab === 'overview' && patient && appointment"
          :patient="patient"
          :appointment="appointment"
          :summary="summary"
          :record="currentRecord"
          :pending-anamneses="anamnesisStore.pendingAnamneses"
          :answered-anamneses="anamnesisStore.answeredAnamneses"
          :disabled="isViewMode"
          @navigate="selectTab"
          @open-profile="openPatientProfile"
          @apply-anamnesis="showAssignAnamnesisModal = true"
          @open-anamnesis="openAnamnesisModal"
          @open-notes="showNotesDrawer = true"
        />

        <div v-if="can('prontuarios.view')" v-show="activeTab === 'record' && !isLoadingData && !loadError" class="tab-content">
          <div class="editor-wrapper">
            <div v-if="editor && !isViewMode && canEditRecord" class="editor-top-bar">
              <div class="modelos-dropdown">
                <StyledSelect :options="recordModels" v-model="selectedModel" @update:modelValue="loadModel" placeholder="Usar modelo" />
              </div>
            </div>
            <EditorToolbar v-if="!isViewMode && canEditRecord" :editor="editor">
              <template v-if="liaStore.isAvailable && can('prontuarios.refinar_ia')" #actions>
                <RecordRefineButton :loading="refineLoading" :disabled="!canRefine" @click="refineWithLia" />
              </template>
            </EditorToolbar>
            <div v-if="isViewMode || !canEditRecord" class="view-mode-header">
              <FileText :size="22" stroke-width="2.5" />
              <h3>Anotações do Atendimento</h3>
            </div>
            <EditorContent v-if="editor" :editor="editor" class="editor-content" @click="focusEditor" />
            <div v-if="editor && isMobile && !isViewMode && canEditRecord" class="mobile-editor-toolbar" :style="mobileToolbarStyle">
              <EditorToolbar :editor="editor" />
            </div>
          </div>
        </div>

        <template v-if="!isLoadingData && !loadError">
          <div v-if="activeTab === 'facial-planning' && can('planejamento_facial.view')" class="tab-content tab-content-padded">
            <FacialPlanningHofTab :patient-id="patientId" :patient-gender="patient?.gender" :appointment-id="appointmentId" :record-id="currentRecord?._id" :disabled="isViewMode" />
          </div>
          <div v-else-if="activeTab === 'procedures' && can('atendimentos.finalizar')" class="tab-content">
            <AttendanceProceduresTab :patient-id="patientId" :appointment-id="appointmentId" :record="currentRecord" :disabled="isViewMode" :subtitle="procedureDrawerSubtitle" />
          </div>
          <div v-else-if="activeTab === 'consent-terms' && can('termos.view')" class="tab-content">
            <AttendanceConsentTermsTab :patient-id="patientId" :appointment-id="appointmentId" :disabled="isViewMode" />
          </div>
          <div v-else-if="activeTab === 'images' && can('prontuarios.anexos')" class="tab-content att-photos">
            <RecordAttachments :record="currentRecord" :patient-id="patientId" :appointment-id="appointmentId" :disabled="isViewMode" />
          </div>
        </template>
      </main>
    </div>

    <AnamnesisAnswersModal
      v-if="selectedAnamnesis"
      :anamnesis="selectedAnamnesis"
      :is-open="showAnamnesisModal"
      :is-editing="isEditingAnamnesis"
      @close="showAnamnesisModal = false"
      @saved="handleAnamnesisSaved"
    />

    <AssignAnamnesisModal
      v-if="showAssignAnamnesisModal"
      :patient-id="patientId"
      @close="showAssignAnamnesisModal = false"
      @saved="handleAnamnesisAssigned"
    />

    <StepDrawer
      v-if="showNotesDrawer && can('pacientes.view')"
      size="md"
      title="Notas do paciente"
      subtitle="Lembretes que valem para todas as consultas. Fixe as importantes para aparecerem em destaque na visão geral."
      cancel-label="Fechar"
      hide-finish
      @close="closeNotesDrawer"
    >
      <PatientNotesTab :patient-id="patientId" :compact-mode="true" />
    </StepDrawer>
  </div>
</template>

<style scoped>
/* ===== Casca do atendimento: sidebar + topbar brancas, conteúdo com borda e
   raio no container (mesma continuidade do DefaultLayout). ===== */
.att-shell {
  --att-sidebar-w: 240px;
  /* AttendanceHost é fixo na viewport e não herda o recuo do body. */
  --att-safe-top: env(safe-area-inset-top, 0px);
  --att-safe-bottom: env(safe-area-inset-bottom, 0px);
  --att-safe-left: env(safe-area-inset-left, 0px);
  --att-safe-right: env(safe-area-inset-right, 0px);
  box-sizing: border-box;
  padding: var(--att-safe-top) var(--att-safe-right) var(--att-safe-bottom) var(--att-safe-left);
  display: flex;
  height: 100dvh;
  background: var(--branco);
  color: var(--ds-slate-900);
  overflow: hidden;
}
.att-shell.is-collapsed { --att-sidebar-w: 72px; }

.att-sidebar {
  width: var(--att-sidebar-w);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 12px;
  background: var(--branco);
  box-sizing: border-box;
  overflow-y: auto;
  transition: width 250ms cubic-bezier(0.4, 0, 0.2, 1);
}
.att-topbar-spacer { flex: 1; min-width: 0; }
.att-patient-card {
  position: relative; margin-bottom: 12px; padding: 12px; border: 1px solid var(--ds-border); border-radius: 14px; background: var(--ds-surface-subtle);
  display: flex; flex-direction: column; gap: 10px;
}
.att-patient-card.is-collapsed { padding: 6px; align-items: center; background: transparent; border-color: transparent; }
.att-pc-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.att-pc-patient {
  border: none; background: none; padding: 0; margin: 0; font-family: inherit; text-align: left; cursor: pointer; width: 100%;
  border-radius: 10px;
}
.att-pc-patient:hover .att-pc-names strong { color: var(--azul-principal); }
.att-pc-patient.is-static { cursor: default; }
.att-pc-patient:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 3px; }
.att-pc-avatar {
  width: 40px; height: 40px; border-radius: 999px; background: var(--ds-indigo-100); color: var(--ds-brand-700); font-weight: 700; font-size: 16px;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.att-pc-names { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.att-pc-names strong { font-size: 14px; font-weight: 600; color: var(--ds-slate-900); line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; transition: color 150ms ease; }
.att-pc-names span { font-size: 12px; color: var(--ds-slate-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.att-pc-divider { height: 1px; background: var(--ds-border); margin: 0 -12px; }
.att-pc-appt { margin: 0; display: flex; flex-direction: column; gap: 6px; }
.att-pc-appt > div { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.att-pc-appt dt { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ds-slate-500); flex-shrink: 0; }
.att-pc-appt dt svg { color: var(--ds-slate-400); }
.att-pc-appt dd { margin: 0; font-size: 13px; font-weight: 600; color: var(--ds-slate-900); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.att-patient-card .att-mobile-close { position: absolute; top: 6px; right: 6px; width: 32px; height: 32px; }
.att-nav-group { display: flex; flex-direction: column; gap: 4px; }
.att-nav-link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 40px;
  padding: 0 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--ds-slate-600);
  font-size: 14px; font-weight: 500; line-height: 1.2;
  font-family: inherit;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 250ms cubic-bezier(0.4, 0, 0.2, 1), color 200ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.is-collapsed .att-nav-link { justify-content: center; padding: 0; }
.is-collapsed .att-nav-action { padding: 0; }
.att-nav-link:hover:not(:disabled) { background: var(--ds-slate-100); color: var(--azul-principal); }
.att-nav-link:active:not(:disabled) { transform: scale(0.985); }
.att-nav-link:disabled { opacity: 0.5; cursor: not-allowed; }
.att-nav-link.is-active { background: var(--ds-indigo-50); color: var(--azul-principal); font-weight: 600; }
.att-nav-link.is-active::before {
  content: ''; position: absolute; left: 0; top: 20%; height: 60%; width: 3px; background: var(--azul-principal); border-radius: 0 2px 2px 0;
}
.att-nav-link:focus-visible, .att-icon-btn:focus-visible, .att-patient-link:focus-visible,
.att-save-retry:focus-visible, .att-banner-btn:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.att-nav-footer { margin-top: auto; padding-top: 12px; display: flex; flex-direction: column; gap: var(--ds-space-2); }
.att-nav-action { width: 100%; }

.att-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }

.att-topbar {
  position: relative;
  z-index: 30;
  height: 60px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 20px 0 12px;
  background: var(--branco);
  box-sizing: border-box;
}
.att-icon-btn {
  width: 36px; height: 36px; flex-shrink: 0; border: none; border-radius: 8px; background: transparent; color: var(--ds-slate-500);
  display: flex; align-items: center; justify-content: center; cursor: pointer; transition: background-color 150ms ease;
}
.att-icon-btn:hover { background: var(--ds-slate-100); color: var(--ds-slate-900); }
.att-menu-btn, .att-mobile-close { display: none; }
.att-topbar-divider { width: 1px; height: 28px; background: var(--ds-border); flex-shrink: 0; }
.att-topbar-title { flex: 1; font-weight: 600; }
.att-topbar-patient { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1 1 auto; }
.att-topbar-skeleton { display: flex; flex-direction: column; gap: 6px; }
.att-avatar {
  width: 36px; height: 36px; border-radius: 999px; background: var(--ds-indigo-50); color: var(--azul-principal); font-weight: 600; font-size: 15px;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}

.att-times { display: flex; align-items: center; gap: 20px; flex-shrink: 0; }
.att-time-col { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; }
.att-time-col span { font-size: 12px; color: var(--ds-slate-500); line-height: 1.3; }
.att-time-col strong { font-size: 14px; font-weight: 500; font-variant-numeric: tabular-nums; line-height: 1.3; white-space: nowrap; }
.att-timer {
  display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 10px 0 8px; border: 1px solid var(--ds-border);
  border-radius: 12px; background: var(--ds-surface-subtle); box-sizing: border-box; font-family: inherit; color: var(--ds-slate-900); text-align: left;
  cursor: pointer; transition: background-color 150ms ease, border-color 150ms ease, transform 150ms ease;
}
.att-timer:hover { background: var(--ds-slate-100); border-color: var(--ds-brand-200); }
.att-timer:active { transform: scale(0.97); }
.att-timer:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.att-timer.is-open { background: var(--ds-indigo-50); border-color: var(--ds-brand-200); }
.att-timer-chevron { color: var(--ds-slate-500); transition: transform 300ms cubic-bezier(0.16, 1, 0.3, 1); }
.att-timer.is-open .att-timer-chevron { transform: rotate(180deg); color: var(--azul-principal); }

/* Painel do relógio */
.att-timer-wrap { position: relative; }
/* Com o painel do relógio aberto, a barra do topo escurece junto com o resto da tela (a camada
   escura fica acima dela); só o relógio e o painel continuam acima da camada. */
.att-topbar.is-sheet-open { z-index: auto; }
.att-topbar.is-sheet-open .att-timer-wrap { z-index: 30; }
.att-sheet {
  position: absolute; top: calc(100% + 8px); left: 0; z-index: 31; width: 380px; box-sizing: border-box;
  background: var(--branco); border: 1px solid var(--ds-border); border-radius: 16px; padding: 16px;
  box-shadow: 0 24px 48px -12px rgb(16 24 40 / 0.22), 0 4px 8px -2px rgb(16 24 40 / 0.06);
  display: flex; flex-direction: column; gap: 14px; transform-origin: 24px 0;
}
.att-sheet-head { display: flex; align-items: center; gap: 12px; min-width: 0; }
.att-sheet-names { display: flex; flex-direction: column; min-width: 0; }
.att-sheet-names strong { font-size: 15px; font-weight: 600; color: var(--ds-slate-900); }
.att-sheet-names span { font-size: 13px; color: var(--ds-slate-500); }
.att-sheet-clock { display: flex; flex-direction: column; gap: 4px; padding: 14px; border-radius: 12px; background: var(--ds-surface-subtle); border: 1px solid var(--ds-border-subtle); }
.att-sheet-clock strong { font-size: 34px; font-weight: 600; line-height: 1.05; font-variant-numeric: tabular-nums; color: var(--ds-slate-900); letter-spacing: -0.01em; }
.att-sheet-clock span { font-size: 13px; color: var(--ds-slate-500); }
.att-sheet.is-near-end .att-sheet-clock strong, .att-sheet.is-near-end .att-sheet-clock span { color: var(--ds-amber-700); }
.att-sheet.is-overtime .att-sheet-clock strong, .att-sheet.is-overtime .att-sheet-clock span { color: var(--ds-red-700); }
.att-sheet-bar { height: 6px; border-radius: 999px; background: var(--ds-border); overflow: hidden; margin-top: 6px; }
.att-sheet-bar > div { height: 100%; width: 100%; background: var(--azul-principal); transform-origin: left center; transition: transform 1s linear; }
.att-sheet.is-near-end .att-sheet-bar > div { background: var(--ds-amber-500); }
.att-sheet.is-overtime .att-sheet-bar > div { background: var(--ds-red-500); }
.att-sheet-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 0; }
.att-sheet-grid > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.att-sheet-grid dt { font-size: 12px; color: var(--ds-slate-500); }
.att-sheet-grid dd { margin: 0; font-size: 14px; font-weight: 600; color: var(--ds-slate-900); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.att-sheet-grid dd.is-ok { color: var(--ds-emerald-700); }
.att-sheet-grid dd.is-error { color: var(--ds-red-700); }
.att-sheet-grid dd.is-offline { color: var(--ds-amber-800); }
.att-sheet-grid dd.is-muted { color: var(--ds-slate-500); font-weight: 500; }
.att-sheet-retry {
  height: 38px; border: 1px solid var(--ds-red-200); border-radius: 10px; background: var(--ds-red-50); color: var(--ds-red-700); font: 600 14px/1 inherit;
  display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer;
}
.att-sheet-actions { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
.att-sheet-btn {
  height: 42px; padding: 0 14px; border: 1px solid var(--ds-slate-200); border-radius: 10px; background: var(--branco); color: var(--ds-slate-700);
  font: 600 14px/1 inherit; display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; white-space: nowrap;
  transition: background-color 150ms ease, transform 150ms ease;
}
.att-sheet-btn:hover { background: var(--ds-slate-100); }
.att-sheet-btn:active { transform: scale(0.98); }
.att-sheet-btn.is-primary { border: none; background: linear-gradient(180deg, var(--ds-brand-400) 0%, var(--azul-principal) 100%); color: var(--branco); }
.att-sheet-btn.is-primary:hover { filter: brightness(1.05); }
.att-sheet-btn:focus-visible, .att-sheet-retry:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.att-sheet-scrim { position: fixed; inset: 0; z-index: 29; background: rgba(15, 23, 42, 0.18); }

/* Abre "saindo" do relógio: recorte de cima para baixo + leve escala; o conteúdo
   entra em cascata. Fecha mais rápido, sem cascata. */
.att-sheet-enter-active { transition: clip-path 420ms cubic-bezier(0.16, 1, 0.3, 1), transform 420ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms linear; }
.att-sheet-leave-active { transition: clip-path 200ms cubic-bezier(0.4, 0, 1, 1), transform 200ms cubic-bezier(0.4, 0, 1, 1), opacity 160ms linear; }
.att-sheet-enter-from, .att-sheet-leave-to { clip-path: inset(0 0 100% 0 round 16px); transform: scale(0.96) translate3d(0, -6px, 0); opacity: 0; }
.att-sheet-enter-to, .att-sheet-leave-from { clip-path: inset(0 0 0 0 round 16px); }
.att-sheet-enter-active .att-sheet-item { animation: att-sheet-item 360ms cubic-bezier(0.16, 1, 0.3, 1) both; }
.att-sheet-enter-active .att-sheet-item:nth-child(2) { animation-delay: 50ms; }
.att-sheet-enter-active .att-sheet-item:nth-child(3) { animation-delay: 100ms; }
.att-sheet-enter-active .att-sheet-item:nth-child(4) { animation-delay: 150ms; }
.att-sheet-enter-active .att-sheet-item:nth-child(5) { animation-delay: 190ms; }
@keyframes att-sheet-item { from { opacity: 0; transform: translate3d(0, -6px, 0); } to { opacity: 1; transform: none; } }
.att-ring { transform: rotate(-90deg); flex-shrink: 0; }
.att-ring-value { stroke: var(--azul-principal); transition: stroke-dashoffset 1s linear, stroke 300ms ease; }
.att-timer.is-near-end .att-ring-value { stroke: var(--ds-amber-500); }
.att-timer.is-overtime .att-ring-value { stroke: var(--ds-red-500); }
.att-timer-text { display: flex; flex-direction: column; }
.att-timer-text strong { font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.15; }
.att-timer-text span { font-size: 11px; color: var(--ds-slate-500); line-height: 1.2; white-space: nowrap; }
.att-timer.is-near-end strong, .att-timer.is-near-end .att-timer-text span { color: var(--ds-amber-700); }
.att-timer.is-overtime strong, .att-timer.is-overtime .att-timer-text span { color: var(--ds-red-700); }

.att-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.att-save { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ds-slate-500); margin-right: 4px; white-space: nowrap; }
.att-save.is-ok svg { color: var(--ds-emerald-700); }
.att-save.is-offline { color: var(--ds-amber-800); }
.att-save-retry {
  height: 32px; padding: 0 10px; border: 1px solid var(--ds-red-200); border-radius: 8px; background: var(--ds-red-50); color: var(--ds-red-700);
  font-size: 13px; font-weight: 600; font-family: inherit; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; margin-right: 4px; white-space: nowrap;
}
.att-spin { animation: att-spin 1s linear infinite; }
@keyframes att-spin { to { transform: rotate(360deg); } }

.att-content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: 20px 24px;
  box-sizing: border-box;
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-right: none;
  border-bottom: none;
  border-radius: 16px 0 0 0;
  display: flex;
  flex-direction: column;
}
.att-content.is-flush { padding: 0; background: var(--branco); overflow: hidden; }
.att-content.is-plain { padding: 0; background: var(--branco); }
.att-photos { flex: 1; }

.att-banner {
  display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; border-radius: 10px; margin-bottom: 16px; flex-shrink: 0;
  border: 1px solid; font-size: 14px; animation: att-banner-in 220ms cubic-bezier(0.16, 1, 0.3, 1);
}
.is-flush > .att-banner, .is-plain > .att-banner { margin: 12px 16px; }
.att-banner.is-error { background: var(--ds-red-50); border-color: var(--ds-red-200); color: var(--ds-red-900); }
.att-banner.is-warning { background: var(--ds-amber-50); border-color: var(--ds-amber-200); color: var(--ds-amber-900); }
.att-banner.is-info { background: var(--ds-indigo-50); border-color: var(--ds-brand-200); color: var(--ds-blue-900); }
.att-banner-icon { flex-shrink: 0; margin-top: 1px; }
.att-banner-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; line-height: 1.5; }
.att-banner-text strong { font-weight: 600; }
.att-banner-btn {
  flex-shrink: 0; height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid currentColor; background: var(--branco);
  color: inherit; font-size: 13px; font-weight: 600; font-family: inherit; cursor: pointer;
}
@keyframes att-banner-in { from { opacity: 0; transform: translate3d(0, -4px, 0); } to { opacity: 1; transform: none; } }

.att-skeleton { display: flex; flex-direction: column; gap: 16px; }
.att-skeleton-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.att-skeleton-col { display: flex; flex-direction: column; gap: 16px; }

.att-load-error {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 16px; padding: 24px;
}
.att-load-error-icon { width: 56px; height: 56px; border-radius: 999px; background: var(--ds-red-50); color: var(--ds-red-700); display: flex; align-items: center; justify-content: center; }
.att-load-error-text { max-width: 460px; display: flex; flex-direction: column; gap: 6px; }
.att-load-error-text h1 { margin: 0; font-size: 20px; font-weight: 600; }
.att-load-error-text p { margin: 0; color: var(--ds-slate-500); line-height: 1.55; }
.att-load-error-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }

.att-overlay {
  position: fixed; inset: 0; z-index: 40; background: rgba(15, 23, 42, 0.28);
}
.att-fade-enter-active, .att-fade-leave-active { transition: opacity 250ms cubic-bezier(0.22, 1, 0.36, 1); }
.att-fade-enter-from, .att-fade-leave-to { opacity: 0; }

/* ===== Prontuário e telas mantidas (estilos originais) ===== */
.tab-content { flex: 1 0 auto; display: flex; flex-direction: column; }
.is-flush .tab-content { flex: 1 1 auto; min-height: 0; }
.is-flush .editor-wrapper, .is-flush .editor-content { min-height: 0; }
.editor-wrapper {
  background-color: var(--branco);
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  overflow: hidden;
  position: relative;
}

.modelos-dropdown {
  width: 200px;
  flex-shrink: 0;
}

:deep(.bubble-menu .editor-toolbar) {
  background-color: var(--ds-slate-800);
  padding: 0.25rem;
  border-radius: 0.75rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
}
:deep(.bubble-menu .toolbar-group) {
  border: none;
  background-color: transparent;
}
:deep(.bubble-menu .editor-toolbar button) {
  color: var(--ds-slate-400);
}
:deep(.bubble-menu .editor-toolbar button:hover) {
  background-color: var(--ds-slate-700);
  color: white;
}
:deep(.bubble-menu .editor-toolbar button.is-active) {
  background-color: var(--azul-principal);
  color: white;
}

.view-mode-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--ds-slate-800);
  padding: 1rem 1.5rem;
  background-color: var(--ds-slate-50);
}
.view-mode-header h3 {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 0;
}

.editor-top-bar {
  display: none;
  justify-content: flex-end;
  padding: 0.5rem 0.75rem;
  flex-shrink: 0;
}

.editor-content {
  flex-grow: 1;
  padding: 1.5rem;
  outline: none;
  font-size: 1rem;
  line-height: 1.6;
  overflow-y: auto;
}
.editor-content :deep(.ProseMirror) { min-height: 100%; }
.editor-content :deep(.ProseMirror strong) { font-weight: bold; }
.editor-content :deep(.ProseMirror em) { font-style: italic; }
.editor-content :deep(.ProseMirror h1),
.editor-content :deep(.ProseMirror h2),
.editor-content :deep(.ProseMirror h3) {
  font-family: 'Poppins', sans-serif;
  margin-top: 1.5rem;
  margin-bottom: 0.75rem;
  line-height: 1.2;
}
.editor-content :deep(.ProseMirror h1) { font-size: 1.875rem; font-weight: 700; }
.editor-content :deep(.ProseMirror h2) { font-size: 1.5rem; font-weight: 600; }
.editor-content :deep(.ProseMirror h3) { font-size: 1.25rem; font-weight: 600; }
.editor-content :deep(.ProseMirror ul),
.editor-content :deep(.ProseMirror ol) {
  margin-left: 1.5rem;
  padding: 0;
}
.editor-content :deep(.ProseMirror blockquote) {
  border-left: 4px solid var(--ds-slate-300);
  padding-left: 1rem;
  margin-left: 0;
  color: var(--ds-slate-500);
}
.editor-content :deep(.ProseMirror pre) {
  background: var(--ds-slate-100);
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  overflow-x: auto;
  font-family: 'Fira Code', monospace;
  font-size: 0.875rem;
}
.editor-content :deep(.ProseMirror code) {
  background-color: var(--ds-slate-100);
  padding: 0.2em 0.4em;
  border-radius: 0.25rem;
  font-family: 'Fira Code', monospace;
  font-size: 0.875rem;
}
.editor-content :deep(.ProseMirror a) {
  color: var(--azul-principal);
  text-decoration: underline;
}

.tab-content-padded {
  padding: 1.3rem 1rem;
}

/* ✨ ESTILO ATUALIZADO ✨ */
.mobile-editor-toolbar {
  position: fixed;
  bottom: 0; /* Começa fixo na parte de baixo */
  left: 0;
  right: 0;
  width: 100%;
  background-color: var(--ds-slate-800);
  padding: 0.5rem;
  box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.2);
  z-index: 100;
  visibility: hidden; /* Começa invisível */
  transform: translateY(100%); /* Começa fora da tela */
  /* A transição agora é mais simples e suave */
  transition: transform 0.3s cubic-bezier(0.2, 0, 0, 1), visibility 0.3s;
}

.mobile-editor-toolbar :deep(.editor-toolbar) {
  background-color: transparent;
  border: none;
  padding: 0;
  justify-content: flex-start; /* centralizado, os primeiros botões ficavam fora de alcance */
}

.mobile-editor-toolbar :deep(.toolbar-group) {
  border: none;
  background-color: transparent;
}

.mobile-editor-toolbar :deep(button) {
  color: var(--ds-slate-400);
}

.mobile-editor-toolbar :deep(button:hover) {
  background-color: var(--ds-slate-700);
  color: white;
}

.mobile-editor-toolbar :deep(button.is-active) {
  background-color: var(--azul-principal);
  color: white;
}

/* ===== Responsivo ===== */
@media (max-width: 1279px) {
  .att-hide-md { display: none; }
}

@media (max-width: 1024px) {
  .att-shell { --att-sidebar-w: 280px; }
  .att-sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    padding: calc(16px + var(--att-safe-top)) 12px calc(16px + var(--att-safe-bottom)) calc(12px + var(--att-safe-left));
    z-index: 50;
    width: min(85vw, 300px);
    transform: translate3d(-104%, 0, 0);
    visibility: hidden;
    transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 420ms;
  }
  .att-sidebar.is-mobile-open {
    transform: none;
    visibility: visible;
    box-shadow: 0 28px 60px rgba(15, 23, 42, 0.2);
    transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 0s;
  }
  .att-mobile-close { display: flex; }
  .att-patient-card .att-pc-names { padding-right: 28px; }
  .att-menu-btn { display: flex; }
  .att-collapse-btn { display: none; }
  .att-content { border-radius: 0; border-left: none; }
  .att-content.is-flush { overflow: auto; }
  .is-flush .editor-content { min-height: 70vh; }
}

@media (max-width: 768px) {
  .att-topbar { gap: 10px; padding: 0 12px 0 8px; height: 56px; }
  .att-hide-sm { display: none; }
  .att-timer { height: 40px; padding: 0 8px 0 6px; gap: 6px; }
  .att-timer-text span { display: none; }
  .att-timer-chevron { width: 14px; height: 14px; }
  .att-timer-wrap { position: static; }
  .att-sheet {
    position: fixed;
    top: calc(62px + var(--att-safe-top));
    left: calc(8px + var(--att-safe-left));
    right: calc(8px + var(--att-safe-right));
    max-height: calc(100dvh - 70px - var(--att-safe-top) - var(--att-safe-bottom));
    overflow-y: auto;
    width: auto;
    transform-origin: 30% 0;
  }
  .att-sheet-clock strong { font-size: 40px; }
  .att-sheet-actions { grid-template-columns: 1fr; }
  .att-sheet-btn { height: 46px; }
  /* Barra do editor rola na horizontal; o degradê mostra que há mais botões. */
  .editor-wrapper > :deep(.editor-toolbar-shell .editor-toolbar) {
    scrollbar-width: none;
    -webkit-mask-image: linear-gradient(90deg, var(--ds-black) 85%, transparent);
    mask-image: linear-gradient(90deg, var(--ds-black) 85%, transparent);
    padding-right: 32px;
  }
  .editor-wrapper > :deep(.editor-toolbar-shell .editor-toolbar)::-webkit-scrollbar { display: none; }
  .att-content { padding: 16px 12px; }
  .att-content.is-flush, .att-content.is-plain { padding: 0; }
  .att-skeleton-grid { grid-template-columns: 1fr; }
  .att-content.keyboard-open-padding .editor-content { padding-bottom: 80px; }
  .tab-content-padded { padding: 1.5rem 1rem; }
}

@media (prefers-reduced-motion: reduce) {
  .att-sidebar, .att-nav-link, .att-ring-value, .att-fade-enter-active, .att-fade-leave-active { transition: none; }
  .att-sheet-enter-active, .att-sheet-leave-active { transition: opacity 150ms linear; }
  .att-sheet-enter-from, .att-sheet-leave-to { clip-path: none; transform: none; }
  .att-sheet-enter-active .att-sheet-item { animation: none; }
  .att-timer-chevron { transition: none; }
  .att-banner, .att-spin { animation: none; }
}

/* Orientação enquanto o prontuário está vazio (não faz parte do texto salvo). */
.editor-content :deep(.ProseMirror[contenteditable='true'] > p:only-child:has(> br:only-child))::before {
  content: 'Escreva aqui as anotações do atendimento.';
  float: left;
  height: 0;
  color: var(--ds-control-placeholder);
  pointer-events: none;
}
</style>
