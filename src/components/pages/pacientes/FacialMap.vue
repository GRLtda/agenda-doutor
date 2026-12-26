<script setup>
// Rosto do planejamento: marca, arrasta e ajusta pontos. Quem usa guarda os pontos e salva. Regras: docs/detalhes-paciente.md#planejamento
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import faceFemale from '../../../../assets/imgs/facial-planning/face-female.png'
import faceMale from '../../../../assets/imgs/facial-planning/face-male.png'
import { clickToMap, formatQuantity, inferRegion, PRODUCTS, productOf, productTotals, projectPoint, QUANTITIES } from './facialPlanning'

const props = defineProps({ points: { type: Array, required: true }, faceVariant: { type: String, default: 'FEMALE' }, canEdit: Boolean })
const emit = defineEmits(['add', 'change', 'remove']) // add(ponto), change(localId, mudanças), remove(localId)
const type = defineModel('type', { type: String, required: true })
const totals = computed(() => productTotals(props.points))
const amountOf = ({ type: key }) => { const item = totals.value.find(total => total.type === key); return item ? `${formatQuantity(item.quantity)} ${item.unit}` : '' }

// ---- Aproximar e mover ----
const MAX = 3
const stage = ref(null)
const board = ref(null)
const zoom = ref(1)
const pan = reactive({ x: 0, y: 0 })
/** Aproxima mantendo parado o ponto da tela que está em "focus" (distância do centro do rosto). */
function zoomTo(value, focus = { x: 0, y: 0 }) {
  const next = Math.min(MAX, Math.max(1, value))
  const ratio = next / zoom.value
  zoom.value = next
  panTo(focus.x - (focus.x - pan.x) * ratio, focus.y - (focus.y - pan.y) * ratio)
}
function panTo(x, y) {
  const { width = 0, height = 0 } = board.value?.getBoundingClientRect() || {}
  const limit = size => (size * (zoom.value - 1)) / 2
  pan.x = Math.max(-limit(width), Math.min(limit(width), x))
  pan.y = Math.max(-limit(height), Math.min(limit(height), y))
}
function fromCenter({ clientX, clientY }) {
  const { left, top, width, height } = board.value.getBoundingClientRect()
  return { x: clientX - left - width / 2, y: clientY - top - height / 2 }
}
/** Pinça do touchpad e Ctrl + roda do mouse. A roda sozinha continua rolando a tela. */
function onWheel(event) {
  if (!event.ctrlKey) return
  event.preventDefault()
  zoomTo(zoom.value * Math.exp(-event.deltaY / 200), fromCenter(event))
}
const place = point => {
  const { x, y } = projectPoint(point, zoom.value * 100)
  return { left: `calc(${x}% + ${pan.x}px)`, top: `calc(${y}% + ${pan.y}px)`, '--point': productOf(point.procedureType).color }
}

// ---- Dedo e mouse: toque marca, arrastar move o ponto ou o rosto aproximado, dois dedos aproximam ----
const fingers = new Map()
let gesture = null
const middle = () => { const [a, b] = [...fingers.values()]; return { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2, gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 } }
function onDown(event) {
  if (event.button > 0 || event.target.closest('.over')) return
  fingers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY })
  stage.value.setPointerCapture?.(event.pointerId)
  if (fingers.size === 2) { gesture = { pinch: middle(), zoom: zoom.value, moved: true }; return }
  gesture = { point: event.target.closest('[data-point]')?.dataset.point, x: event.clientX, y: event.clientY, pan: { ...pan }, slack: event.pointerType === 'touch' ? 8 : 3, moved: false }
}
function onMove(event) {
  if (!gesture || !fingers.has(event.pointerId)) return
  fingers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY })
  if (gesture.pinch) {
    if (fingers.size !== 2) return
    const now = middle()
    zoomTo(zoom.value * (now.gap / gesture.pinch.gap), fromCenter(now))
    panTo(pan.x + now.clientX - gesture.pinch.clientX, pan.y + now.clientY - gesture.pinch.clientY)
    gesture.pinch = now
    return
  }
  const [dx, dy] = [event.clientX - gesture.x, event.clientY - gesture.y]
  gesture.moved ||= Math.hypot(dx, dy) > gesture.slack
  if (!gesture.moved) return
  if (gesture.point && props.canEdit) {
    selectedId.value = gesture.point
    emit('change', gesture.point, spot(event))
  } else if (zoom.value > 1) panTo(gesture.pan.x + dx, gesture.pan.y + dy)
}
function onUp(event) {
  const done = gesture
  if (!fingers.delete(event.pointerId) || fingers.size) return
  gesture = null
  if (!done || done.moved || event.type === 'pointercancel') return
  if (done.point) selectedId.value = done.point
  else mark(event)
}
/** Lugar no rosto e o nome da região. */
function spot(event) {
  const { x, y } = clickToMap(event, board.value.getBoundingClientRect(), zoom.value * 100, pan)
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), region: inferRegion(x, y) }
}

// ---- Pontos ----
const selectedId = ref(null)
const selected = computed(() => props.points.find(({ localId }) => localId === selectedId.value))
const lastQuantity = {} // o próximo ponto do mesmo produto já vem com a última quantidade usada
function mark(event) {
  const where = spot(event)
  const isOutside = [where.x, where.y].some(value => value <= 0 || value >= 100)
  if (!props.canEdit || isOutside) { selectedId.value = null; return }
  const { type: procedureType, label, unit, start } = productOf(type.value)
  const point = { localId: crypto.randomUUID?.() || `p${Date.now()}${Math.random()}`, procedureType, procedureLabel: label, ...where, quantity: lastQuantity[procedureType] ?? start, unit, product: '', lot: '', note: '' }
  emit('add', point)
  selectedId.value = point.localId
}
const product = computed(() => productOf(selected.value?.procedureType))
const step = computed(() => (selected.value?.unit === 'UI' ? 1 : 0.1))
const text = ref('')
const parse = value => Number(String(value).replace(',', '.'))
const isTextOk = computed(() => parse(text.value) > 0) // vazio ou zero não vale: ao sair do campo, volta a última quantidade
watch(selectedId, () => { text.value = formatQuantity(selected.value?.quantity) }, { flush: 'post' })
function setQuantity(value, isTyping) {
  if (!(value > 0)) return
  const quantity = Math.round(value * 1000) / 1000
  lastQuantity[selected.value.procedureType] = quantity
  emit('change', selectedId.value, { quantity })
  if (!isTyping) text.value = formatQuantity(quantity)
}
function onText(value) { text.value = value; setQuantity(parse(value), true) }
function remove() { emit('remove', selectedId.value); selectedId.value = null }

// ---- Tela cheia ----
const root = ref(null)
const isFull = ref(false)
const canFill = Boolean(document.fullscreenEnabled)
const toggleFull = () => (isFull.value ? document.exitFullscreen() : root.value.requestFullscreen()).catch(() => {}) // o navegador pode recusar: o mapa segue como está
function onFull() { isFull.value = document.fullscreenElement === root.value; zoomTo(1) }
const onKey = ({ key }) => { if (key === 'Escape') selectedId.value = null }
onMounted(() => { document.addEventListener('fullscreenchange', onFull); document.addEventListener('keydown', onKey) })
onBeforeUnmount(() => { document.removeEventListener('fullscreenchange', onFull); document.removeEventListener('keydown', onKey) })
</script>

<template>
  <div ref="root" class="facial-map">
    <div v-if="canEdit || totals.length" class="products" role="group" :aria-label="canEdit ? 'Produto a marcar' : 'Total usado'">
      <component :is="canEdit ? 'button' : 'div'" v-for="item in canEdit ? PRODUCTS : totals" :key="item.type" :type="canEdit ? 'button' : undefined" :class="{ 'is-current': canEdit && item.type === type }" :aria-pressed="canEdit ? item.type === type : undefined" :aria-label="`${item.label} ${amountOf(item)}`" @click="canEdit && (type = item.type)">
        <span>{{ canEdit ? item.tiny : item.short }}</span><b><i :style="{ background: item.color }" />{{ amountOf(item) }}</b>
      </component>
    </div>

    <div ref="stage" class="stage" :class="{ 'can-mark': canEdit, 'is-near': zoom > 1 }" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @wheel="onWheel" @dragstart.prevent>
      <div ref="board" class="board">
        <img :src="faceVariant === 'MALE' ? faceMale : faceFemale" alt="Rosto para marcar os pontos" draggable="false" :style="{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }">
        <button v-for="point in points" :key="point.localId" type="button" class="point" :class="{ 'is-current': point.localId === selectedId }" :data-point="point.localId" :style="place(point)" :aria-label="`${point.procedureLabel}, ${point.region}: ${formatQuantity(point.quantity)} ${point.unit}`" @click="selectedId = point.localId">{{ formatQuantity(point.quantity) }}</button>
      </div>

      <div class="over zoom">
        <AppButton size="sm" variant="outline" aria-label="Aproximar" :disabled="zoom >= MAX" @click="zoomTo(zoom + .5)"><AnimatedIcon name="add" :size="16" /></AppButton>
        <AppButton size="sm" variant="outline" aria-label="Afastar" :disabled="zoom <= 1" @click="zoomTo(zoom - .5)"><AnimatedIcon name="minus" :size="16" /></AppButton>
        <AppButton v-if="canFill" size="sm" variant="outline" class="fill" :aria-label="isFull ? 'Sair da tela cheia' : 'Tela cheia'" @click="toggleFull"><AnimatedIcon :name="isFull ? 'cancel' : 'expand'" :size="16" /></AppButton>
      </div>

    </div>

    <!-- Faixa de baixo: a quantidade do ponto aberto ou, sem ponto aberto, o que a tela quiser mostrar. -->
    <footer>
      <div v-if="selected" :key="selected.localId" class="dose" role="group" :aria-label="`Ponto: ${product.label}`">
        <div class="name">
          <i :style="{ background: product.color }" /><strong>{{ selected.procedureLabel || product.label }}</strong><small>{{ selected.region }}</small>
          <button v-if="canEdit" type="button" class="is-danger" aria-label="Tirar ponto" @click="remove"><AnimatedIcon name="trash" :size="18" /></button>
          <button type="button" aria-label="Fechar" @click="selectedId = null"><AnimatedIcon name="cancel" :size="18" /></button>
        </div>
        <div v-if="canEdit" class="amount">
          <AppButton size="sm" variant="outline" aria-label="Diminuir" :disabled="selected.quantity <= step" @click="setQuantity(selected.quantity - step)"><AnimatedIcon name="minus" :size="16" /></AppButton>
          <FormInput :model-value="text" :input-attrs="{ inputmode: 'decimal', 'aria-label': `Quantidade em ${selected.unit}`, 'aria-invalid': !isTextOk, maxlength: 6, style: { padding: '0 4px', textAlign: 'center', fontWeight: 600, borderColor: isTextOk ? '' : 'var(--ds-border-danger)' } }" @update:model-value="onText" @focusout="text = formatQuantity(selected?.quantity)" />
          <AppButton size="sm" variant="outline" aria-label="Aumentar" @click="setQuantity(selected.quantity + step)"><AnimatedIcon name="add" :size="16" /></AppButton>
          <button v-for="value in QUANTITIES[selected.unit] || QUANTITIES.ml" :key="value" type="button" :class="{ 'is-current': value === selected.quantity }" @click="setQuantity(value)">{{ formatQuantity(value) }}</button>
        </div>
        <p v-else>{{ formatQuantity(selected.quantity) }} {{ selected.unit }}</p>
      </div>
      <slot v-else />
    </footer>
  </div>
</template>

<style scoped>
.facial-map { flex: 1; display: flex; flex-direction: column; min-height: 0; background: var(--ds-surface); }
i { flex: none; width: 10px; height: 10px; border-radius: 50%; }
/* Produtos numa linha só: no celular e na tela cheia, onde a lista do lado não aparece. */
.products { display: none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; box-sizing: border-box; width: 100%; max-width: 560px; margin: 0 auto; padding: var(--ds-space-2) var(--ds-space-2) 0; }
.products > * { display: grid; align-content: center; justify-items: center; gap: 3px; min-width: 0; height: 52px; padding: 0 2px; border: 1px solid transparent; border-radius: var(--ds-radius-control); background: none; font: inherit; font-size: 12px; color: var(--ds-text-muted); }
.products button { cursor: pointer; }
.products b { display: inline-flex; align-items: center; gap: 5px; min-height: 16px; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.products i { width: 8px; height: 8px; }
.amount > button:not(.app-button) { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); background: var(--ds-surface); font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text); cursor: pointer; }
:is(.products button, .amount > button).is-current { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 600; color: var(--azul-principal); }

.stage { position: relative; flex: 1; display: grid; place-items: center; min-height: 300px; overflow: hidden; container-type: size; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.can-mark { cursor: crosshair; }
.is-near { touch-action: none; }
.is-near:not(.can-mark) { cursor: grab; }
.board { position: relative; width: min(100cqw, 100cqh * 2 / 3); aspect-ratio: 2 / 3; }
.board img { display: block; width: 100%; height: 100%; pointer-events: none; }
.point { position: absolute; display: grid; place-items: center; min-width: 22px; height: 22px; padding: 0 5px; border: 2px solid var(--ds-surface); border-radius: 999px; background: var(--point); box-shadow: var(--ds-shadow-sm); font: inherit; font-size: 11px; font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums; color: var(--ds-surface); cursor: pointer; touch-action: none; transform: translate(-50%, -50%); transition: scale .18s var(--ds-ease-out); animation: pop .28s var(--ds-ease-out); }
.point::before { content: ''; position: absolute; inset: -8px; } /* alvo do dedo */
.point.is-current { z-index: 1; scale: 1.25; outline: 2px solid var(--point); }
.point:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
@keyframes pop { from { scale: .3; opacity: 0; } }

.over { position: absolute; z-index: 2; cursor: default; }
.zoom { top: var(--ds-space-3); right: var(--ds-space-3); display: grid; gap: 6px; }
.zoom > * { background: var(--ds-surface); }
.zoom :deep(.app-button.is-disabled) { opacity: 1; color: var(--ds-slate-300); }
.zoom :deep(.app-button), .amount :deep(.app-button) { width: 32px; padding: 0; }

/* Mesma altura com ou sem ponto aberto: o rosto não se mexe. */
footer { display: grid; align-items: center; box-sizing: border-box; min-height: 92px; padding: var(--ds-space-2) var(--ds-space-3); border-top: 1px solid var(--ds-border); }
.dose { display: grid; gap: 4px; min-width: 0; animation: rise .22s var(--ds-ease-out); }
@keyframes rise { from { opacity: 0; translate: 0 8px; } }
.name { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 32px; }
.name strong { flex: none; font-size: var(--ds-font-base); font-weight: 600; }
.name small { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.name button { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: var(--ds-radius-control); background: none; color: var(--ds-text-muted); cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
.name button:hover { background: var(--ds-surface-subtle); }
.name .is-danger { color: var(--ds-red-600); }
:is(.name, .products, .amount) > button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.amount { --ds-control-height: 32px; display: grid; grid-template-columns: auto minmax(48px, 1.6fr) auto repeat(5, minmax(0, 1fr)); gap: 6px; }
.amount :deep(.form-group) { margin: 0; }
.amount > button:not(.app-button) { height: var(--ds-control-height); padding: 0; font-variant-numeric: tabular-nums; }
.dose p { margin: 0; font-size: var(--ds-font-base); font-weight: 600; font-variant-numeric: tabular-nums; }

.facial-map:fullscreen .products { display: grid; }
.facial-map:fullscreen footer { width: 100%; max-width: 560px; margin: 0 auto; }
@container (max-width: 620px) {
  .products { display: grid; }
  .stage { flex: none; height: clamp(360px, 100dvh - 392px - env(safe-area-inset-top) - env(safe-area-inset-bottom), 560px); }
  .fill { display: none; }
}
@media (max-width: 768px) {
  .zoom :deep(.app-button), .amount :deep(.app-button) { width: 40px; }
  .amount { --ds-control-height: 40px; }
  .name button { width: 40px; height: 40px; }
  footer { min-height: 106px; }
}
@media (prefers-reduced-motion: reduce) { .point, .dose { animation: none; } .point { transition: none; } }
</style>
