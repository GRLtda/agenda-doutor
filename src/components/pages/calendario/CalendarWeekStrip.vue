<script setup>
// Dias no celular: o escolhido fica sempre no meio. Um toque escolhe outro; arrastar anda pelos dias; as setas pulam a semana.
import { computed, ref } from 'vue'
import { addDays, format, isSameDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

const props = defineProps({ modelValue: { type: Date, required: true }, today: { type: Date, required: true } })
const emit = defineEmits(['update:modelValue'])

// Sete à mostra, com o escolhido no meio, e uma semana de folga para cada lado, que aparece ao arrastar.
const SIDE = 3
const WEEK = 7
const days = computed(() => Array.from({ length: SIDE * 2 + 1 + WEEK * 2 }, (_, i) => addDays(props.modelValue, i - SIDE - WEEK)))
const name = date => format(date, 'EEEEEE', { locale: ptBR })

const view = ref(null)
const offset = ref(0)
const isMoving = ref(false)
const isDragging = ref(false)
let start = null

function down(event) {
  if (isMoving.value) return
  start = { x: event.clientX, id: event.pointerId, at: event.timeStamp }
}
function drag(event) {
  if (!start) return
  const distance = event.clientX - start.x
  if (!isDragging.value && Math.abs(distance) < 8) return
  if (!isDragging.value) view.value.setPointerCapture(start.id)
  isDragging.value = true
  const limit = view.value.clientWidth
  offset.value = Math.max(-limit, Math.min(limit, distance))
}
function up(event) {
  if (isDragging.value) {
    isDragging.value = false
    // Gesto rápido pula a semana; arrastar devagar para no dia que ficou no meio.
    const isFlick = event.type === 'pointerup' && Math.abs(offset.value) > 40 && event.timeStamp - start.at < 250
    const shift = isFlick ? -Math.sign(offset.value) * WEEK : -Math.round(offset.value / (view.value.clientWidth / WEEK))
    if (shift) go(shift)
    else offset.value = 0
  }
  start = null
}
// Termina o movimento e só então troca a data; a faixa volta ao meio sem ninguém perceber.
function go(shift) {
  if (isMoving.value || !shift) return
  isMoving.value = true
  offset.value = (-shift * view.value.clientWidth) / WEEK
  setTimeout(() => {
    isMoving.value = false
    offset.value = 0
    emit('update:modelValue', addDays(props.modelValue, shift))
  }, 240)
}
</script>

<template>
  <div class="strip">
    <button type="button" class="arrow" aria-label="Semana anterior" @click="go(-WEEK)"><ChevronLeft :size="18" /></button>
    <div ref="view" class="view" @pointerdown="down" @pointermove="drag" @pointerup="up" @pointercancel="up">
      <div class="track" :class="{ 'is-moving': isMoving }" :style="{ transform: `translateX(calc(-100% + ${offset}px))` }">
        <button v-for="(date, index) in days" :key="index" type="button" class="day" :tabindex="Math.abs(index - SIDE - WEEK) > SIDE ? -1 : undefined" :class="{ 'is-selected': isSameDay(date, modelValue), 'is-today': isSameDay(date, today) }" :aria-pressed="isSameDay(date, modelValue)" :aria-label="format(date, 'EEEE, d \'de\' MMMM', { locale: ptBR })" @click="go(index - SIDE - WEEK)">
          <small>{{ name(date) }}</small><strong>{{ date.getDate() }}</strong>
        </button>
      </div>
    </div>
    <button type="button" class="arrow" aria-label="Próxima semana" @click="go(WEEK)"><ChevronRight :size="18" /></button>
  </div>
</template>

<style scoped>
.strip { display: grid; grid-template-columns: 28px minmax(0, 1fr) 28px; align-items: center; }
.view { overflow: hidden; touch-action: pan-y; }
.track { display: flex; }
.track.is-moving { transition: transform 240ms var(--ds-ease-out); }
button { border: 0; background: none; font: inherit; color: var(--ds-text); cursor: pointer; -webkit-tap-highlight-color: transparent; }
.arrow { display: grid; place-items: center; height: 48px; padding: 0; color: var(--ds-text-muted); }
.day { display: grid; flex: 0 0 calc(100% / 7); justify-items: center; gap: 1px; padding: 7px 0; border-radius: 12px; user-select: none; }
small { font-size: 11px; text-transform: capitalize; color: var(--ds-text-muted); }
strong { font-size: var(--ds-font-lg); font-weight: 600; line-height: 1.3; font-variant-numeric: tabular-nums; }
.is-today strong { color: var(--azul-principal); }
.is-selected { background: linear-gradient(180deg, var(--ds-blue-500), var(--azul-principal)); }
.is-selected :is(small, strong) { color: var(--branco); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
@media (prefers-reduced-motion: reduce) { .track.is-moving { transition: none; } }
</style>
