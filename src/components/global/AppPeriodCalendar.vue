<script setup>
/**
 * Período em um mês só, com texto curto ("Hoje, 25 de dez"). Uso interno: as telas usam
 * <AppDateRangePicker compact>. Documentação: docs/Design System/controles.md
 */
import { computed, onMounted, ref, watch } from 'vue'
import { CalendarDate, getLocalTimeZone } from '@internationalized/date'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import {
  PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger, RangeCalendarCell, RangeCalendarCellTrigger,
  RangeCalendarGrid, RangeCalendarGridBody, RangeCalendarGridHead, RangeCalendarGridRow, RangeCalendarHeadCell,
  RangeCalendarHeader, RangeCalendarHeading, RangeCalendarNext, RangeCalendarPrev, RangeCalendarRoot,
} from 'reka-ui'
import { periodLabel, toDate } from '@/utils/periodLabel'

const props = defineProps({
  modelValue: { type: Array, default: null },
  label: { type: String, default: '' },
  emptyLabel: { type: String, default: 'Todo o período' },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

const root = ref(null)
const target = ref('body')
onMounted(() => { target.value = root.value?.closest('dialog') || 'body' })

const open = ref(false)
const text = computed(() => periodLabel(props.modelValue) || props.emptyLabel)

const toDay = value => { const date = toDate(value); return date ? new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) : undefined }
const fromProps = () => ({ start: toDay(props.modelValue?.[0]), end: toDay(props.modelValue?.[1] || props.modelValue?.[0]) })
const range = ref(fromProps())
// Fechar no meio da escolha descarta o primeiro dia: ao reabrir aparece o período em uso.
watch([() => props.modelValue, open], () => { range.value = fromProps() })
const isChoosingEnd = computed(() => Boolean(range.value?.start && !range.value?.end))

function choose(value) {
  range.value = value
  if (!value?.start || !value?.end) return
  emit('update:modelValue', [value.start.toDate(getLocalTimeZone()), value.end.toDate(getLocalTimeZone())])
  open.value = false
}
</script>

<template>
  <div ref="root" class="period-calendar">
    <PopoverRoot v-model:open="open">
      <PopoverTrigger class="period-calendar__trigger ds-control" :disabled="disabled" :aria-label="`${label || 'Período'}: ${text}`">
        <CalendarDays :size="16" />
        <span>{{ text }}</span>
        <ChevronDown :size="16" class="period-calendar__chevron" />
      </PopoverTrigger>
      <PopoverPortal :to="target">
        <!-- O visual fica na caixa interna: a raiz do PopoverContent não recebe o CSS com escopo. -->
        <PopoverContent align="end" :side-offset="8" :collision-padding="12" style="z-index: 12000; outline: none">
          <div class="period-calendar__panel">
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
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>

<style scoped>
.period-calendar { min-width: 0; }
.period-calendar__trigger {
  --ds-control-height: var(--ds-control-height-md);
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-2);
  padding: 0 var(--ds-space-3);
  font-size: var(--ds-font-base);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.period-calendar__trigger svg { flex-shrink: 0; color: var(--ds-text-muted); }
.period-calendar__chevron { transition: transform var(--ds-duration-base) ease; }
.period-calendar__trigger[data-state='open'] .period-calendar__chevron { transform: rotate(180deg); }

.period-calendar__panel {
  /* 40px, ou o que couber em sete colunas no celular estreito (margens, respiro e borda somam 58px). */
  --period-day-width: min(40px, calc((100vw - 58px) / 7));
  padding: var(--ds-space-4);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface);
  box-shadow: var(--ds-shadow-xl);
  color: var(--ds-text);
  font-family: var(--fonte-principal);
  animation: period-calendar-in var(--ds-duration-fast) var(--ds-ease-out);
}
@keyframes period-calendar-in { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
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

@media (max-width: 768px) {
  .period-calendar__trigger { width: 100%; }
  .period-calendar__chevron { margin-left: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .period-calendar__panel { animation: none; }
  .period-calendar__chevron { transition: none; }
}
</style>
