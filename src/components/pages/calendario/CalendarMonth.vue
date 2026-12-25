<script setup>
// Mês do Calendário: a barra colorida de cada dia e os primeiros nomes. Tocar no dia abre o dia.
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { barBackground } from '@/utils/calendarLayout'
defineProps({ days: { type: Array, required: true }, loading: Boolean })
defineEmits(['day', 'open'])
const WEEK = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
// Dois nomes por dia bastam: a barra já conta o resto. Com três, o terceiro cabe no lugar do "mais 1".
const shown = day => day.events.slice(0, day.events.length === 3 ? 3 : 2)
</script>

<template>
  <div class="month" :aria-busy="loading">
    <div class="week"><span v-for="name in WEEK" :key="name">{{ name }}</span></div>
    <div :key="days[0].key" class="days">
      <div v-for="day in days" :key="day.key" class="day" :class="{ 'is-today': day.isToday, 'is-outside': day.isOutside, 'is-closed': day.isClosed }" @click="$emit('day', day.date)">
        <button type="button" class="top" :aria-label="`${day.label}, ${day.count} atendimentos`" @click.stop="$emit('day', day.date)">
          <strong>{{ day.number }}</strong><small v-if="day.count && !loading">{{ day.count }}</small>
        </button>
        <AppSkeleton v-if="loading" height="6px" border-radius="99px" />
        <span v-else-if="day.count" class="bar" aria-hidden="true" :style="{ background: barBackground(day.parts) }" />
        <ul v-if="!loading">
          <li v-for="event in shown(day)" :key="event.id">
            <button type="button" :class="`is-${event.kind}`" :title="`${event.title}, ${event.time}, ${event.statusLabel}`" :style="event.tones" @click.stop="$emit('open', event.source, $event.currentTarget)">{{ event.title }}</button>
          </li>
          <li v-if="day.events.length > shown(day).length" class="rest">mais {{ day.events.length - shown(day).length }}</li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Ao passar o período, o conteúdo novo entra pelo lado para onde se foi (--dir: 1 frente, -1 volta). */
@keyframes calendar-slide { from { opacity: 0; transform: translateX(calc(var(--dir, 0) * 36px)); } }
.days { animation: calendar-slide var(--ds-duration-slow) var(--ds-ease-out); }
.month { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.week, .days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.week span { padding: var(--ds-space-2) 10px 10px; font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.days { flex: 1; grid-auto-rows: minmax(112px, 1fr); }
/* Número, total, barra e nomes na mesma margem. */
.day { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 10px; border-radius: 12px; background: var(--ds-surface); cursor: pointer; transition: box-shadow var(--ds-duration-base) ease; }
.day:hover { box-shadow: 0 0 0 1px var(--ds-border-control-hover); }
button { font: inherit; border: 0; background: none; cursor: pointer; color: inherit; }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; border-radius: 6px; }
.top { display: flex; align-items: center; justify-content: space-between; height: 24px; padding: 0; }
.top strong { font-size: var(--ds-font-md); font-weight: 600; line-height: 24px; font-variant-numeric: tabular-nums; }
.top small { font-size: var(--ds-font-xs); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.is-today .top strong { min-width: 28px; border-radius: 8px; background: linear-gradient(180deg, var(--ds-blue-500), var(--azul-principal)); text-align: center; color: var(--branco); }
.is-outside { background: none; }
.is-outside .top strong { font-weight: 400; color: var(--ds-text-subtle); }
.is-outside > :not(.top) { opacity: .5; }
.is-closed { background: var(--ds-surface-muted); }
.bar { flex-shrink: 0; height: 6px; margin-bottom: 4px; border-radius: 99px; }
ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; margin: 0; padding: 0; list-style: none; }
li button { display: block; width: 100%; overflow: hidden; padding: 0 0 0 9px; font-size: var(--ds-font-xs); line-height: 1.35; text-align: left; text-overflow: ellipsis; white-space: nowrap; background: linear-gradient(var(--status-color), var(--status-color)) 0 50% / 3px 11px no-repeat; }
li button:hover { color: var(--azul-principal); }
li .is-done { color: var(--ds-text-secondary); }
.rest { padding-left: 9px; font-size: var(--ds-font-xs); line-height: 1.35; color: var(--ds-text-muted); }

@media (prefers-reduced-motion: reduce) { .days { animation: none; } }
@media (max-width: 768px) {
  .month { padding: 6px; border-radius: 16px 16px 0 0; }
  .week, .days { gap: 4px; }
  .week span { padding: var(--ds-space-2) 0; text-align: center; }
  .days { grid-auto-rows: minmax(64px, 1fr); }
  .day { align-items: stretch; padding: 6px; }
  .top { justify-content: center; }
  .top small, .bar { display: none; }
  /* No lugar da barra, os nomes em etiquetas na cor da situação. */
  .day { gap: 4px; padding: 4px 3px; }
  li button { padding: 1px 4px; border-radius: 5px; background: var(--status-fill); font-size: 10.5px; font-weight: 600; text-overflow: clip; color: var(--status-text); }
  .rest { padding: 0; font-size: 10.5px; text-align: center; }
}
</style>
