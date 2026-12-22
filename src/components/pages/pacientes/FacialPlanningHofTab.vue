<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  ExternalLink,
  FileDown,
  LockKeyhole,
  LockKeyholeOpen,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import ImportFacialPlanningDrawer from '@/components/pages/appointments/ImportFacialPlanningDrawer.vue'
import FacialPlanningNameDrawer from '@/components/pages/pacientes/FacialPlanningNameDrawer.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useFacialPlanningsStore } from '@/stores/facialPlannings'
import { useClinicStore } from '@/stores/clinic'
import faceFemaleImage from '../../../../assets/imgs/facial-planning/face-female.png'
import faceMaleImage from '../../../../assets/imgs/facial-planning/face-male.png'

const props = defineProps({
  patientId: { type: String, required: true },
  patientGender: { type: String, default: '' },
  appointmentId: { type: String, default: null },
  recordId: { type: String, default: null },
  disabled: { type: Boolean, default: false },
})

const toast = useToast()
const router = useRouter()
const planningStore = useFacialPlanningsStore()
const clinicStore = useClinicStore()

const procedureTypes = [
  {
    type: 'BOTULINUM_TOXIN',
    label: 'Toxina Botulínica',
    short: 'TX',
    unit: 'UI',
    color: '#2563eb',
    defaultQuantity: 2,
  },
  {
    type: 'FILLER',
    label: 'Preenchimento',
    short: 'PR',
    unit: 'ml',
    color: '#e11d48',
    defaultQuantity: 0.1,
  },
  {
    type: 'BIOSTIMULATOR',
    label: 'Bioestimulador',
    short: 'BE',
    unit: 'ml',
    color: '#7c3aed',
    defaultQuantity: 0.5,
  },
  {
    type: 'BIOREMODELER',
    label: 'Biorremodelador',
    short: 'BR',
    unit: 'ml',
    color: '#0891b2',
    defaultQuantity: 0.2,
  },
  {
    type: 'SKINBOOSTER',
    label: 'Skinbooster',
    short: 'SB',
    unit: 'ml',
    color: '#16a34a',
    defaultQuantity: 0.1,
  },
]

const activeType = ref(procedureTypes[0].type)
const selectedPointId = ref(null)
const activePlanningId = ref(null)
const faceImageLoadFailed = ref(false)
const faceZoom = ref(100)
const facePan = ref({ x: 0, y: 0 })
const mapInteraction = ref(null)
const ignoreNextMapClick = ref(false)
const isControlPressed = ref(false)
const isFullscreen = ref(false)
const planningContainer = ref(null)
const procedureList = ref(null)
const historyList = ref(null)
const procedureHasScrollBelow = ref(false)
const historyHasScrollBelow = ref(false)
const saveFeedback = ref('idle')
const showImportPlanningDrawer = ref(false)
const showPlanningNameDrawer = ref(false)
const mobileView = ref('history')
const mobileMapOpening = ref(false)
const mobileMapClosing = ref(false)
const draft = ref(createEmptyDraft())
let saveFeedbackTimeout = null
let autosaveTimeout = null
let mobileMapAnimationTimeout = null
let mobileMapCloseTimeout = null
let skipNextAutosave = false

const selectedProcedure = computed(
  () => procedureTypes.find((item) => item.type === activeType.value) || procedureTypes[0],
)

const selectedPoint = computed(() =>
  draft.value.points.find(
    (point) => point.localId === selectedPointId.value || point._id === selectedPointId.value,
  ),
)

const selectedPointProcedure = computed(
  () =>
    procedureTypes.find((item) => item.type === selectedPoint.value?.procedureType) ||
    procedureTypes[0],
)

const isFinalized = computed(() => draft.value.status === 'FINALIZED')
const isAppointmentPlanning = computed(() => Boolean(props.appointmentId))
const activePlanningAppointmentId = computed(() => planningAppointmentId(draft.value))
const isPlanningLinkedToAppointment = computed(() => Boolean(activePlanningAppointmentId.value))
// Criar, editar, finalizar, reabrir e importar exigem planejamento_facial.edit (docs/permissoes.md).
const { can } = usePermissions()
const canEditPlanning = computed(() => can('planejamento_facial.edit'))
const canEdit = computed(() => canEditPlanning.value && !props.disabled && !isFinalized.value)
const canFinalizeManually = computed(
  () => canEdit.value && (!isPlanningLinkedToAppointment.value || isAppointmentPlanning.value),
)
const canImportPlanning = computed(() => canEditPlanning.value && isAppointmentPlanning.value && !props.disabled)
const faceImageSrc = computed(() => {
  if (faceImageLoadFailed.value) return null
  return draft.value.faceVariant === 'MALE' ? faceMaleImage : faceFemaleImage
})

const totals = computed(() => {
  return procedureTypes.map((type) => {
    const points = draft.value.points.filter((point) => point.procedureType === type.type)
    const quantity = points.reduce((sum, point) => sum + Number(point.quantity || 0), 0)
    return {
      ...type,
      points: points.length,
      quantity: Number(quantity.toFixed(3)),
    }
  })
})

const quickQuantities = computed(() => {
  return selectedPoint.value?.unit === 'UI' ? [1, 2, 2.5, 3, 5] : [0.1, 0.2, 0.3, 0.5, 1]
})

const historyItems = computed(() => planningStore.plannings || [])

function createLocalId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `point_${Date.now()}_${Math.random().toString(16).slice(2)}`
  )
}

function defaultFaceVariantFromGender() {
  const gender = String(props.patientGender || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  if (gender.startsWith('masculino') || gender === 'm' || gender === 'male') return 'MALE'
  return 'FEMALE'
}

function createEmptyDraft() {
  return {
    title: 'Planejamento Facial',
    mode: 'PLANNING',
    status: 'DRAFT',
    faceVariant: defaultFaceVariantFromGender(),
    notes: '',
    points: [],
  }
}

function normalizePlanning(planning) {
  const base = planning ? JSON.parse(JSON.stringify(planning)) : createEmptyDraft()
  return {
    ...createEmptyDraft(),
    ...base,
    faceVariant: defaultFaceVariantFromGender(),
    points: (base.points || []).map((point) => ({
      ...point,
      localId: point.localId || point._id || createLocalId(),
    })),
  }
}

function payloadFromDraft() {
  return {
    patientId: props.patientId,
    appointmentId: props.appointmentId || undefined,
    recordId: props.recordId || undefined,
    title: draft.value.title,
    mode: draft.value.mode,
    status: draft.value.status,
    faceVariant: draft.value.faceVariant,
    notes: draft.value.notes,
    points: draft.value.points.map(({ localId, _id, createdAt, updatedAt, ...point }) => point),
  }
}

async function loadPlannings() {
  const result = props.appointmentId
    ? await planningStore.fetchByAppointment(props.appointmentId)
    : await planningStore.fetchByPatient(props.patientId)
  if (!result.success) toast.error(result.error)

  const first = historyItems.value[0]
  if (first) selectPlanning(first)
  else newPlanning()
}

function planningAppointmentId(planning) {
  return planning?.appointment?._id || planning?.appointment || null
}

function openPlanningAppointment(planning) {
  const appointmentId = planningAppointmentId(planning)
  if (!appointmentId) return
  router.push(`/atendimentos/${appointmentId}/patient/${props.patientId}`)
}

function handlePlanningImported(planning) {
  showImportPlanningDrawer.value = false
  selectPlanning(planning)
}

function selectPlanning(planning) {
  skipNextAutosave = true
  activePlanningId.value = planning?._id || null
  draft.value = normalizePlanning(planning)
  selectedPointId.value = draft.value.points[0]?.localId || draft.value.points[0]?._id || null
}

function newPlanning(title = 'Planejamento Facial') {
  skipNextAutosave = true
  activePlanningId.value = null
  draft.value = createEmptyDraft()
  draft.value.title = title
  selectedPointId.value = null
}

function requestNewPlanning() {
  showPlanningNameDrawer.value = true
}

async function createNamedPlanning(title) {
  newPlanning(title)
  showPlanningNameDrawer.value = false
  const result = await saveDraft({ allowEmpty: true })
  if (result?.success && window.matchMedia?.('(max-width: 760px)').matches) {
    openMobileMap()
  }
}

function openMobileMap() {
  clearTimeout(mobileMapAnimationTimeout)
  clearTimeout(mobileMapCloseTimeout)
  mobileMapClosing.value = false
  mobileMapOpening.value = true
  mobileView.value = 'map'
  mobileMapAnimationTimeout = setTimeout(() => {
    mobileMapOpening.value = false
  }, 420)
}

function openMobilePlanning(planning) {
  selectPlanning(planning)
  openMobileMap()
}

function returnToMobileHistory() {
  if (mobileMapClosing.value) return

  closeQuickEditor()
  clearTimeout(mobileMapAnimationTimeout)
  mobileMapOpening.value = false
  mobileMapClosing.value = true
  mobileMapCloseTimeout = setTimeout(() => {
    mobileView.value = 'history'
    mobileMapClosing.value = false
  }, 340)
}

async function openPlanningFullscreen() {
  if (!planningContainer.value?.requestFullscreen) return

  try {
    await planningContainer.value.requestFullscreen()
  } catch {
    toast.error('Não foi possível abrir o planejamento em tela cheia.')
  }
}

async function closePlanningFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen()
}

function handleFullscreenChange() {
  const enteredFullscreen = document.fullscreenElement === planningContainer.value
  isFullscreen.value = enteredFullscreen
  faceZoom.value = enteredFullscreen ? 160 : 100
  facePan.value = { x: 0, y: 0 }
}

function resetControlKey() {
  isControlPressed.value = false
}

function handleControlKeyup(event) {
  isControlPressed.value = event.ctrlKey
}

function handleFullscreenKeydown(event) {
  isControlPressed.value = event.ctrlKey
  if (event.key === 'Escape' && isFullscreen.value) closePlanningFullscreen()
}

function inferRegion(x, y) {
  if (y < 24) return 'Frontal'
  if (y < 37 && x < 42) return 'Região periocular esquerda'
  if (y < 37 && x > 58) return 'Região periocular direita'
  if (y < 52 && x > 43 && x < 57) return 'Nariz'
  if (y < 57 && x < 42) return 'Malar esquerda'
  if (y < 57 && x > 58) return 'Malar direita'
  if (y < 68 && x > 38 && x < 62) return 'Lábios'
  if (y < 78) return 'Mandíbula'
  return 'Pescoço'
}

function addPoint(event) {
  if (event.ctrlKey || event.button !== 0) return
  if (!canEdit.value) {
    closeQuickEditor()
    return
  }
  if (ignoreNextMapClick.value) {
    ignoreNextMapClick.value = false
    return
  }
  if (selectedPointId.value) {
    closeQuickEditor()
    return
  }
  if (!activePlanningId.value && !draft.value.points.length) {
    requestNewPlanning()
    return
  }
  const { x, y } = getMapCoordinates(event, event.currentTarget)
  const type = selectedProcedure.value
  const point = {
    localId: createLocalId(),
    procedureType: type.type,
    procedureLabel: type.label,
    region: inferRegion(x, y),
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    quantity: type.defaultQuantity,
    unit: type.unit,
    product: '',
    lot: '',
    note: '',
  }

  draft.value.points.push(point)
  selectedPointId.value = point.localId
}

function closeQuickEditor() {
  selectedPointId.value = null
}

function changeFaceZoom(amount) {
  const nextZoom = Math.max(60, Math.min(300, faceZoom.value + amount))
  faceZoom.value = nextZoom
  if (nextZoom <= 100) facePan.value = { x: 0, y: 0 }
}

function resetFaceZoom() {
  faceZoom.value = isFullscreen.value ? 160 : 100
  facePan.value = { x: 0, y: 0 }
}

function updateProcedureScrollFade() {
  const element = procedureList.value
  const lastItem = element?.lastElementChild
  procedureHasScrollBelow.value = Boolean(
    lastItem &&
      lastItem.offsetTop + lastItem.offsetHeight > element.scrollTop + element.clientHeight + 1,
  )
}

function updateHistoryScrollFade() {
  const element = historyList.value
  const lastItem = element?.lastElementChild
  historyHasScrollBelow.value = Boolean(
    lastItem &&
      lastItem.offsetTop + lastItem.offsetHeight > element.scrollTop + element.clientHeight + 1,
  )
}

function updateScrollFades() {
  updateProcedureScrollFade()
  updateHistoryScrollFade()
}

function removeSelectedPoint() {
  if (!selectedPoint.value || !canEdit.value) return
  const pointId = selectedPoint.value.localId || selectedPoint.value._id
  draft.value.points = draft.value.points.filter(
    (point) => (point.localId || point._id) !== pointId,
  )
  closeQuickEditor()
}

function scheduleAutosave() {
  clearTimeout(autosaveTimeout)

  if (!canEdit.value || !draft.value.points.length) return

  autosaveTimeout = setTimeout(async () => {
    if (planningStore.isLoading) {
      scheduleAutosave()
      return
    }

    await saveDraft({ autosave: true })
  }, 900)
}

async function saveDraft(options = {}) {
  const autosave = options?.autosave === true
  const allowEmpty = options?.allowEmpty === true
  clearTimeout(autosaveTimeout)

  if (!draft.value.points.length && !allowEmpty) {
    if (!autosave) toast.warning('Adicione pelo menos um ponto no mapa antes de salvar.')
    return { success: false }
  }

  if (planningStore.isLoading) {
    if (autosave) scheduleAutosave()
    return { success: false }
  }

  if (!autosave) {
    clearTimeout(saveFeedbackTimeout)
    saveFeedback.value = 'syncing'
  }

  const result = await planningStore.save(payloadFromDraft(), activePlanningId.value)
  if (result.success) {
    if (autosave) activePlanningId.value = result.data._id
    else selectPlanning(result.data)
    if (!autosave) {
      saveFeedback.value = 'synced'
      saveFeedbackTimeout = setTimeout(() => {
        saveFeedback.value = 'idle'
      }, 2200)
    }
  } else {
    saveFeedback.value = 'idle'
    // O salvamento automático também avisa; o mesmo `id` evita uma pilha de avisos.
    toast.error(autosave ? `As últimas alterações não foram salvas. ${result.error}` : result.error, {
      id: 'facial-planning-save',
    })
  }

  return result
}

async function finalizePlanning() {
  if (planningStore.isLoading || isFinalized.value) return

  if (!activePlanningId.value) {
    await saveDraft()
  }
  if (!activePlanningId.value) return

  const result = await planningStore.finalize(activePlanningId.value, payloadFromDraft())
  if (result.success) {
    selectPlanning(result.data)
    toast.success('Procedimento realizado finalizado no prontuário.')
  } else {
    toast.error(result.error)
  }
}

async function reopenPlanning() {
  if (!activePlanningId.value) {
    toast.warning('Não há planejamento salvo para reabrir.')
    return
  }
  const result = await planningStore.reopen(activePlanningId.value)
  if (result.success) {
    selectPlanning(result.data)
    toast.success('Planejamento reaberto para edição.')
  } else {
    toast.error(result.error)
  }
}

function startMapPan(event) {
  ignoreNextMapClick.value = false
  if (faceZoom.value <= 100 || !(event.button === 1 || (event.button === 0 && event.ctrlKey))) return
  if (event.target.closest('button, input, textarea, select') && !event.target.closest('.map-point')) return
  event.preventDefault()
  event.stopPropagation()
  event.currentTarget.setPointerCapture?.(event.pointerId)
  mapInteraction.value = {
    type: 'pan',
    button: event.button,
    startX: event.clientX,
    startY: event.clientY,
    originX: facePan.value.x,
    originY: facePan.value.y,
    moved: false,
  }
}

function moveMapPan(event) {
  const interaction = mapInteraction.value
  if (!interaction || interaction.type !== 'pan') return
  const dx = event.clientX - interaction.startX
  const dy = event.clientY - interaction.startY
  if (!interaction.moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
    interaction.moved = true
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  if (!interaction.moved) return
  facePan.value = {
    x: Math.max(-180, Math.min(180, interaction.originX + dx)),
    y: Math.max(-180, Math.min(180, interaction.originY + dy)),
  }
}

function stopMapPan() {
  if (mapInteraction.value?.type === 'pan' && mapInteraction.value.button === 0) {
    ignoreNextMapClick.value = true
  }
  if (mapInteraction.value?.type === 'pan') mapInteraction.value = null
}

function startPointDrag(point, event) {
  if (!canEdit.value || event.button !== 0) return
  selectedPointId.value = point.localId || point._id
  mapInteraction.value = {
    type: 'point',
    pointId: point.localId || point._id,
    startX: event.clientX,
    startY: event.clientY,
    moved: false,
  }
  event.currentTarget.setPointerCapture?.(event.pointerId)
}

function movePoint(event) {
  const interaction = mapInteraction.value
  if (!interaction || interaction.type !== 'point') return
  const point = draft.value.points.find(
    (item) => (item.localId || item._id) === interaction.pointId,
  )
  if (!point) return
  const { x, y } = getMapCoordinates(event, event.currentTarget.parentElement)
  if (
    Math.abs(event.clientX - interaction.startX) > 3 ||
    Math.abs(event.clientY - interaction.startY) > 3
  )
    interaction.moved = true
  point.x = Number(x.toFixed(2))
  point.y = Number(y.toFixed(2))
}

function stopPointDrag() {
  if (mapInteraction.value?.type === 'point' && mapInteraction.value.moved) {
    ignoreNextMapClick.value = true
  }
  if (mapInteraction.value?.type === 'point') mapInteraction.value = null
}

function pointStyle(point) {
  const type = procedureTypes.find((item) => item.type === point.procedureType) || procedureTypes[0]
  const { x, y } = getProjectedCoordinates(point)
  return {
    left: `calc(${x}% + ${facePan.value.x}px)`,
    top: `calc(${y}% + ${facePan.value.y}px)`,
    '--point-color': type.color,
  }
}

function quickEditorStyle(point) {
  const { x, y } = getProjectedCoordinates(point)

  if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 760px)').matches) {
    return {
      position: 'fixed',
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
    }
  }

  return {
    left: `calc(${x}% + ${facePan.value.x}px)`,
    top: `calc(${y}% + ${facePan.value.y}px)`,
    '--quick-offset-x': x > 62 ? 'calc(-100% - 18px)' : '18px',
    '--quick-offset-y': y > 78 ? 'calc(-100% + 22px)' : '-24px',
  }
}

function getProjectedCoordinates(point) {
  const zoom = faceZoom.value / 100
  return {
    x: 50 + (Number(point.x) - 50) * zoom,
    y: 50 + (Number(point.y) - 50) * zoom,
  }
}

function getMapCoordinates(event, element) {
  const rect = element.getBoundingClientRect()
  const zoom = faceZoom.value / 100
  const visibleX = ((event.clientX - rect.left) / rect.width) * 100
  const visibleY = ((event.clientY - rect.top) / rect.height) * 100
  const panX = (facePan.value.x / rect.width) * 100
  const panY = (facePan.value.y / rect.height) * 100
  return {
    x: Math.max(0, Math.min(100, 50 + (visibleX - 50 - panX) / zoom)),
    y: Math.max(0, Math.min(100, 50 + (visibleY - 50 - panY) / zoom)),
  }
}

function formatDate(date) {
  if (!date) return 'Sem data'
  return new Date(date).toLocaleDateString('pt-BR')
}

function formatQuantity(value) {
  return Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
}

function planningProcedures(planning) {
  const labels = [
    ...new Set((planning.points || []).map((point) => point.procedureLabel).filter(Boolean)),
  ]
  return labels.length ? labels.join(', ') : 'Sem pontos registrados'
}

function planningProfessional(planning) {
  return (
    planning.author?.name ||
    planning.author?.fullName ||
    planning.points?.find((point) => point.professionalName)?.professionalName ||
    'Profissional não informado'
  )
}

function planningProfessionalImage(planning) {
  const authorId = planning.author?._id || planning.author?.id || planning.author
  if (!authorId) return null

  const staffMember = (clinicStore.currentClinic?.staff || []).find(
    (staff) => String(staff._id || staff.id) === String(authorId),
  )

  return staffMember?.profilePhotoUrl || null
}

function planningProfessionalInitials(planning) {
  return planningProfessional(planning)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

watch(() => props.patientId, loadPlannings)

watch(
  () => draft.value.faceVariant,
  () => {
    faceImageLoadFailed.value = false
  },
)

watch(
  () => props.patientGender,
  () => {
    draft.value.faceVariant = defaultFaceVariantFromGender()
  },
)

watch(
  draft,
  () => {
    if (skipNextAutosave) {
      skipNextAutosave = false
      return
    }
    scheduleAutosave()
  },
  { deep: true },
)

watch(isFullscreen, (active) => {
  document.body.style.overflow = active ? 'hidden' : ''
  nextTick(updateScrollFades)
})

watch(
  () => [draft.value.points.length, historyItems.value.length],
  () => nextTick(updateScrollFades),
)

onMounted(() => {
  document.addEventListener('keyup', handleControlKeyup)
  window.addEventListener('blur', resetControlKey)
  document.addEventListener('keydown', handleFullscreenKeydown)
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  window.addEventListener('resize', updateScrollFades)
  loadPlannings()
  nextTick(updateScrollFades)
})

onBeforeUnmount(() => {
  clearTimeout(saveFeedbackTimeout)
  clearTimeout(autosaveTimeout)
  clearTimeout(mobileMapAnimationTimeout)
  clearTimeout(mobileMapCloseTimeout)
  document.body.style.overflow = ''
  document.removeEventListener('keyup', handleControlKeyup)
  window.removeEventListener('blur', resetControlKey)
  document.removeEventListener('keydown', handleFullscreenKeydown)
  document.removeEventListener('fullscreenchange', handleFullscreenChange)
  window.removeEventListener('resize', updateScrollFades)
})
</script>

<template>
  <div
    ref="planningContainer"
    class="facial-planning"
    :class="{
      'is-fullscreen': isFullscreen,
      'mobile-history': mobileView === 'history',
      'mobile-map-opening': mobileMapOpening,
      'mobile-map-closing': mobileMapClosing,
    }"
  >
    <section class="mobile-history-screen" aria-label="Histórico de planejamentos faciais">
      <header class="mobile-history-header">
        <div>
          <p>Planejamento facial</p>
          <h2>Histórico</h2>
        </div>
        <AppButton v-if="canEditPlanning" variant="primary" size="sm" @click="requestNewPlanning">
          <Plus :size="16" />
          Novo
        </AppButton>
      </header>

      <div class="mobile-history-list">
        <button
          v-for="item in historyItems"
          :key="item._id"
          type="button"
          class="mobile-history-item"
          @click="openMobilePlanning(item)"
        >
          <span class="professional-avatar">
            <span>{{ planningProfessionalInitials(item) }}</span>
            <img
              v-if="planningProfessionalImage(item)"
              :src="planningProfessionalImage(item)"
              :alt="`Foto de ${planningProfessional(item)}`"
              @error="$event.target.remove()"
            />
          </span>
          <span class="mobile-history-copy">
            <span class="history-title-row">
              <strong>{{ item.title || 'Planejamento Facial' }}</strong>
              <small class="history-status" :class="item.status === 'FINALIZED' ? 'finalized' : 'draft'">
                {{ item.status === 'FINALIZED' ? 'Finalizado' : 'Rascunho' }}
              </small>
            </span>
            <small class="history-date"><CalendarDays :size="13" /> {{ formatDate(item.finalizedAt || item.updatedAt) }}</small>
            <small class="history-procedures">{{ planningProcedures(item) }}</small>
            <small class="history-professional">{{ planningProfessional(item) }}</small>
          </span>
        </button>
        <div v-if="!historyItems.length" class="mobile-empty-history">
          <strong>Nenhum planejamento criado</strong>
          <span>Crie um planejamento para começar a marcar os pontos no rosto.</span>
        </div>
      </div>
    </section>

    <header class="mobile-map-header">
      <button type="button" aria-label="Voltar para o histórico" @click="returnToMobileHistory">
        <ArrowLeft :size="20" />
      </button>
      <div>
        <strong>{{ draft.title || 'Planejamento Facial' }}</strong>
        <small>{{ isFinalized ? 'Procedimento realizado' : 'Em planejamento' }}</small>
      </div>
      <div class="mobile-map-actions">
        <button
          v-if="canEdit"
          type="button"
          class="mobile-planning-action"
          :disabled="planningStore.isLoading"
          @click="saveDraft"
        >
          <LoaderCircle v-if="planningStore.isLoading" :size="16" class="spin" />
          <Save v-else :size="16" />
          <span>Salvar</span>
        </button>
        <button
          v-if="canFinalizeManually"
          type="button"
          class="mobile-planning-action primary"
          :disabled="planningStore.isLoading"
          @click="finalizePlanning"
        >
          <LoaderCircle v-if="planningStore.isLoading" :size="16" class="spin" />
          <CheckCircle2 v-else :size="16" />
          <span>Finalizar</span>
        </button>
        <button
          v-if="canEditPlanning && isFinalized"
          type="button"
          class="mobile-planning-action"
          :disabled="planningStore.isLoading"
          @click="reopenPlanning"
        >
          <LockKeyholeOpen :size="18" />
          <span>Reabrir</span>
        </button>
      </div>
    </header>

    <aside class="planning-sidebar">
      <section class="planning-header">
        <div class="planning-title">
          <h3>Planejamento Facial</h3>
          <p>
            {{ draft.mode === 'PLANNING' ? 'Modo Planejamento' : 'Modo Procedimento Realizado' }}
          </p>
        </div>

      </section>

      <div class="sidebar-heading">
        <span>Procedimentos</span>
      </div>

      <div
        ref="procedureList"
        class="scroll-list procedure-list"
        :class="{ 'has-scroll-below': procedureHasScrollBelow }"
        @scroll="updateProcedureScrollFade"
      >
        <button
          v-for="item in totals"
          :key="item.type"
          type="button"
          class="procedure-option"
          :class="{ active: activeType === item.type }"
          @click="activeType = item.type"
        >
          <span class="procedure-color" :style="{ backgroundColor: item.color }"></span>
          <span class="procedure-copy">
            <strong>{{ item.label }}</strong>
            <small>{{ formatQuantity(item.quantity) }} {{ item.unit }} utilizados</small>
          </span>
          <span class="procedure-count">{{ item.points }}</span>
        </button>
      </div>

      <div class="notes-block sidebar-notes-block">
        <span class="panel-label">Observações clínicas</span>
        <textarea
          v-model="draft.notes"
          rows="5"
          placeholder="Observações gerais do planejamento..."
          :disabled="!canEdit"
        ></textarea>
        <div v-if="isPlanningLinkedToAppointment" class="appointment-planning-notice">
          <p>Este procedimento está vinculado a este atendimento.</p>
          <AppButton
            v-if="!isAppointmentPlanning && can('atendimentos.iniciar')"
            variant="outline"
            size="sm"
            @click="openPlanningAppointment(draft)"
          >
            <ExternalLink :size="14" />
            Ir para atendimento
          </AppButton>
        </div>
      </div>
    </aside>

    <section class="planning-workspace">
      <div
        class="map-stage"
        :class="{ pannable: faceZoom > 100 && isControlPressed }"
        @pointerdown.capture="startMapPan"
        @auxclick.middle.prevent
        @pointermove="moveMapPan"
        @pointerup="stopMapPan"
        @pointercancel="stopMapPan"
        @click="closeQuickEditor"
      >
        <p v-if="faceZoom > 100" class="map-pan-hint">
          Segure Ctrl e arraste para mover, ou arraste com o botão do meio do mouse.
        </p>
        <Transition name="save-feedback">
          <div
            v-if="saveFeedback !== 'idle'"
            class="save-feedback-toast"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle v-if="saveFeedback === 'syncing'" :size="16" class="spin" />
            <CheckCircle2 v-else :size="16" />
            <span>{{ saveFeedback === 'syncing' ? 'Sincronizando...' : 'Sincronizado' }}</span>
          </div>
        </Transition>
        <div v-if="isFullscreen" class="fullscreen-map-header">
          <button
            type="button"
            title="Sair da tela cheia"
            aria-label="Sair da tela cheia"
            @click="closePlanningFullscreen"
          >
            <X :size="19" />
          </button>
        </div>
        <div
          class="face-map"
          @dragstart.prevent
          :class="{
            readonly: !canEdit,
            male: draft.faceVariant === 'MALE',
            pannable: faceZoom > 100 && isControlPressed,
          }"
          @click.stop="addPoint"
        >
          <div
            class="face-canvas"
            :style="{
              '--face-zoom': faceZoom / 100,
              '--pan-x': `${facePan.x}px`,
              '--pan-y': `${facePan.y}px`,
            }"
          >
            <img
              v-if="faceImageSrc"
              class="face-image"
              :src="faceImageSrc"
              alt="Mapa anatômico da face"
              draggable="false"
              @error="faceImageLoadFailed = true"
            />

            <svg v-else viewBox="0 0 420 560" aria-hidden="true" class="face-svg">
              <path
                class="neck"
                d="M158 390 C160 455 136 495 92 540 H328 C284 495 260 455 262 390"
              />
              <path
                class="face-fill"
                d="M210 54 C118 54 78 132 82 236 C86 355 154 435 210 435 C266 435 334 355 338 236 C342 132 302 54 210 54 Z"
              />
              <path
                class="hair"
                v-if="draft.faceVariant === 'FEMALE'"
                d="M82 218 C58 118 112 30 210 24 C308 30 362 118 338 218 C320 84 100 84 82 218 Z"
              />
              <path
                class="hair"
                v-else
                d="M78 146 C95 52 158 20 214 28 C280 38 328 54 346 146 C298 96 129 90 78 146 Z"
              />
              <path class="brow" d="M118 178 C145 160 174 160 194 175" />
              <path class="brow" d="M226 175 C249 160 279 160 302 178" />
              <ellipse class="eye" cx="158" cy="208" rx="31" ry="13" />
              <ellipse class="eye" cx="262" cy="208" rx="31" ry="13" />
              <circle class="iris" cx="158" cy="208" r="7" />
              <circle class="iris" cx="262" cy="208" r="7" />
              <path class="nose" d="M210 214 C199 252 190 285 210 298 C230 285 221 252 210 214" />
              <path class="lip" d="M162 340 C190 325 229 325 258 340 C232 360 188 360 162 340 Z" />
              <path class="jaw" d="M102 310 C128 394 173 430 210 430 C247 430 292 394 318 310" />
            </svg>
          </div>

          <button
            v-for="(point, index) in draft.points"
            :key="point.localId || point._id"
            type="button"
            class="map-point"
            :class="{ selected: selectedPointId === (point.localId || point._id) }"
            :style="pointStyle(point)"
            @click.stop="selectedPointId = point.localId || point._id"
            @pointerdown.stop="startPointDrag(point, $event)"
            @pointermove.stop="movePoint"
            @pointerup.stop="stopPointDrag"
            @pointercancel.stop="stopPointDrag"
          >
            <span>{{ index + 1 }}</span>
          </button>

          <div
            v-if="selectedPoint"
            class="quick-editor"
            :style="quickEditorStyle(selectedPoint)"
            @click.stop
            @pointerdown.stop
            @pointermove.stop
            @pointerup.stop
            @pointercancel.stop
          >
            <div class="quick-editor-header">
              <div class="quick-editor-title">
                <i :style="{ backgroundColor: selectedPointProcedure.color }"></i>
                <div>
                  <label>Quantidade</label>
                  <small>{{ selectedPointProcedure.label }}</small>
                </div>
              </div>
              <div class="quick-editor-actions">
                <button
                  v-if="canEdit"
                  type="button"
                  class="delete"
                  title="Excluir ponto"
                  aria-label="Excluir ponto"
                  @click="removeSelectedPoint"
                >
                  <Trash2 :size="13" />
                </button>
                <button
                  v-else-if="isFinalized"
                  type="button"
                  class="locked"
                  title="Planejamento finalizado"
                  aria-label="Planejamento finalizado"
                  disabled
                >
                  <LockKeyhole :size="13" />
                </button>
              </div>
            </div>
            <div class="quick-row">
              <div class="quick-quantity-field">
                <input
                  v-model.number="selectedPoint.quantity"
                  type="number"
                  min="0"
                  step="0.1"
                  :disabled="!canEdit"
                />
                <span>{{ selectedPoint.unit }}</span>
              </div>
            </div>
            <div v-if="canEdit" class="quantity-presets">
              <button
                v-for="quantity in quickQuantities"
                :key="quantity"
                type="button"
                :class="{ active: Number(selectedPoint.quantity) === quantity }"
                @click="selectedPoint.quantity = quantity"
              >
                {{ formatQuantity(quantity) }}
              </button>
            </div>
          </div>
        </div>
        <div
          class="zoom-controls"
          aria-label="Zoom do mapa facial"
          @click.stop
          @pointerdown.stop
          @pointermove.stop
          @pointerup.stop
          @pointercancel.stop
        >
          <div class="zoom-group">
            <button
              type="button"
              title="Diminuir zoom"
              aria-label="Diminuir zoom"
              :disabled="faceZoom <= 60"
              @click="changeFaceZoom(-10)"
            >
              <Minus :size="16" />
            </button>
            <button type="button" class="zoom-level" title="Redefinir zoom" @click="resetFaceZoom">
              {{ faceZoom }}%
            </button>
            <button
              type="button"
              title="Aumentar zoom"
              aria-label="Aumentar zoom"
              :disabled="faceZoom >= 300"
              @click="changeFaceZoom(10)"
            >
              <Plus :size="16" />
            </button>
          </div>
          <button
            type="button"
            class="fit-map"
            :title="isFullscreen ? 'Sair da tela cheia' : 'Abrir planejamento em tela cheia'"
            :aria-label="isFullscreen ? 'Sair da tela cheia' : 'Abrir planejamento em tela cheia'"
            @click="isFullscreen ? closePlanningFullscreen() : openPlanningFullscreen()"
          >
            <Minimize2 v-if="isFullscreen" :size="16" />
            <Maximize2 v-else :size="16" />
          </button>
        </div>
      </div>
    </section>

    <aside class="details-panel">
      <section class="details-header">
        <h3>Ações do planejamento</h3>
        <div class="planning-actions">
          <AppButton
            v-if="canImportPlanning"
            variant="outline"
            size="sm"
            @click="showImportPlanningDrawer = true"
          >
            <FileDown :size="15" />
            Importar planejamento
          </AppButton>
          <AppButton v-if="canEditPlanning && isFinalized" variant="primary" size="sm" @click="requestNewPlanning">
            <Plus :size="15" />
            Novo
          </AppButton>
          <AppButton
            v-if="canEdit"
            variant="secondary"
            size="sm"
            :loading="planningStore.isLoading"
            @click="saveDraft"
          >
            <Save :size="15" />
            Salvar
          </AppButton>
          <AppButton
            v-if="canFinalizeManually"
            variant="primary"
            size="sm"
            :loading="planningStore.isLoading"
            @click="finalizePlanning"
          >
            <CheckCircle2 :size="15" />
            Finalizar
          </AppButton>
          <AppButton
            v-if="canEditPlanning && isFinalized && (!isPlanningLinkedToAppointment || isAppointmentPlanning)"
            variant="outline"
            size="sm"
            :loading="planningStore.isLoading"
            @click="reopenPlanning"
          >
            <LockKeyholeOpen :size="15" />
            Reabrir
          </AppButton>
        </div>
      </section>

      <div class="summary-block">
        <span class="panel-label">Totais do mapa</span>
        <div v-for="item in totals" :key="item.type" class="total-row">
          <span class="total-name">
            <i :style="{ backgroundColor: item.color }"></i>
            {{ item.label }}
          </span>
          <strong>{{ formatQuantity(item.quantity) }} {{ item.unit }}</strong>
        </div>
        <p v-if="!draft.points.length" class="muted">Clique no rosto para adicionar pontos.</p>
      </div>

      <div class="history-panel details-history-panel">
        <div class="sidebar-heading compact">
          <span>Histórico</span>
          <div class="history-actions">
            <button v-if="canEditPlanning" type="button" class="new-link" @click="requestNewPlanning">
              <Plus :size="14" />
              Novo
            </button>
          </div>
        </div>
        <div
          ref="historyList"
          class="scroll-list history-list"
          :class="{ 'has-scroll-below': historyHasScrollBelow }"
          @scroll="updateHistoryScrollFade"
        >
          <div
            v-for="item in historyItems"
            :key="item._id"
            role="button"
            tabindex="0"
            class="history-item"
            :class="{ active: activePlanningId === item._id }"
            @click="selectPlanning(item)"
            @keydown.enter="selectPlanning(item)"
          >
            <div class="history-item-main">
              <span class="professional-avatar">
                <span>{{ planningProfessionalInitials(item) }}</span>
                <img
                  v-if="planningProfessionalImage(item)"
                  :src="planningProfessionalImage(item)"
                  :alt="`Foto de ${planningProfessional(item)}`"
                  @error="$event.target.remove()"
                />
              </span>
              <span class="history-copy">
                <span class="history-title-row">
                  <strong>{{ item.title || 'Planejamento Facial' }}</strong>
                  <small
                    class="history-status"
                    :class="item.status === 'FINALIZED' ? 'finalized' : 'draft'"
                  >
                    {{ item.status === 'FINALIZED' ? 'Finalizado' : 'Rascunho' }}
                  </small>
                </span>
                <small class="history-date">
                  <CalendarDays :size="12" />
                  {{ formatDate(item.finalizedAt || item.updatedAt) }}
                </small>
                <small class="history-procedures">{{ planningProcedures(item) }}</small>
                <small class="history-professional">{{ planningProfessional(item) }}</small>
                <button
                  v-if="planningAppointmentId(item) && !isAppointmentPlanning"
                  type="button"
                  class="history-appointment-link"
                  @click.stop="openPlanningAppointment(item)"
                >
                  <ExternalLink :size="12" />
                  Atendimento
                </button>
              </span>
            </div>
          </div>
          <p v-if="!historyItems.length" class="empty-history">Nenhum mapa salvo ainda.</p>
        </div>
      </div>
    </aside>

    <section class="mobile-procedure-carousel" aria-label="Procedimentos">
      <div class="mobile-procedure-track">
        <button
          v-for="item in totals"
          :key="item.type"
          type="button"
          class="mobile-procedure-card"
          :class="{ active: activeType === item.type }"
          @click="activeType = item.type"
        >
          <span class="mobile-procedure-icon" :style="{ color: item.color, backgroundColor: `${item.color}16` }">
            <CircleDot :size="19" />
          </span>
          <span class="mobile-procedure-copy">
            <strong>{{ item.label }}</strong>
            <small>{{ formatQuantity(item.quantity) }} {{ item.unit }} utilizados</small>
          </span>
          <span class="mobile-procedure-count">{{ item.points }} {{ item.points === 1 ? 'ponto' : 'pontos' }}</span>
        </button>
      </div>
    </section>

    <ImportFacialPlanningDrawer
      v-if="showImportPlanningDrawer"
      :patient-id="patientId"
      :appointment-id="appointmentId"
      :record-id="recordId"
      @close="showImportPlanningDrawer = false"
      @imported="handlePlanningImported"
    />
    <FacialPlanningNameDrawer
      v-if="showPlanningNameDrawer"
      :teleport-to="isFullscreen && planningContainer ? planningContainer : 'body'"
      @close="showPlanningNameDrawer = false"
      @confirm="createNamedPlanning"
    />
  </div>
</template>

<style scoped>
.facial-planning {
  display: grid;
  grid-template-columns: 260px minmax(420px, 1fr) 300px;
  min-height: 720px;
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 18px;
  overflow: hidden;
}

.planning-sidebar,
.details-panel {
  background: var(--branco);
  padding: 18px;
}

.planning-sidebar {
  border-right: 1px solid var(--ds-slate-200);
}

.details-panel {
  border-left: 1px solid var(--ds-slate-200);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.sidebar-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sidebar-heading {
  color: var(--ds-slate-900);
  font-size: 0.82rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 12px;
}

.sidebar-heading.compact {
  margin-top: 24px;
}

.new-link {
  border: 0;
  background: transparent;
  color: var(--azul-principal);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 700;
}

.procedure-option,
.history-item {
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 12px;
  padding: 12px;
  text-align: left;
  cursor: pointer;
  transition: 0.18s ease;
}

.procedure-option {
  display: grid;
  grid-template-columns: 10px 1fr auto;
  gap: 10px;
  align-items: center;
}

.procedure-option:hover,
.procedure-option.active,
.history-item:hover,
.history-item.active {
  background: var(--ds-slate-100);
  border-color: var(--ds-brand-100);
}

.procedure-color {
  width: 10px;
  height: 38px;
  border-radius: 999px;
}

.procedure-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.procedure-copy strong,
.history-item strong {
  color: var(--ds-slate-900);
  font-size: 0.9rem;
}

.procedure-copy small,
.history-item small,
.muted {
  color: var(--ds-slate-500);
  font-size: 0.78rem;
}

.procedure-count {
  min-width: 28px;
  height: 28px;
  border-radius: 999px;
  background: var(--ds-slate-200);
  color: var(--ds-slate-700);
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 0.78rem;
}

.history-panel {
  border-top: 1px solid var(--ds-slate-200);
  margin-top: 16px;
}

.history-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.history-procedures {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty-history {
  color: var(--ds-slate-400);
  font-size: 0.82rem;
}

.planning-workspace {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.segmented-control,
.face-switch {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 999px;
  background: var(--ds-slate-200);
}

.segmented-control button,
.face-switch button {
  border: 0;
  background: transparent;
  color: var(--ds-slate-600);
  border-radius: 999px;
  padding: 7px 10px;
  font-weight: 700;
  font-size: 0.78rem;
  cursor: pointer;
}

.segmented-control button.active,
.face-switch button.active {
  background: var(--branco);
  color: var(--ds-slate-900);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.12);
}

.segmented-control button:disabled,
.face-switch button:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.map-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  padding: 28px;
}

.save-feedback-toast {
  position: absolute;
  z-index: 25;
  top: 18px;
  left: 50%;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 38px;
  padding: 0 15px;
  border: 1px solid var(--ds-brand-100);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.96);
  font-size: 0.8rem;
  font-weight: 700;
  pointer-events: none;
  transform: translateX(-50%);
}

.save-feedback-toast svg:not(.spin) {
  color: var(--ds-emerald-600);
}

.save-feedback-enter-active,
.save-feedback-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.save-feedback-enter-from,
.save-feedback-leave-to {
  opacity: 0;
  transform: translate(-50%, -8px);
}

.face-switch {
  position: absolute;
  top: 18px;
  left: 18px;
  z-index: 3;
}

.face-map {
  position: relative;
  width: min(100%, 560px);
  aspect-ratio: 2 / 3;
  cursor: crosshair;
  filter: drop-shadow(0 24px 45px rgba(15, 23, 42, 0.12));
}

.face-map.readonly {
  cursor: default;
}

.face-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.face-image {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: contain;
  user-select: none;
  pointer-events: none;
}

.neck,
.face-fill {
  fill: var(--ds-red-100);
  stroke: var(--ds-red-300);
  stroke-width: 2;
}

.hair {
  fill: var(--ds-red-50);
  stroke: var(--ds-slate-600);
  stroke-width: 2.2;
}

.face-map.male .hair {
  fill: var(--ds-slate-600);
}

.brow,
.nose,
.jaw {
  fill: none;
  stroke: var(--ds-slate-600);
  stroke-width: 2.4;
  stroke-linecap: round;
}

.eye {
  fill: var(--ds-slate-50);
  stroke: var(--ds-slate-700);
  stroke-width: 1.6;
}

.iris {
  fill: var(--ds-slate-500);
}

.lip {
  fill: var(--ds-red-300);
  stroke: var(--ds-red-700);
  stroke-width: 1.8;
}

.map-point {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 30px;
  height: 30px;
  border-radius: 999px;
  border: 3px solid var(--branco);
  background: var(--point-color);
  color: var(--branco);
  display: grid;
  place-items: center;
  font-size: 0.74rem;
  font-weight: 900;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.24);
  cursor: pointer;
  transition:
    transform 0.16s ease,
    box-shadow 0.16s ease;
}

.map-point:hover,
.map-point.selected {
  transform: translate(-50%, -50%) scale(1.14);
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.32);
}

.quick-editor {
  position: absolute;
  transform: translate(18px, -18px);
  z-index: 5;
  width: 142px;
  padding: 10px;
  border-radius: 12px;
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  box-shadow: 0 16px 35px rgba(15, 23, 42, 0.18);
}

.quick-editor label,
.notes-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--ds-slate-600);
  font-size: 0.78rem;
  font-weight: 800;
}

.quick-row {
  display: grid;
  grid-template-columns: 1fr 48px;
  gap: 8px;
  align-items: center;
}

input,
textarea {
  width: 100%;
  border: 1px solid var(--ds-slate-200);
  border-radius: 10px;
  padding: 9px 10px;
  color: var(--ds-slate-900);
  background: var(--branco);
  font: inherit;
  outline: none;
}

input:focus,
textarea:focus {
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.12);
}

input:disabled,
textarea:disabled {
  background: var(--ds-slate-50);
  color: var(--ds-slate-500);
}

.panel-label {
  color: var(--ds-slate-500);
  font-size: 0.72rem;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.summary-block,
.notes-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.total-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--ds-slate-100);
  font-size: 0.88rem;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1180px) {
  .facial-planning {
    grid-template-columns: 220px minmax(360px, 1fr);
  }

  .details-panel {
    grid-column: 1 / -1;
    border-left: 0;
    border-top: 1px solid var(--ds-slate-200);
    display: grid;
    grid-template-columns: repeat(3, 1fr);
  }
}

@media (max-width: 760px) {
  .facial-planning {
    grid-template-columns: 1fr;
    border-radius: 0;
  }

  .planning-sidebar {
    border-right: 0;
    border-bottom: 1px solid var(--ds-slate-200);
  }

  .details-panel {
    display: flex;
  }

  .map-stage {
    padding: 64px 12px 18px;
  }
}

/* Clinical planning workspace: dense, quiet panels around the map. */
.facial-planning {
  grid-template-columns: minmax(235px, 0.9fr) minmax(440px, 1.9fr) minmax(250px, 0.95fr);
  height: 100%;
  min-height: 0;
  gap: 10px;
  background: transparent;
  border: 0;
  border-radius: 0;
  overflow: visible;
}

.planning-sidebar,
.planning-workspace,
.details-panel {
  border: 1px solid var(--ds-slate-200);
  border-radius: 12px;
  background: var(--branco);
}

.planning-sidebar {
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 14px;
  border-right: 1px solid var(--ds-slate-200);
  overflow: hidden;
}

.planning-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: -14px -14px 14px;
  padding: 14px;
  border-bottom: 1px solid var(--ds-slate-200);
  background: var(--ds-slate-50);
  border-radius: 12px 12px 0 0;
}

.planning-title h3 {
  margin: 0;
  color: var(--ds-slate-900);
  font-size: 0.9rem;
  line-height: 1.25;
}

.planning-title p {
  margin: 3px 0 0;
  color: var(--ds-brand-700);
  font-size: 0.74rem;
}

.planning-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.details-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-bottom: 1px solid var(--ds-slate-200);
  background: var(--ds-slate-50);
}

.details-header h3 {
  margin: 0;
  color: var(--ds-slate-900);
  font-size: 0.9rem;
  line-height: 1.25;
}

.planning-actions :deep(.app-button) {
  width: 100%;
  height: 32px;
  justify-content: center;
  border-radius: 6px;
  box-shadow: none;
  font-size: 0.76rem;
}

.planning-actions :deep(.app-button:only-child) {
  grid-column: 1 / -1;
}

.planning-actions :deep(.app-button:nth-child(3):last-child) {
  grid-column: 1 / -1;
}

.planning-actions :deep(.variant-primary) {
  background: var(--azul-principal);
}

.planning-actions :deep(.variant-secondary) {
  border: 1px solid var(--ds-emerald-500);
  background: var(--branco);
  color: var(--ds-emerald-600);
}

.planning-actions :deep(.variant-secondary:hover:not(.is-disabled)) {
  border-color: var(--ds-emerald-600);
  background: var(--ds-emerald-600);
  color: var(--branco);
}

.details-panel {
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0;
  gap: 0;
  overflow: hidden;
}

.summary-block,
.notes-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
}

.notes-block {
  border-top: 1px solid var(--ds-slate-200);
}

.sidebar-notes-block {
  margin-top: 14px;
  padding: 14px 0 0;
}

.sidebar-notes-block textarea {
  min-height: 92px;
}

.sidebar-heading {
  margin-bottom: 10px;
  color: var(--ds-slate-900);
  font-size: 0.83rem;
  letter-spacing: 0;
}

.sidebar-heading.compact {
  margin-top: 18px;
  margin-bottom: 10px;
}

.new-link {
  min-height: 30px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--azul-principal);
  font-size: 0.78rem;
}

.new-link:hover {
  background: var(--ds-slate-100);
}

.procedure-option {
  grid-template-columns: 36px minmax(0, 1fr) 30px;
  min-height: 52px;
  gap: 8px;
  margin-bottom: 6px;
  padding: 7px;
  border-color: var(--ds-slate-100);
  border-radius: 8px;
}

.scroll-list {
  position: relative;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--ds-slate-300) transparent;
}

.scroll-list::-webkit-scrollbar {
  width: 6px;
}

.scroll-list::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: var(--ds-slate-300);
}

.scroll-list::after {
  display: none;
  position: sticky;
  bottom: 0;
  height: 28px;
  margin-top: -28px;
  content: '';
  pointer-events: none;
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0), var(--branco) 88%);
}

.scroll-list.has-scroll-below::after {
  display: block;
}

.procedure-list {
  max-height: 286px;
  padding-right: 4px;
}

.procedure-list .procedure-option:last-of-type {
  margin-bottom: 0;
}

.procedure-option:hover,
.procedure-option.active {
  border-color: var(--ds-brand-200);
  background: var(--ds-slate-50);
}

.procedure-color {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 5px rgba(255, 255, 255, 0.84);
}

.procedure-copy strong {
  color: var(--ds-slate-800);
  font-size: 0.8rem;
}

.procedure-copy small,
.history-item small,
.muted {
  color: var(--ds-slate-500);
  font-size: 0.73rem;
  line-height: 1.3;
}

.procedure-count {
  min-width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--ds-brand-700);
  background: var(--ds-brand-75);
  font-size: 0.75rem;
}

.history-panel {
  min-height: 0;
  margin-top: 17px;
  border-top-color: var(--ds-slate-200);
}

.history-list {
  max-height: 156px;
  padding-right: 4px;
}

.details-history-panel {
  min-height: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 14px;
  border-top: 1px solid var(--ds-slate-200);
}

.details-history-panel .sidebar-heading.compact {
  margin: 0 0 10px;
}

.history-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.details-history-panel .history-list {
  min-height: 0;
  flex: 1;
  max-height: none;
}

.history-item {
  gap: 3px;
  padding: 9px 8px;
  border-radius: 8px;
}

.history-item strong {
  color: var(--ds-slate-700);
  font-size: 0.76rem;
}

.history-item:hover,
.history-item.active {
  border-color: var(--ds-brand-100);
  background: var(--ds-slate-50);
}

.details-history-panel .history-item {
  margin-bottom: 8px;
  padding: 10px;
  border: 1px solid transparent;
  background: var(--branco);
}

.details-history-panel .history-item:last-of-type {
  margin-bottom: 0;
}

.details-history-panel .history-item:hover {
  border-color: var(--ds-brand-100);
  background: var(--ds-slate-50);
}

.details-history-panel .history-item.active {
  border-color: var(--ds-brand-200);
  background: var(--ds-slate-50);
}

.history-item-main {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  align-items: start;
  gap: 9px;
}

.professional-avatar {
  position: relative;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--ds-indigo-100);
  border-radius: 50%;
  background: var(--ds-indigo-50);
  color: var(--ds-brand-700);
  font-size: 0.68rem;
  font-weight: 800;
}

.professional-avatar img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.history-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.history-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.history-title-row strong {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--ds-slate-700);
  font-size: 0.78rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-status {
  flex: 0 0 auto;
  padding: 2px 5px;
  border-radius: 4px;
  font-size: 0.63rem;
  font-weight: 700;
  line-height: 1.2;
}

.history-status.finalized {
  background: var(--ds-emerald-50);
  color: var(--ds-emerald-700);
}

.history-status.draft {
  background: var(--ds-slate-100);
  color: var(--ds-brand-400);
}

.history-date,
.history-professional {
  color: var(--ds-slate-500);
  font-size: 0.7rem;
}

.history-date {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.history-procedures {
  color: var(--ds-sky-800);
  font-size: 0.72rem;
  font-weight: 600;
}

.history-appointment-link {
  width: fit-content;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  padding: 3px 6px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--azul-principal);
  font-size: 0.69rem;
  font-weight: 700;
  cursor: pointer;
}

.history-appointment-link:hover {
  background: var(--ds-indigo-50);
}

.planning-workspace {
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

.segmented-control,
.face-switch {
  padding: 3px;
  border-radius: 7px;
  background: var(--ds-slate-100);
}

.segmented-control button,
.face-switch button {
  border-radius: 5px;
  padding: 6px 10px;
  color: var(--ds-slate-500);
  font-size: 0.73rem;
}

.segmented-control button.active,
.face-switch button.active {
  color: var(--azul-principal);
  box-shadow: 0 1px 3px rgba(37, 54, 96, 0.1);
}

.map-stage {
  padding: 28px 18px 50px;
  overflow: hidden;
  background: var(--branco);
}

.map-pan-hint {
  position: absolute;
  bottom: 12px;
  left: 12px;
  right: 12px;
  margin: 0;
  text-align: center;
  font-size: 12px;
  color: var(--ds-slate-500);
  pointer-events: none;
}

.map-stage.pannable {
  cursor: grab;
}

.map-stage.pannable:active {
  cursor: grabbing;
}

.face-map {
  width: min(100%, 360px);
  max-height: 100%;
  filter: none;
  touch-action: none;
}

.face-canvas {
  position: absolute;
  inset: 0;
  transform: translate(var(--pan-x), var(--pan-y)) scale(var(--face-zoom));
  transform-origin: center;
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
}

.face-canvas :is(img, svg) {
  pointer-events: none;
  -webkit-user-drag: none;
}

.face-map.pannable {
  cursor: grab;
}

.face-map.pannable:active {
  cursor: grabbing;
}

.face-image {
  filter: drop-shadow(0 12px 18px rgba(100, 76, 68, 0.11));
}

.map-point {
  width: 11px;
  height: 11px;
  border-width: 2px;
  color: transparent;
  box-shadow: 0 1px 4px rgba(27, 43, 81, 0.24);
  touch-action: none;
}

.map-point:hover,
.map-point.selected {
  transform: translate(-50%, -50%) scale(1.38);
  box-shadow: 0 2px 8px rgba(27, 43, 81, 0.25);
}

.map-point span {
  display: none;
}

.quick-editor {
  width: 224px;
  padding: 12px;
  border-radius: 10px;
  border-color: var(--ds-slate-200);
  box-shadow: 0 14px 30px rgba(28, 47, 84, 0.18);
  transform: translate(var(--quick-offset-x), var(--quick-offset-y));
}

.reopen-point-button {
  width: 100%;
  min-height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid var(--ds-brand-200);
  border-radius: 7px;
  background: var(--ds-slate-50);
  color: var(--ds-brand-700);
  cursor: pointer;
  font-size: 0.78rem;
  font-weight: 700;
}

.reopen-point-button:hover {
  background: var(--ds-indigo-50);
}

.quick-editor-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--ds-slate-100);
}

.quick-editor-title {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.quick-editor-title > i {
  width: 9px;
  height: 9px;
  flex: 0 0 9px;
  border-radius: 50%;
  box-shadow: 0 0 0 4px rgba(0, 87, 255, 0.08);
}

.quick-editor .quick-editor-title label {
  display: block;
  color: var(--ds-slate-700);
  font-size: 0.78rem;
  font-weight: 800;
}

.quick-editor-title small {
  display: block;
  max-width: 118px;
  overflow: hidden;
  color: var(--ds-slate-500);
  font-size: 0.68rem;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quick-editor-actions {
  display: inline-flex;
  gap: 3px;
}

.quick-editor-actions button {
  width: 27px;
  height: 27px;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 6px;
  background: var(--ds-slate-100);
  color: var(--ds-slate-500);
  cursor: pointer;
}

.quick-editor-actions button:hover {
  background: var(--ds-slate-200);
  color: var(--ds-slate-700);
}

.quick-editor-actions button.delete {
  background: var(--ds-rose-50);
  color: var(--ds-red-600);
}

.quick-editor-actions button.delete:hover {
  background: var(--ds-red-100);
  color: var(--ds-red-700);
}

.quick-editor-actions button.locked,
.quick-editor-actions button.locked:disabled {
  cursor: default;
  opacity: 1;
  background: var(--ds-slate-100);
  color: var(--ds-slate-500);
}

.quick-editor label,
.notes-block {
  color: var(--ds-slate-500);
  font-size: 0.88rem;
  font-weight: 800;
}

.quick-row {
  display: block;
  margin-top: 10px;
}

.quick-quantity-field {
  display: flex;
  align-items: center;
  overflow: hidden;
  border: 1px solid var(--ds-slate-200);
  border-radius: 8px;
  background: var(--branco);
}

.quick-quantity-field:focus-within {
  border-color: var(--ds-brand-400);
  box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.1);
}

.quick-row input {
  height: 40px;
  min-width: 0;
  padding: 7px 10px;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
}

.quick-row input:focus {
  border: 0;
  box-shadow: none;
}

.quick-quantity-field span {
  align-self: stretch;
  display: inline-flex;
  align-items: center;
  padding: 0 11px;
  border-left: 1px solid var(--ds-slate-200);
  background: var(--ds-slate-50);
  color: var(--ds-slate-600);
  font-size: 0.74rem;
  font-weight: 800;
}

.quick-row input {
  font-size: 1rem;
  font-weight: 700;
}

.quantity-presets {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  margin-top: 8px;
}

.quantity-presets button {
  min-width: 0;
  height: 28px;
  border: 1px solid var(--ds-slate-200);
  border-radius: 6px;
  background: var(--branco);
  color: var(--ds-slate-500);
  cursor: pointer;
  font-size: 0.75rem;
  line-height: 1;
}

.quantity-presets button:hover,
.quantity-presets button.active {
  border-color: var(--ds-brand-200);
  background: var(--ds-brand-75);
  color: var(--azul-principal);
}

.map-hint {
  position: absolute;
  bottom: 12px;
  left: 12px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  padding: 7px 10px;
  border: 1px solid var(--ds-slate-200);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: var(--ds-slate-500);
  font-size: 0.78rem;
  white-space: nowrap;
}

.map-hint strong {
  color: var(--azul-principal);
  font-weight: 700;
}

.zoom-controls {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 10px;
}

.zoom-group,
.zoom-controls .fit-map {
  border: 1px solid var(--ds-slate-200);
  border-radius: 7px;
  background: var(--branco);
  box-shadow: 0 1px 3px rgba(28, 47, 84, 0.06);
}

.zoom-group {
  display: inline-flex;
  overflow: hidden;
}

.zoom-controls button {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: 0;
  border-right: 1px solid var(--ds-slate-200);
  background: var(--branco);
  color: var(--ds-slate-600);
  cursor: pointer;
}

.zoom-controls button:hover:not(:disabled) {
  background: var(--ds-slate-50);
  color: var(--azul-principal);
}

.zoom-controls button:disabled {
  cursor: not-allowed;
  color: var(--ds-slate-300);
}

.zoom-controls .zoom-level {
  width: 48px;
  color: var(--ds-slate-500);
  font-size: 0.72rem;
  font-weight: 700;
}

.zoom-controls .fit-map {
  border-right: 0;
  border: 1px solid var(--ds-slate-200);
}

.summary-block,
.notes-block {
  gap: 8px;
}

.panel-label {
  color: var(--ds-slate-800);
  font-size: 0.82rem;
  letter-spacing: 0;
  text-transform: none;
}

.total-row {
  min-height: 32px;
  align-items: center;
  padding: 0;
  border-bottom-color: var(--ds-slate-100);
  color: var(--ds-slate-500);
  font-size: 0.75rem;
}

.total-row strong {
  color: var(--ds-slate-500);
  font-size: 0.75rem;
}

.total-name {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.total-name i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.notes-block textarea {
  border-color: var(--ds-slate-200);
  border-radius: 7px;
  padding: 8px 9px;
  font-size: 0.78rem;
}

.notes-block textarea {
  min-height: 112px;
  resize: none;
  font-weight: 400;
}

.notes-block textarea::placeholder {
  font-weight: 400;
}

.appointment-planning-notice {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 2px;
  padding: 10px;
  border: 1px solid var(--ds-brand-100);
  border-radius: 7px;
  background: var(--ds-slate-50);
}

.appointment-planning-notice p {
  margin: 0;
  color: var(--ds-slate-500);
  font-size: 0.74rem;
  font-weight: 500;
  line-height: 1.35;
}

.appointment-planning-notice :deep(button) {
  width: 100%;
  justify-content: center;
}

@media (max-width: 1180px) {
  .facial-planning {
    grid-template-columns: minmax(205px, 0.85fr) minmax(430px, 1.8fr);
    height: auto;
    min-height: 610px;
  }

  .details-panel {
    grid-column: 1 / -1;
    grid-row: auto;
    display: flex;
    flex-direction: column;
  }
}

@media (max-width: 760px) {
  .facial-planning {
    grid-template-columns: 1fr;
    height: auto;
    min-height: 0;
  }

  .details-panel {
    grid-column: auto;
    grid-row: auto;
    display: flex;
  }

  .map-stage {
    min-height: 550px;
    padding-bottom: 108px;
  }

  .map-hint {
    bottom: 58px;
    max-width: calc(100% - 32px);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .zoom-controls {
    right: 12px;
    bottom: 12px;
  }

  .quick-editor {
    width: min(208px, calc(100vw - 48px));
  }
}

.facial-planning.is-fullscreen {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 0;
  background: var(--branco);
}

.is-fullscreen .planning-sidebar {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 7;
  width: min(310px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  padding: 0;
  border: 1px solid var(--ds-slate-200);
  border-radius: 10px;
  box-shadow: 0 16px 36px rgba(34, 52, 86, 0.16);
}

.is-fullscreen .planning-header,
.is-fullscreen .sidebar-notes-block,
.is-fullscreen .details-panel {
  display: none;
}

.is-fullscreen .planning-sidebar > .sidebar-heading {
  flex: 0 0 auto;
  margin: 0;
  padding: 18px;
  border-bottom: 1px solid var(--ds-slate-200);
  background: var(--ds-slate-50);
}

.is-fullscreen .procedure-list {
  flex: 1;
  max-height: none;
  padding: 12px;
}

.is-fullscreen .planning-workspace {
  width: 100%;
  height: 100%;
  border: 0;
  border-radius: 0;
}

.is-fullscreen .map-stage {
  min-height: 0;
  padding: 16px 16px 50px;
}

.fullscreen-map-header {
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 7;
}

.fullscreen-map-header button {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: 1px solid var(--ds-slate-200);
  border-radius: 7px;
  background: var(--branco);
  color: var(--ds-slate-600);
  cursor: pointer;
}

.fullscreen-map-header button:hover {
  border-color: var(--ds-brand-200);
  color: var(--azul-principal);
}

@media (max-width: 760px) {
  .facial-planning.is-fullscreen {
    padding: 0;
  }

  .is-fullscreen .map-stage {
    min-height: 0;
    padding: 8px 8px 50px;
  }

  .is-fullscreen .planning-sidebar > .sidebar-heading {
    padding: 14px 12px;
    font-size: 0.74rem;
  }

  .is-fullscreen .procedure-list {
    padding: 8px;
  }
}

.mobile-history-screen,
.mobile-map-header,
.mobile-procedure-carousel {
  display: none;
}

@media (max-width: 760px) {
  .facial-planning {
    position: fixed;
    inset: 0;
    z-index: 5000;
    display: block;
    width: 100vw;
    height: 100dvh;
    min-height: 100dvh;
    overflow: hidden;
    border: 0;
    border-radius: 0;
    background: var(--branco);
  }

  .facial-planning.mobile-history {
    position: relative;
    inset: auto;
    z-index: auto;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: auto;
    min-height: 0;
    margin: 0;
    overflow: hidden;
    background: transparent;
  }

  .facial-planning.mobile-history .planning-sidebar,
  .facial-planning.mobile-history .planning-workspace,
  .facial-planning.mobile-history .details-panel,
  .facial-planning.mobile-history .mobile-map-header,
  .facial-planning.mobile-history .mobile-procedure-carousel {
    display: none;
  }

  .facial-planning.mobile-history .mobile-history-screen {
    display: flex;
  }

  .mobile-history-screen {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
    min-height: 360px;
    flex-direction: column;
    background: var(--ds-slate-50);
    border: 1px solid var(--ds-slate-200);
    border-radius: 12px;
    overflow: hidden;
  }

  .mobile-history-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: calc(env(safe-area-inset-top) + 18px) 18px 18px;
    border-bottom: 1px solid var(--ds-slate-200);
    background: var(--branco);
  }

  .mobile-history-header p,
  .mobile-history-header h2 {
    margin: 0;
  }

  .mobile-history-header p {
    color: var(--ds-sky-700);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .mobile-history-header h2 {
    margin-top: 2px;
    color: var(--ds-slate-900);
    font-size: 1.2rem;
  }

  .mobile-history-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    padding: 14px 16px calc(env(safe-area-inset-bottom) + 16px);
    box-sizing: border-box;
  }

  .mobile-history-item {
    display: flex;
    align-items: flex-start;
    gap: 11px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    padding: 13px;
    border: 1px solid var(--ds-slate-200);
    border-radius: 8px;
    background: var(--branco);
    color: inherit;
    text-align: left;
    cursor: pointer;
    box-sizing: border-box;
  }

  .mobile-history-item:active {
    border-color: var(--ds-indigo-200);
    background: var(--ds-brand-50);
  }

  .mobile-history-item .professional-avatar {
    width: 36px;
    height: 36px;
    flex: 0 0 36px;
  }

  .mobile-history-copy {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    color: var(--ds-slate-500);
    font-size: 0.73rem;
  }

  .mobile-history-item .history-title-row {
    min-width: 0;
  }

  .mobile-history-item .history-title-row strong {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobile-history-item .history-procedures,
  .mobile-history-item .history-professional {
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobile-empty-history {
    display: grid;
    min-height: 200px;
    place-content: center;
    gap: 7px;
    padding: 24px;
    color: var(--ds-slate-500);
    text-align: center;
  }

  .mobile-empty-history strong {
    color: var(--ds-slate-700);
  }

  .mobile-empty-history span {
    max-width: 240px;
    font-size: 0.82rem;
    line-height: 1.45;
  }

  .facial-planning:not(.mobile-history) .planning-sidebar,
  .facial-planning:not(.mobile-history) .details-panel {
    display: none;
  }

  .facial-planning:not(.mobile-history) .planning-workspace {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 0;
  }

  .facial-planning.mobile-map-opening {
    transform-origin: 50% 24%;
    animation: mobile-planning-open 0.42s cubic-bezier(0.22, 0.9, 0.2, 1) both;
  }

  .facial-planning.mobile-map-closing {
    transform-origin: 50% 24%;
    pointer-events: none;
    animation: mobile-planning-close 0.34s cubic-bezier(0.4, 0, 0.8, 0.2) both;
  }

  .mobile-map-opening .mobile-map-header,
  .mobile-map-opening .mobile-procedure-carousel {
    animation: mobile-planning-content-in 0.36s 0.08s ease-out both;
  }

  .facial-planning:not(.mobile-history) .mobile-map-header,
  .facial-planning:not(.mobile-history) .mobile-procedure-carousel {
    display: flex;
  }

  .mobile-map-header {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    z-index: 12;
    align-items: center;
    min-height: 58px;
    padding: env(safe-area-inset-top) 12px 0;
    border-bottom: 1px solid var(--ds-slate-200);
    background: rgba(255, 255, 255, 0.96);
  }

  .mobile-map-header > button,
  .mobile-map-actions button {
    width: 38px;
    height: 38px;
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    border: 1px solid var(--ds-slate-200);
    border-radius: 8px;
    background: var(--branco);
    color: var(--ds-slate-600);
  }

  .mobile-map-header > div:not(.mobile-map-actions) {
    flex: 1;
    min-width: 0;
    padding: 0 10px;
  }

  .mobile-map-header strong,
  .mobile-map-header small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobile-map-header strong {
    color: var(--ds-slate-800);
    font-size: 0.82rem;
  }

  .mobile-map-header small {
    margin-top: 2px;
    color: var(--ds-sky-700);
    font-size: 0.68rem;
  }

  .mobile-map-actions {
    display: flex;
    gap: 5px;
  }

  .mobile-map-actions .mobile-planning-action {
    width: auto;
    min-width: 0;
    height: 34px;
    padding: 0 8px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--azul-principal);
    font-size: 0.68rem;
    font-weight: 700;
  }

  .mobile-map-actions .mobile-planning-action.primary {
    border-color: var(--ds-indigo-200);
    background: var(--azul-principal);
    color: var(--branco);
  }

  .mobile-map-actions .mobile-planning-action:disabled {
    cursor: wait;
    opacity: 0.72;
  }

  .facial-planning:not(.mobile-history) .map-stage {
    height: 100%;
    min-height: 0;
    padding: calc(env(safe-area-inset-top) + 70px) 8px calc(env(safe-area-inset-bottom) + 124px);
  }

  .facial-planning:not(.mobile-history) .face-map {
    width: min(100%, 430px);
  }

  .facial-planning:not(.mobile-history) .zoom-controls {
    right: 10px;
    bottom: calc(env(safe-area-inset-bottom) + 132px);
  }

  .facial-planning:not(.mobile-history) .zoom-controls .fit-map {
    display: none;
  }

  .mobile-procedure-carousel {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 12;
    flex-direction: column;
    padding: 9px 0 calc(env(safe-area-inset-bottom) + 10px);
    border-top: 1px solid var(--ds-slate-200);
    background: rgba(255, 255, 255, 0.98);
    box-shadow: 0 -10px 24px rgba(31, 50, 86, 0.07);
  }

  .mobile-procedure-track {
    display: flex;
    gap: 9px;
    padding: 0 12px;
    overflow-x: auto;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
  }

  .mobile-procedure-track::-webkit-scrollbar {
    display: none;
  }

  .mobile-procedure-card {
    display: grid;
    grid-template-columns: auto minmax(108px, 1fr);
    gap: 3px 8px;
    width: 194px;
    min-width: 194px;
    padding: 10px;
    border: 1px solid var(--ds-slate-200);
    border-radius: 8px;
    background: var(--branco);
    color: inherit;
    text-align: left;
    scroll-snap-align: start;
  }

  .mobile-procedure-card.active {
    border-color: var(--ds-brand-200);
    background: var(--ds-brand-50);
  }

  .mobile-procedure-icon {
    display: grid;
    width: 34px;
    height: 34px;
    grid-row: span 2;
    place-items: center;
    border-radius: 50%;
  }

  .mobile-procedure-copy {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .mobile-procedure-copy strong {
    overflow: hidden;
    color: var(--ds-slate-700);
    font-size: 0.74rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobile-procedure-copy small,
  .mobile-procedure-count {
    color: var(--ds-slate-500);
    font-size: 0.67rem;
  }

  .mobile-procedure-count {
    grid-column: 2;
    color: var(--ds-brand-400);
    font-weight: 700;
  }

  .facial-planning:not(.mobile-history) .quick-editor {
    z-index: 20;
    width: min(360px, calc(100dvw - 24px));
    max-height: min(360px, calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 120px));
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  @keyframes mobile-planning-open {
    from {
      opacity: 0;
      transform: translateY(22px) scale(0.96);
      border-radius: 28px;
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
      border-radius: 0;
    }
  }

  @keyframes mobile-planning-content-in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes mobile-planning-close {
    from {
      opacity: 1;
      transform: translateY(0) scale(1);
      border-radius: 0;
    }
    to {
      opacity: 0;
      transform: translateY(20px) scale(0.96);
      border-radius: 28px;
    }
  }
}
</style>
