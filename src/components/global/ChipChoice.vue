<script setup>
// Poucas opções curtas lado a lado, uma escolhida: forma de pagamento, modelo pronto, alcance. Documentação: docs/componentes-compartilhados.md#chipchoice
defineProps({
  modelValue: { type: [String, Number], default: '' },
  options: { type: Array, required: true }, // { value, label, disabled?, title? }
  label: { type: String, required: true }, // lido pelo leitor de tela
  disabled: Boolean,
})
// Avisa também quando tocam na já escolhida: um modelo pronto pode ser aplicado de novo.
const emit = defineEmits(['update:modelValue'])
</script>

<template>
  <div class="chip-choice" role="radiogroup" :aria-label="label">
    <button v-for="option in options" :key="option.value" type="button" role="radio" :aria-checked="modelValue === option.value" :disabled="disabled || option.disabled" :title="option.title" @click="emit('update:modelValue', option.value)">{{ option.label }}</button>
  </div>
</template>

<style scoped>
.chip-choice { display: flex; flex-wrap: wrap; gap: 6px; }
button { min-height: var(--ds-control-height-md); padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); font: inherit; font-size: var(--ds-font-base); color: var(--ds-text-secondary); cursor: pointer; transition: border-color var(--ds-duration-base) ease, background-color var(--ds-duration-base) ease; }
button:hover:not(:disabled) { border-color: var(--ds-border-control-hover); }
button[aria-checked='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
button:disabled { cursor: not-allowed; opacity: .55; }
@media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
