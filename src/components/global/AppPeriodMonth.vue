<script setup>
/**
 * Um mês para escolher do primeiro ao último dia. Uso interno: AppPeriodCalendar (botão com calendário) e
 * filtros que mostram o mês direto. Emite só com os dois dias escolhidos. Documentação: docs/Design System/controles.md
 */
import { computed, ref, watch } from 'vue'
import { CalendarDate, getLocalTimeZone } from '@internationalized/date'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import {
  RangeCalendarCell, RangeCalendarCellTrigger, RangeCalendarGrid, RangeCalendarGridBody, RangeCalendarGridHead, RangeCalendarGridRow,
  RangeCalendarHeadCell, RangeCalendarHeader, RangeCalendarHeading, RangeCalendarNext, RangeCalendarPrev, RangeCalendarRoot,
} from 'reka-ui'
import { toDate } from '@/utils/periodLabel'

const props = defineProps({ modelValue: { type: Array, default: null } })
const emit = defineEmits(['update:modelValue'])

const toDay = value => { const date = toDate(value); return date ? new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) : undefined }
const fromProps = () => ({ start: toDay(props.modelValue?.[0]), end: toDay(props.modelValue?.[1] || props.modelValue?.[0]) })
const range = ref(fromProps())
watch(() => props.modelValue, () => { range.value = fromProps() })
const isChoosingEnd = computed(() => Boolean(range.value?.start && !range.value?.end))

function choose(value) {
  range.value = value
  if (!value?.start || !value?.end) return
  emit('update:modelValue', [value.start.toDate(getLocalTimeZone()), value.end.toDate(getLocalTimeZone())])
}
</script>

<template>
  <div class="period-month">
    <RangeCalendarRoot v-slot="{ grid, weekDays }" :model-value="range" locale="pt-BR" :week-starts-on="0" weekday-format="short" fixed-weeks initial-focus prevent-deselect @update:model-value="choose">
      <RangeCalendarHeader class="period-calendar__head">
        <RangeCalendarPrev class="period-calendar__nav" aria-label="Mês anterior"><ChevronLeft :size="18" /></RangeCalendarPrev>
        <RangeCalendarHeading class="period-calendar__title" />
        <RangeCalendarNext class="period-calendar__nav" aria-label="Próximo mês"><ChevronRight :size="18" /></RangeCalendarNext>
      </RangeCalendarHeader>
      <RangeCalendarGrid v-for="month in grid" :key="month.value.toString()" class="period-calendar__grid">
        <RangeCalendarGridHead>
          <RangeCalendarGridRow>
            <RangeCalendarHeadCell v-for="day in weekDays" :key="day" class="period-calendar__weekday">{{ day.replace('.', '') }}</RangeCalendarHeadCell>
          </RangeCalendarGridRow>
        </RangeCalendarGridHead>
        <RangeCalendarGridBody>
          <RangeCalendarGridRow v-for="(week, index) in month.rows" :key="index">
            <RangeCalendarCell v-for="date in week" :key="date.toString()" :date="date" class="period-calendar__cell">
              <RangeCalendarCellTrigger class="period-calendar__day" :day="date" :month="month.value" />
            </RangeCalendarCell>
          </RangeCalendarGridRow>
        </RangeCalendarGridBody>
      </RangeCalendarGrid>
    </RangeCalendarRoot>
    <p class="period-calendar__hint" aria-live="polite">{{ isChoosingEnd ? 'Escolha o último dia, ou repita o mesmo.' : 'Escolha o primeiro dia.' }}</p>
  </div>
</template>

<style scoped>
/* 40px, ou o que couber em sete colunas no celular estreito (margens, respiro e borda somam 58px). */
.period-month { --period-day-width: min(40px, calc((100vw - 58px) / 7)); color: var(--ds-text); font-family: var(--fonte-principal); }
.period-calendar__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--ds-space-3); }
.period-calendar__title { font-size: var(--ds-font-md); font-weight: 600; }
.period-calendar__title::first-letter { text-transform: uppercase; }
.period-calendar__nav {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-sm);
  background: var(--ds-surface);
  color: var(--ds-text-secondary);
  cursor: pointer;
}
.period-calendar__nav:hover { background: var(--ds-surface-muted); }
.period-calendar__nav:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.period-calendar__grid { border-collapse: separate; border-spacing: 0 var(--ds-space-1); }
.period-calendar__weekday { width: var(--period-day-width); height: 28px; padding: 0; font-size: var(--ds-font-xs); font-weight: 500; text-align: center; color: var(--ds-text-muted); }
.period-calendar__cell { padding: 0; }
.period-calendar__day {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--period-day-width);
  height: 36px;
  border-radius: var(--ds-radius-control);
  font-size: var(--ds-font-base);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  user-select: none;
}
.period-calendar__day:hover { background: var(--ds-surface-muted); }
.period-calendar__day:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.period-calendar__day[data-outside-view] { color: var(--ds-text-subtle); }
.period-calendar__day[data-today]::after {
  content: '';
  position: absolute;
  bottom: 4px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--azul-principal);
}
/* Miolo do período: faixa clara contínua. Pontas: azul da marca. */
.period-calendar__day:is([data-selected], [data-highlighted]) { border-radius: 0; background: var(--ds-brand-75); color: var(--ds-brand-700); }
.period-calendar__day:is([data-selection-start], [data-selection-end], [data-highlighted-start], [data-highlighted-end]) { background: var(--azul-principal); color: var(--branco); font-weight: 600; }
.period-calendar__day:is([data-selection-start], [data-highlighted-start]) { border-radius: var(--ds-radius-control) 0 0 var(--ds-radius-control); }
.period-calendar__day:is([data-selection-end], [data-highlighted-end]) { border-radius: 0 var(--ds-radius-control) var(--ds-radius-control) 0; }
.period-calendar__day:is([data-selection-start][data-selection-end], [data-selection-start]:not([data-highlighted]):not([data-selected]), [data-highlighted-start][data-highlighted-end]) { border-radius: var(--ds-radius-control); }
.period-calendar__day:is([data-selection-start], [data-selection-end])::after { background: var(--branco); }
.period-calendar__hint { margin: var(--ds-space-2) 0 0; padding-top: var(--ds-space-3); border-top: 1px solid var(--ds-border-subtle); font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
</style>
