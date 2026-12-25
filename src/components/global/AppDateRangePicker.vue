<script setup>
import { computed, onMounted, ref, useId } from 'vue'
import VueDatePicker from '@vuepic/vue-datepicker'
import '@vuepic/vue-datepicker/dist/main.css'
import { CalendarDays, X } from 'lucide-vue-next'
import AppPeriodCalendar from './AppPeriodCalendar.vue'

const props = defineProps({
  modelValue: { type: Array, default: null },
  label: { type: String, default: '' },
  clearable: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  error: { type: String, default: '' },
  // Texto quando não há período (lista sem filtro de data). O seletor nunca fica em branco.
  emptyLabel: { type: String, default: 'Todo o período' },
  // Botão de 40px com texto curto ("Hoje, 25 de dez") e calendário de um mês (docs/Design System/controles.md).
  compact: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])
const errorId = useId()
const root = ref(null)
const dropdownTarget = ref('body')
onMounted(() => { dropdownTarget.value = root.value?.closest('dialog') || 'body' })

// Aceita Date ou texto/timestamp (ex.: '2026-12-01'): um valor válido nunca pode aparecer vazio.
function toDate(value) {
  if (value instanceof Date) return value
  if (typeof value === 'string' || typeof value === 'number') {
    const isDateOnly = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    return new Date(isDateOnly ? `${value}T00:00:00` : value)
  }
  return null
}

function formatDate(value) {
  const date = toDate(value)
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('pt-BR') : ''
}

const startText = computed(() => formatDate(props.modelValue?.[0]))
const endText = computed(() => formatDate(props.modelValue?.[1]))
const hasPeriod = computed(() => !!(startText.value || endText.value))

function updateRange(value) {
  if (!value) {
    if (props.clearable) emit('update:modelValue', null)
    return
  }
  if (value[0] && value[1]) emit('update:modelValue', value)
}
</script>

<template>
  <div ref="root" class="app-date-range">
    <span v-if="label" class="range-label">{{ label }}</span>
    <div class="range-controls">
      <AppPeriodCalendar
        v-if="compact"
        :model-value="modelValue"
        :label="label"
        :empty-label="emptyLabel"
        :disabled="disabled"
        @update:model-value="updateRange"
      />
      <VueDatePicker
        v-else
        :model-value="modelValue"
        :range="{ partialRange: false }"
        multi-calendars
        :enable-time-picker="false"
        locale="pt-BR"
        format="dd/MM/yyyy"
        auto-apply
        :teleport="dropdownTarget"
        :z-index="12000"
        :clearable="false"
        :disabled="disabled"
        @update:model-value="updateRange"
      >
        <template #trigger>
          <button
            class="period-trigger ds-control"
            :class="{ 'has-error': error }"
            type="button"
            :disabled="disabled"
            :aria-label="label || 'Selecionar período'"
            :aria-invalid="!!error"
            :aria-describedby="error ? errorId : undefined"
          >
            <CalendarDays :size="15" />
            <span v-if="hasPeriod" class="period-trigger__text">
              <strong>{{ startText || 'Início' }}</strong>
              <span>até</span>
              <strong>{{ endText || 'Fim' }}</strong>
            </span>
            <span v-else class="period-trigger__text period-trigger__text--all">
              <strong>{{ emptyLabel }}</strong>
            </span>
          </button>
        </template>
      </VueDatePicker>
      <button
        v-if="clearable && modelValue?.[0]"
        type="button"
        class="clear-period"
        aria-label="Limpar período"
        :disabled="disabled"
        @click="updateRange(null)"
      >
        <X :size="16" />
      </button>
    </div>
    <p v-if="error" :id="errorId" class="range-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.app-date-range {
  min-width: 0;
}
.range-label {
  display: block;
  font-weight: 500;
  font-size: 0.875rem;
  margin-bottom: 0.5rem;
  color: var(--ds-slate-700);
}
.range-controls {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.range-controls :deep(.dp__main) {
  width: auto;
}
.period-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 0.55rem;
  min-width: 246px;
  padding: 0 var(--ds-control-padding-x);
  text-align: left;
  font-family: var(--fonte-principal);
  font-size: 0.86rem;
  font-weight: 500;
  cursor: pointer;
  /* Borda, fundo, raio, altura, hover, foco, erro e desabilitado: .ds-control (controls.css). */
}
.clear-period:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: 2px;
}
.clear-period:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.period-trigger__text {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 0.42rem;
  min-width: 0;
  white-space: nowrap;
}
.period-trigger__text strong {
  font-weight: 600;
}
.period-trigger__text span {
  color: var(--ds-slate-400);
  font-size: 0.78rem;
  font-weight: 500;
}
.clear-period {
  border: none;
  background: transparent;
  color: var(--ds-slate-500);
  padding: 0.5rem;
  cursor: pointer;
  display: flex;
}
.range-error {
  color: var(--ds-text-danger);
  font-size: 0.8rem;
  margin: 0.35rem 0 0;
}
@media (max-width: 640px) {
  .app-date-range,
  .range-controls :deep(.dp__main),
  .range-controls > .period-calendar,
  .period-trigger {
    width: 100%;
    min-width: 0;
  }
  .period-trigger__text {
    width: 100%;
    justify-content: space-between;
  }
}
</style>
