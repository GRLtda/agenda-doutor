<script setup>
// Título do Calendário: mostra o período e abre um mês para pular direto para um dia.
import { ref } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import CalendarMini from './CalendarMini.vue'

defineProps({ modelValue: { type: Date, required: true }, label: { type: String, required: true } })
const emit = defineEmits(['update:modelValue'])
const open = ref(false)
function choose(date) {
  emit('update:modelValue', date)
  open.value = false
}
</script>

<template>
  <PopoverRoot v-model:open="open">
    <h1><PopoverTrigger class="jump" title="Escolher outro dia"><span :key="label" class="label">{{ label }}</span><ChevronDown :size="20" /></PopoverTrigger></h1>
    <PopoverPortal>
      <!-- O visual fica na caixa interna: a raiz do PopoverContent não recebe o CSS com escopo. -->
      <PopoverContent align="start" :side-offset="8" :collision-padding="12" style="z-index: 1200; outline: none">
        <div class="panel"><CalendarMini :model-value="modelValue" focus @update:model-value="choose" @browse="emit('update:modelValue', $event)" /></div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style scoped>
/* Ao passar o período, o conteúdo novo entra pelo lado para onde se foi (--dir: 1 frente, -1 volta). */
@keyframes calendar-slide { from { opacity: 0; transform: translateX(calc(var(--dir, 0) * 36px)); } }
.label { animation: calendar-slide var(--ds-duration-slow) var(--ds-ease-out); }
@media (prefers-reduced-motion: reduce) { .label { animation: none; } }
h1 { min-width: 0; margin: 0; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.jump { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; margin-left: -8px; padding: 4px 8px; border: 0; border-radius: 10px; background: none; font: inherit; letter-spacing: inherit; text-align: left; white-space: nowrap; color: var(--ds-text); cursor: pointer; }
.jump:hover { background: var(--ds-surface-muted); }
.jump:focus-visible { outline: 2px solid var(--ds-border-focus); }
.jump svg { flex-shrink: 0; color: var(--ds-text-muted); transition: transform var(--ds-duration-base) ease; }
.jump[data-state='open'] svg { transform: rotate(180deg); }
.panel { --day: min(40px, calc((100vw - 58px) / 7)); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); font-family: var(--fonte-principal); color: var(--ds-text); }
</style>
