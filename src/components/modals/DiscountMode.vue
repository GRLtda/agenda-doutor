<script setup>
// Desconto em porcentagem ou em reais: os dois lados do mesmo botão, colado ao campo do valor. Usado no orçamento e no procedimento.
defineProps({ percent: Boolean, label: { type: String, default: 'Tipo de desconto' } })
const emit = defineEmits(['change']) // só quando troca de lado
</script>

<template>
  <div class="mode" role="group" :aria-label="label">
    <button type="button" aria-label="Em porcentagem" :aria-pressed="percent" @click="percent || emit('change', 'pct')">%</button>
    <button type="button" aria-label="Em reais" :aria-pressed="!percent" @click="percent && emit('change', 'brl')">R$</button>
  </div>
</template>

<style scoped>
.mode { display: flex; flex-shrink: 0; gap: 4px; height: var(--ds-control-height-lg); padding: 4px; border-radius: var(--ds-radius-control); background: var(--ds-surface-muted); }
button { min-width: 40px; padding: 0 var(--ds-space-2); border: 0; border-radius: calc(var(--ds-radius-control) - 4px); background: none; font: inherit; font-weight: 500; color: var(--ds-text-muted); cursor: pointer; }
button[aria-pressed='true'] { background: var(--ds-surface); box-shadow: var(--ds-shadow-xs); color: var(--ds-text); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
</style>
