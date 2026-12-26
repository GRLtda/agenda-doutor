<script setup>
/**
 * Período em um mês só, com texto curto ("Hoje, 25 de dez"). Uso interno: as telas usam
 * <AppDateRangePicker compact>. Documentação: docs/Design System/controles.md
 */
import { computed, onMounted, ref } from 'vue'
import { CalendarDays, ChevronDown } from 'lucide-vue-next'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import AppPeriodMonth from './AppPeriodMonth.vue'
import { periodLabel } from '@/utils/periodLabel'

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

function choose(value) {
  emit('update:modelValue', value)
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
            <AppPeriodMonth :model-value="modelValue" @update:model-value="choose" />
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
@media (max-width: 768px) {
  .period-calendar__trigger { width: 100%; }
  .period-calendar__chevron { margin-left: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .period-calendar__panel { animation: none; }
  .period-calendar__chevron { transition: none; }
}
</style>
