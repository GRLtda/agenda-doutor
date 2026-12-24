<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from '@/lib/toast'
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
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import faceFemaleImage from '../../../../assets/imgs/facial-planning/face-female.png'
import faceMaleImage from '../../../../assets/imgs/facial-planning/face-male.png'
import { formatDate as formatDay } from '@/utils/format'
import {
  clickToMap, faceVariantFromGender, formatQuantity, inferRegion, planningPerson, planningProcedures, planningProfessional, projectPoint,
} from './facialPlanning'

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

function createEmptyDraft() {
  return {
    title: 'Planejamento Facial',
    mode: 'PLANNING',
    status: 'DRAFT',
    faceVariant: faceVariantFromGender(props.patientGender),
    notes: '',
    points: [],
  }
}

function normalizePlanning(planning) {
  const base = planning ? JSON.parse(JSON.stringify(planning)) : createEmptyDraft()
  return {
    ...createEmptyDraft(),
    ...base,
    faceVariant: faceVariantFromGender(props.patientGender),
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
  const { x, y } = clickToMap(event, event.currentTarget.getBoundingClientRect(), faceZoom.value, facePan.value)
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
  const { x, y } = clickToMap(event, event.currentTarget.parentElement.getBoundingClientRect(), faceZoom.value, facePan.value)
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
  const { x, y } = projectPoint(point, faceZoom.value)
  return {
    left: `calc(${x}% + ${facePan.value.x}px)`,
    top: `calc(${y}% + ${facePan.value.y}px)`,
    '--point-color': type.color,
  }
}

function quickEditorStyle(point) {
  const { x, y } = projectPoint(point, faceZoom.value)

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

const formatDate = (value) => formatDay(value, 'Sem data')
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
    draft.value.faceVariant = faceVariantFromGender(props.patientGender)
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
          <TeamAvatar :person="planningPerson(item)" :size="34" />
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
              <TeamAvatar :person="planningPerson(item)" :size="34" />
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

<style scoped src="./FacialPlanningHofTab.css"></style>
