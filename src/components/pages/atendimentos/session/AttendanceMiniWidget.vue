<script setup>
// Widget do atendimento minimizado. Arrastável (pointer events + transform),
// encaixa no canto mais próximo e lembra o canto escolhido. Parado por alguns
// segundos, vira uma pílula compacta (paciente, cronômetro e progresso) para não
// cobrir a tela; passar o mouse, focar ou tocar abre de novo.
// Documentação: docs/atendimento.md#minimizar-o-atendimento
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { FileText, Maximize2, Move, AlertCircle, WifiOff } from 'lucide-vue-next'
import { useAttendanceSessionStore, formatElapsed } from '@/stores/attendanceSession'

const emit = defineEmits(['restore', 'layout'])
const session = useAttendanceSessionStore()

const anchorRef = ref(null)
const cardRef = ref(null)
const offset = ref({ x: 0, y: 0 })
const isDragging = ref(false)
const isSnapping = ref(false)
let start = null

const elapsedLabel = computed(() => formatElapsed(session.elapsedSeconds))
const scheduledSeconds = computed(() => (session.summary.scheduledMinutes || 0) * 60)
const progress = computed(() => (scheduledSeconds.value ? Math.min(1, session.elapsedSeconds / scheduledSeconds.value) : 0))
const isOvertime = computed(() => scheduledSeconds.value > 0 && session.elapsedSeconds > scheduledSeconds.value)
const isNearEnd = computed(() => !isOvertime.value && scheduledSeconds.value > 0 && scheduledSeconds.value - session.elapsedSeconds <= 300)
const remainingLabel = computed(() => {
  if (!scheduledSeconds.value) return 'Sem duração prevista no agendamento'
  const diff = Math.round((scheduledSeconds.value - session.elapsedSeconds) / 60)
  if (diff > 0) return `Faltam ${diff} min dos ${session.summary.scheduledMinutes} agendados`
  if (diff === 0) return 'No horário previsto de término'
  return `${Math.abs(diff)} min além do previsto`
})
const firstName = computed(() => (session.summary.patientName || 'Paciente').trim().split(/\s+/)[0])
const progressDeg = computed(() => `${Math.round((scheduledSeconds.value ? progress.value : 0) * 360)}deg`)

// Compacto: depois de COMPACT_AFTER_MS sem o mouse ou o foco no widget. Erro de
// salvamento nunca compacta, porque o aviso precisa ficar à vista.
const COMPACT_AFTER_MS = 8000
const COMPACT_AFTER_LEAVE_MS = 4000
const isCompact = ref(false)
const isHovered = ref(false)
const hasFocus = ref(false)
let compactTimer = null

const canCompact = computed(() => session.saveState !== 'error' && !isHovered.value && !hasFocus.value && !isDragging.value)

function scheduleCompact(delay = COMPACT_AFTER_MS) {
  clearTimeout(compactTimer)
  if (!canCompact.value) return
  compactTimer = setTimeout(() => { if (canCompact.value) isCompact.value = true }, delay)
}

function expand() {
  clearTimeout(compactTimer)
  isCompact.value = false
}

function onPointerEnter(event) {
  if (event.pointerType === 'touch') return // no toque, abre só quando toca
  isHovered.value = true
  expand()
}
function onPointerLeave(event) {
  if (event.pointerType === 'touch') return
  isHovered.value = false
  scheduleCompact(COMPACT_AFTER_LEAVE_MS)
}
// Foco segura o estado atual (não compacta enquanto houver foco dentro). Na pílula,
// Enter ou espaço abrem o cartão e o foco vai para o puxador.
function onFocusIn() { hasFocus.value = true; clearTimeout(compactTimer) }
async function onPillKeydown(event) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    expand()
    await nextTick()
    // espera a troca (out-in) para focar o puxador do cartão
    setTimeout(() => cardRef.value?.querySelector('.widget-handle')?.focus(), 140)
    return
  }
  onHandleKeydown(event)
}
function onFocusOut(event) {
  if (cardRef.value?.contains(event.relatedTarget)) return
  hasFocus.value = false
  scheduleCompact(COMPACT_AFTER_LEAVE_MS)
}

watch(() => session.saveState, (state) => { if (state === 'error') expand(); else scheduleCompact() })
watch(isCompact, async () => { await nextTick(); emit('layout') })
onMounted(() => scheduleCompact())
onBeforeUnmount(() => clearTimeout(compactTimer))

const initial = computed(() => (session.summary.patientName || 'P').trim().charAt(0).toUpperCase())

const cardStyle = computed(() => ({
  transform: offset.value.x || offset.value.y ? `translate3d(${offset.value.x}px, ${offset.value.y}px, 0)` : undefined,
}))

function onPointerDown(event) {
  if (event.button !== 0) return
  start = { x: event.clientX - offset.value.x, y: event.clientY - offset.value.y, moved: false }
  isSnapping.value = false
  event.currentTarget.setPointerCapture?.(event.pointerId)
}

function onPointerMove(event) {
  if (!start) return
  const x = event.clientX - start.x
  const y = event.clientY - start.y
  if (!start.moved && Math.hypot(x, y) < 4) return
  start.moved = true
  isDragging.value = true
  offset.value = { x, y }
}

async function onPointerUp() {
  if (!start) return
  const moved = start.moved
  start = null
  isDragging.value = false
  if (!moved && isCompact.value) { expand(); scheduleCompact(); return } // toque na pílula abre
  if (!moved || !cardRef.value) return
  const before = cardRef.value.getBoundingClientRect()
  const centerX = before.left + before.width / 2
  const centerY = before.top + before.height / 2
  const vertical = centerY < window.innerHeight / 2 ? 'top' : 'bottom'
  const horizontal = centerX < window.innerWidth / 2 ? 'left' : 'right'
  await snapTo(`${vertical}-${horizontal}`, before)
  scheduleCompact(COMPACT_AFTER_LEAVE_MS)
}

// FLIP: troca o canto, mede a nova posição e anima só o transform.
async function snapTo(corner, before = cardRef.value?.getBoundingClientRect()) {
  isSnapping.value = false
  offset.value = { x: 0, y: 0 }
  session.setCorner(corner)
  await nextTick()
  if (!cardRef.value || !before) return
  const after = cardRef.value.getBoundingClientRect()
  offset.value = { x: before.left - after.left, y: before.top - after.top }
  await nextTick()
  if (!cardRef.value) return // o widget pode ter fechado no meio da animação
  void cardRef.value.offsetWidth
  isSnapping.value = true
  offset.value = { x: 0, y: 0 }
}

// Teclado: setas levam o widget para o canto naquela direção.
function onHandleKeydown(event) {
  const [vertical, horizontal] = session.corner.split('-')
  const map = {
    ArrowUp: `top-${horizontal}`,
    ArrowDown: `bottom-${horizontal}`,
    ArrowLeft: `${vertical}-left`,
    ArrowRight: `${vertical}-right`,
  }
  const next = map[event.key]
  if (!next) return
  event.preventDefault()
  if (next !== session.corner) snapTo(next)
}

// Posição do widget (sem o arraste), usada pela camada para encolher até ele.
defineExpose({ getRect: () => anchorRef.value?.getBoundingClientRect() ?? null })
</script>

<template>
  <div ref="anchorRef" class="attendance-widget-anchor" :class="[`corner-${session.corner}`, { 'is-compact': isCompact }]">
    <section
      ref="cardRef"
      class="attendance-widget"
      :class="{ 'is-dragging': isDragging, 'is-snapping': isSnapping, 'is-compact': isCompact }"
      :style="cardStyle"
      role="region"
      aria-label="Atendimento minimizado"
      @transitionend.self="isSnapping = false"
      @pointerenter="onPointerEnter"
      @pointerleave="onPointerLeave"
      @focusin="onFocusIn"
      @focusout="onFocusOut"
    >
      <Transition name="widget-morph" mode="out-in">
      <div
        v-if="isCompact"
        key="compact"
        class="widget-pill"
        tabindex="0"
        role="button"
        :aria-label="`Atendimento de ${firstName}, ${elapsedLabel}. Enter abre os detalhes; setas trocam o canto.`"
        @keydown.self="onPillKeydown"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <span class="pill-avatar" :class="{ 'is-overtime': isOvertime, 'is-near-end': isNearEnd }" :style="{ '--progress': progressDeg }" aria-hidden="true">
          <span>{{ initial }}</span>
        </span>
        <span class="pill-text">
          <strong>{{ firstName }}</strong>
          <span v-if="session.saveState === 'offline'" class="pill-status is-offline"><WifiOff :size="11" aria-hidden="true" />Sem internet</span>
          <span v-else class="pill-status is-ok"><span class="pulse-dot is-small" aria-hidden="true"></span>Em atendimento</span>
        </span>
        <span class="pill-timer" :class="{ 'is-overtime': isOvertime, 'is-near-end': isNearEnd }">{{ elapsedLabel }}</span>
        <button type="button" class="pill-restore" title="Voltar ao atendimento" aria-label="Voltar ao atendimento" @pointerdown.stop @click="emit('restore')">
          <Maximize2 :size="15" aria-hidden="true" />
        </button>
      </div>
      <div v-else key="full" class="widget-full">
      <div
        class="widget-handle"
        tabindex="0"
        role="button"
        aria-label="Mover o widget. Use as setas para trocar de canto."
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @keydown="onHandleKeydown"
      >
        <span v-if="session.saveState === 'error'" class="widget-status is-error">
          <AlertCircle :size="14" aria-hidden="true" />Prontuário não salvo
        </span>
        <span v-else-if="session.saveState === 'offline'" class="widget-status is-offline">
          <WifiOff :size="14" aria-hidden="true" />Sem internet · salvo neste aparelho
        </span>
        <span v-else class="widget-status is-ok">
          <span class="pulse-dot" aria-hidden="true"></span>Em atendimento
        </span>
        <span class="widget-hint"><Move :size="13" aria-hidden="true" />Arraste</span>
      </div>

      <div class="widget-body">
        <div class="widget-avatar" aria-hidden="true">{{ initial }}</div>
        <div class="widget-patient">
          <strong>{{ session.summary.patientName || 'Paciente' }}</strong>
          <span>{{ session.summary.subtitle }}</span>
        </div>
        <div class="widget-timer" :class="{ 'is-overtime': isOvertime, 'is-near-end': isNearEnd }" aria-live="off">
          {{ elapsedLabel }}
        </div>
      </div>

      <p v-if="session.saveState === 'error'" class="widget-alert" role="alert">
        As alterações estão guardadas neste navegador e vamos tentar salvar de novo sozinhos. Volte ao atendimento para ver os detalhes.
      </p>

      <div class="widget-progress">
        <div class="widget-bar" aria-hidden="true">
          <div class="widget-bar-fill" :class="{ 'is-overtime': isOvertime, 'is-near-end': isNearEnd }" :style="{ transform: `scaleX(${progress})` }"></div>
        </div>
        <span :class="{ 'text-overtime': isOvertime }">{{ remainingLabel }}</span>
      </div>

      <div class="widget-actions">
        <button type="button" class="widget-restore" @click="emit('restore')">
          <Maximize2 :size="16" aria-hidden="true" />Voltar ao atendimento
        </button>
        <button type="button" class="widget-icon-btn" title="Abrir prontuário" aria-label="Abrir prontuário" @click="emit('restore', 'record')">
          <FileText :size="16" aria-hidden="true" />
        </button>
      </div>
      </div>
      </Transition>
    </section>
  </div>
</template>

<style scoped>
.attendance-widget-anchor {
  position: fixed;
  z-index: 3100;
  width: min(340px, calc(100vw - 24px));
}
.corner-bottom-right { right: 1.5rem; bottom: calc(1.5rem + 64px); }
.corner-bottom-left { left: 1.5rem; bottom: 1.5rem; }
.corner-top-right { right: 1.5rem; top: 1.5rem; }
.corner-top-left { left: 1.5rem; top: 1.5rem; }
.attendance-widget-anchor.is-compact { width: auto; }

.attendance-widget {
  background: #fff;
  border: 1px solid #e6eaf0;
  border-radius: 14px;
  box-shadow: 0 20px 24px -4px rgb(16 24 40 / 0.1), 0 8px 8px -4px rgb(16 24 40 / 0.04);
  color: #0f172a;
  font-size: 14px;
  touch-action: none;
}
.attendance-widget.is-dragging {
  will-change: transform;
  box-shadow: 0 24px 48px -12px rgb(16 24 40 / 0.25);
  cursor: grabbing;
}
.attendance-widget.is-snapping {
  transition: transform 360ms cubic-bezier(0.16, 1, 0.3, 1);
  will-change: transform;
}

.widget-handle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px 0;
  cursor: grab;
  border-radius: 14px 14px 0 0;
  user-select: none;
}
.widget-handle:focus-visible { outline: 2px solid #0057ff; outline-offset: 2px; }
.widget-status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; }
.widget-status.is-ok { color: #047857; }
.widget-status.is-error { color: #b91c1c; }
.widget-status.is-offline { color: #92400e; }
.widget-hint { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: #64748b; }

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #10b981;
  position: relative;
}
.pulse-dot::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: #10b981;
  animation: widget-pulse 1.8s ease-out infinite;
}
@keyframes widget-pulse {
  0% { transform: scale(1); opacity: 0.6; }
  100% { transform: scale(2.6); opacity: 0; }
}

.widget-body { display: flex; align-items: center; gap: 12px; padding: 10px 14px; }
.widget-avatar {
  width: 40px; height: 40px; border-radius: 999px; background: #eef2ff; color: #0057ff;
  font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.widget-patient { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.widget-patient strong { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.widget-patient span { font-size: 12px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.widget-timer { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; color: #0f172a; }
.widget-timer.is-near-end { color: #b45309; }
.widget-timer.is-overtime { color: #b91c1c; }

.widget-alert {
  margin: 0 14px 10px; padding: 8px 10px; border-radius: 8px; background: #fef2f2;
  border: 1px solid #fecaca; font-size: 12px; color: #7f1d1d; line-height: 1.45;
}

.widget-progress { padding: 0 14px; font-size: 12px; color: #64748b; display: flex; flex-direction: column; gap: 6px; }
.widget-bar { height: 4px; border-radius: 999px; background: #eef1f5; overflow: hidden; }
.widget-bar-fill {
  height: 100%; width: 100%; background: #0057ff; transform-origin: left center;
  transition: transform 1s linear;
}
.widget-bar-fill.is-near-end { background: #f59e0b; }
.widget-bar-fill.is-overtime { background: #ef4444; }
.text-overtime { color: #b91c1c; }

.widget-actions { display: flex; gap: 8px; padding: 12px 14px 14px; }
.widget-restore {
  flex: 1; height: 38px; border: none; border-radius: 8px;
  background: linear-gradient(180deg, #5b8bf7 0%, #0057ff 100%); color: #fff; font-weight: 600; font-size: 14px;
  display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer;
  transition: filter 150ms ease, transform 150ms ease;
}
.widget-restore:hover { filter: brightness(1.05); }
.widget-restore:active { transform: scale(0.98); }
.widget-icon-btn {
  width: 38px; height: 38px; border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; color: #334155;
  display: flex; align-items: center; justify-content: center; cursor: pointer; transition: background-color 150ms ease;
}
.widget-icon-btn:hover { background: #f0f2f5; }
.widget-restore:focus-visible, .widget-icon-btn:focus-visible { outline: 2px solid #0057ff; outline-offset: 2px; }

/* Pílula compacta */
.attendance-widget.is-compact { border-radius: 999px; }
.widget-pill {
  display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 6px;
  cursor: grab; user-select: none; min-width: 0; border-radius: 999px;
}
.widget-pill:focus-visible { outline: 2px solid #0057ff; outline-offset: 2px; }
.pill-avatar {
  --progress: 0deg;
  width: 36px; height: 36px; border-radius: 999px; flex-shrink: 0; padding: 3px;
  background: conic-gradient(#0057ff var(--progress), #e6eaf0 0);
}
.pill-avatar.is-near-end { background: conic-gradient(#f59e0b var(--progress), #e6eaf0 0); }
.pill-avatar.is-overtime { background: #ef4444; }
.pill-avatar > span {
  width: 100%; height: 100%; border-radius: 999px; background: #eef2ff; color: #0057ff;
  font-weight: 700; font-size: 13px; display: flex; align-items: center; justify-content: center;
  box-shadow: 0 0 0 2px #fff;
}
.pill-text { display: flex; flex-direction: column; min-width: 0; max-width: 128px; line-height: 1.2; }
.pill-text strong { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pill-status { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.pill-status.is-ok { color: #047857; }
.pill-status.is-offline { color: #92400e; }
.pulse-dot.is-small { width: 6px; height: 6px; }
.pill-timer { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; color: #0f172a; padding: 0 2px; }
.pill-timer.is-near-end { color: #b45309; }
.pill-timer.is-overtime { color: #b91c1c; }
.pill-restore {
  width: 32px; height: 32px; border-radius: 999px; border: none; flex-shrink: 0; cursor: pointer;
  background: linear-gradient(180deg, #5b8bf7 0%, #0057ff 100%); color: #fff;
  display: flex; align-items: center; justify-content: center;
  transition: filter 150ms ease, transform 150ms ease;
}
.pill-restore:hover { filter: brightness(1.05); }
.pill-restore:active { transform: scale(0.94); }
.pill-restore:focus-visible { outline: 2px solid #0057ff; outline-offset: 2px; }

/* Troca entre cartão e pílula: some e aparece encolhendo a partir do canto. */
.widget-morph-enter-active { transition: opacity 180ms cubic-bezier(0.16, 1, 0.3, 1), transform 220ms cubic-bezier(0.16, 1, 0.3, 1); }
.widget-morph-leave-active { transition: opacity 120ms linear, transform 120ms cubic-bezier(0.4, 0, 1, 1); }
.widget-morph-enter-from, .widget-morph-leave-to { opacity: 0; transform: scale(0.94); }
.corner-bottom-right .widget-pill, .corner-bottom-right .widget-full { transform-origin: 100% 100%; }
.corner-bottom-left .widget-pill, .corner-bottom-left .widget-full { transform-origin: 0% 100%; }
.corner-top-right .widget-pill, .corner-top-right .widget-full { transform-origin: 100% 0%; }
.corner-top-left .widget-pill, .corner-top-left .widget-full { transform-origin: 0% 0%; }

@media (max-width: 640px) {
  .corner-bottom-right, .corner-bottom-left { bottom: calc(0.75rem + 64px); }
  .corner-bottom-right, .corner-top-right { right: 0.75rem; }
  .corner-bottom-left, .corner-top-left { left: 0.75rem; }
  .corner-top-right, .corner-top-left { top: 0.75rem; }
}

@media (prefers-reduced-motion: reduce) {
  .pulse-dot::after { animation: none; }
  .attendance-widget.is-snapping, .widget-bar-fill { transition: none; }
  .widget-morph-enter-active, .widget-morph-leave-active { transition: opacity 150ms linear; }
  .widget-morph-enter-from, .widget-morph-leave-to { transform: none; }
}
</style>
