<script setup>
// Dia e horário lado a lado: o mês à esquerda, os horários livres à direita e a duração embaixo.
// Quem usa decide os horários oferecidos (times, endTimes) e mostra os avisos no espaço. Documentação: docs/calendario.md#escolher-dia-e-horario
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import CalendarMini from '@/components/pages/calendario/CalendarMini.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'

const props = defineProps({
  times: { type: Array, required: true }, // { value: '14:00', label }
  endTimes: { type: Array, required: true },
  empty: { type: String, default: 'Sem horários neste dia.' },
  checking: Boolean,
  error: Boolean,
})
const date = defineModel('date', { type: Date, required: true })
const start = defineModel('start', { type: String, default: null })
const end = defineModel('end', { type: String, default: null })

const minutes = time => { const [hour, minute] = time.split(':').map(Number); return hour * 60 + minute }
const lengthLabel = total => (total < 60 ? `${total} min` : `${Math.floor(total / 60)}h${total % 60 ? String(total % 60).padStart(2, '0') : ''}`)
const parts = computed(() => [['Manhã', 0, 12], ['Tarde', 12, 18], ['Noite', 18, 24]]
  .map(([label, from, to]) => ({ label, times: props.times.filter(({ value }) => parseInt(value) >= from && parseInt(value) < to) }))
  .filter(({ times }) => times.length))
const lengths = computed(() => (start.value ? props.endTimes.map(({ value }) => ({ value, length: minutes(value) - minutes(start.value) })).filter(({ length }) => [30, 45, 60, 90].includes(length)) : []))
const ends = computed(() => props.endTimes.map(({ value }) => ({ value, label: start.value ? `${value} (${lengthLabel(minutes(value) - minutes(start.value))})` : value })))
const dayText = computed(() => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date.value))

// O horário marcado fica à vista na lista, sem mexer na rolagem da janela.
const list = ref(null)
async function reveal() {
  await nextTick()
  const chosen = list.value?.querySelector('[aria-pressed="true"]')
  const top = chosen?.offsetTop - list.value?.scrollTop
  if (chosen && (top < 0 || top > list.value.clientHeight - chosen.offsetHeight)) list.value.scrollTop = chosen.offsetTop - list.value.clientHeight / 2 + chosen.offsetHeight / 2
}
onMounted(reveal)
watch([date, start], reveal)
</script>

<template>
  <div class="when" :class="{ 'has-error': error }">
    <div class="month"><CalendarMini v-model="date" free class="calendar" /></div>
    <div class="hours">
      <p class="day-name" aria-live="polite">{{ dayText }}</p>
      <div v-if="times.length" ref="list" class="list ds-scroll" role="group" aria-label="Começa às">
        <div v-for="part in parts" :key="part.label" role="group" :aria-label="part.label">
          <span>{{ part.label }}</span>
          <div class="times"><button v-for="time in part.times" :key="time.value" type="button" :aria-pressed="start === time.value" @click="start = time.value">{{ time.value }}</button></div>
        </div>
      </div>
      <p v-else class="none">{{ empty }}</p>
    </div>
    <div v-if="times.length" class="length">
      <div role="group" aria-label="Duração" class="lengths">
        <button v-for="option in lengths" :key="option.value" type="button" :aria-pressed="end === option.value" @click="end = option.value">{{ lengthLabel(option.length) }}</button>
      </div>
      <StyledSelect v-model="end" class="end" :options="ends" prefix="Até" aria-label="Termina às" placeholder="--:--" :disabled="!start" :error="error" />
    </div>
    <p class="checking" role="status"><template v-if="checking">Conferindo se o horário está livre…</template></p>
  </div>
</template>

<style scoped>
.when { display: grid; grid-template-columns: 266px minmax(0, 1fr); gap: 0 var(--ds-space-4); font-size: var(--ds-font-base); color: var(--ds-text); }
.month { container-type: inline-size; padding: var(--ds-space-3) 0 var(--ds-space-3) var(--ds-space-3); }
.calendar { --day: calc(100cqw / 7); }
.hours { display: flex; flex-direction: column; min-width: 0; padding: var(--ds-space-3) 0 0; border-left: 1px solid var(--ds-border); }
.day-name { margin: 0; padding: 6px var(--ds-space-3) var(--ds-space-2); font-weight: 600; }
.day-name::first-letter { text-transform: uppercase; }
.list { position: relative; overflow-y: auto; overscroll-behavior: contain; flex: 1 1 0; min-height: 200px; padding: 0 var(--ds-space-3) var(--ds-space-3); }
.list span { display: block; margin: var(--ds-space-2) 0 6px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.times { display: grid; grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); gap: 6px; }
.none { display: grid; flex: 1; place-items: center; margin: 0; padding: var(--ds-space-4); text-align: center; line-height: 1.5; color: var(--ds-text-muted); }
button { height: var(--ds-control-height-sm); padding: 0 var(--ds-space-2); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); font: inherit; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--ds-text-secondary); cursor: pointer; transition: border-color var(--ds-duration-base) ease, background-color var(--ds-duration-base) ease, color var(--ds-duration-base) ease; }
button:hover { border-color: var(--ds-border-control-hover); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
button[aria-pressed='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 600; color: var(--azul-principal); }
.has-error button[aria-pressed='true'] { border-color: var(--ds-border-danger); }
.length { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); grid-column: 1 / -1; padding: var(--ds-space-3); border-top: 1px solid var(--ds-border); }
.lengths { display: flex; flex-wrap: wrap; gap: 6px; }
.lengths button { height: var(--ds-control-height); padding: 0 var(--ds-space-3); }
.end { flex: 0 0 196px; }
.checking { grid-column: 1 / -1; margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.checking:not(:empty) { padding: 0 var(--ds-space-3) var(--ds-space-3); }
@media (max-width: 640px) {
  .when { grid-template-columns: minmax(0, 1fr); }
  .month { padding: var(--ds-space-3); }
  .calendar { --day-height: 40px; }
  .hours { border: 0; border-top: 1px solid var(--ds-border); }
  .list { flex: none; max-height: 220px; min-height: 0; }
  .times { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--ds-space-2); }
  button { height: var(--ds-control-height); }
  .length { flex-direction: column; align-items: stretch; }
  .lengths { display: grid; grid-template-columns: repeat(auto-fit, minmax(56px, 1fr)); }
  .lengths button { padding: 0; }
  .end { flex: none; }
}
@media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
