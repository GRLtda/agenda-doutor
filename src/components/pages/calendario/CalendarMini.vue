<script setup>
// Mês pequeno para escolher um dia. Fica no painel do Calendário e dentro do título (CalendarJump).
import { computed, ref, watch } from 'vue'
import { addMonths } from 'date-fns'
import { CalendarDate, getLocalTimeZone } from '@internationalized/date'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import {
  CalendarCell, CalendarCellTrigger, CalendarGrid, CalendarGridBody, CalendarGridHead, CalendarGridRow, CalendarHeadCell, CalendarHeader,
  CalendarHeading, CalendarNext, CalendarPrev, CalendarRoot,
} from 'reka-ui'

const props = defineProps({ modelValue: { type: Date, required: true }, week: Boolean, focus: Boolean, free: Boolean, blank: Boolean, min: { type: Date, default: undefined } }) // min: dias antes dele ficam apagados. free: as setas só mudam o mês à vista; o dia escolhido fica. blank: nenhum dia escolhido ainda
// `browse`: trocou de mês pelas setas; o Calendário vai junto.
const emit = defineEmits(['update:modelValue', 'browse'])
const value = computed(() => new CalendarDate(props.modelValue.getFullYear(), props.modelValue.getMonth() + 1, props.modelValue.getDate()))
const firstDay = computed(() => props.min && new CalendarDate(props.min.getFullYear(), props.min.getMonth() + 1, props.min.getDate()))
const months = date => date.year * 12 + date.month
const direction = ref(0)
watch(value, (date, before) => { direction.value = Math.sign(months(date) - months(before)) }, { flush: 'sync' })
function browse(date) {
  if (props.free) return
  const difference = months(date) - months(value.value)
  if (difference) emit('browse', addMonths(props.modelValue, difference))
}
const monday = computed(() => value.value.subtract({ days: (props.modelValue.getDay() + 6) % 7 }))
const inWeek = date => props.week && date.compare(monday.value) >= 0 && date.compare(monday.value) < 7
const choose = date => date && emit('update:modelValue', date.toDate(getLocalTimeZone()))
</script>

<template>
  <CalendarRoot v-slot="{ grid, weekDays }" :model-value="blank ? undefined : value" :min-value="firstDay" :default-placeholder="value" :placeholder="free ? undefined : value" :style="{ '--dir': direction }" :initial-focus="focus" locale="pt-BR" :week-starts-on="1" weekday-format="short" :fixed-weeks="focus" prevent-deselect @update:placeholder="browse" @update:model-value="choose">
    <CalendarHeader class="top">
      <CalendarPrev class="nav" aria-label="Mês anterior"><ChevronLeft :size="18" /></CalendarPrev>
      <CalendarHeading class="heading" />
      <CalendarNext class="nav" aria-label="Próximo mês"><ChevronRight :size="18" /></CalendarNext>
    </CalendarHeader>
    <CalendarGrid v-for="page in grid" :key="page.value.toString()" class="table">
      <CalendarGridHead><CalendarGridRow><CalendarHeadCell v-for="day in weekDays" :key="day" class="weekday">{{ day.replace('.', '') }}</CalendarHeadCell></CalendarGridRow></CalendarGridHead>
      <CalendarGridBody>
        <CalendarGridRow v-for="(week, index) in page.rows" :key="index">
          <CalendarCell v-for="date in week" :key="date.toString()" :date="date" class="cell"><CalendarCellTrigger class="day" :class="{ 'in-week': inWeek(date) }" :day="date" :month="page.value" /></CalendarCell>
        </CalendarGridRow>
      </CalendarGridBody>
    </CalendarGrid>
  </CalendarRoot>
</template>

<style scoped>
/* Ao passar o período, o conteúdo novo entra pelo lado para onde se foi (--dir: 1 frente, -1 volta). */
@keyframes calendar-slide { from { opacity: 0; transform: translateX(calc(var(--dir, 0) * 36px)); } }
.top { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--ds-space-2); }
.heading { font-size: var(--ds-font-md); font-weight: 600; }
.heading::first-letter { text-transform: uppercase; }
.nav { display: grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-sm); background: var(--ds-surface); color: var(--ds-text-secondary); cursor: pointer; }
.nav:hover { background: var(--ds-surface-muted); }
.nav:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.table { animation: calendar-slide var(--ds-duration-slow) var(--ds-ease-out); border-collapse: separate; border-spacing: 0 2px; }
.weekday { width: var(--day); height: 28px; padding: 0; font-size: var(--ds-font-xs); font-weight: 500; text-align: center; color: var(--ds-text-muted); }
.cell { padding: 0; }
.day { display: grid; place-items: center; width: var(--day); height: var(--day-height, 36px); border-radius: var(--ds-radius-control); font-size: var(--ds-font-base); font-variant-numeric: tabular-nums; cursor: pointer; user-select: none; }
.day:hover { background: var(--ds-surface-muted); }
.day:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.day[data-outside-view] { color: var(--ds-text-subtle); }
.day[data-disabled] { color: var(--ds-text-subtle); text-decoration: line-through; cursor: not-allowed; }
.day[data-today] { font-weight: 600; color: var(--azul-principal); }
/* A semana aberta ganha uma faixa; o dia escolhido, o azul da marca. */
.in-week { border-radius: 0; background: color-mix(in srgb, var(--azul-principal) 8%, transparent); }
.cell:first-child .in-week { border-radius: var(--ds-radius-control) 0 0 var(--ds-radius-control); }
.cell:last-child .in-week { border-radius: 0 var(--ds-radius-control) var(--ds-radius-control) 0; }
.day[data-selected] { border-radius: var(--ds-radius-control); background: var(--azul-principal); font-weight: 600; color: var(--branco); }
@media (max-width: 768px) { .nav { width: 40px; height: 40px; } }
@media (prefers-reduced-motion: reduce) { .table { animation: none; } }
</style>
