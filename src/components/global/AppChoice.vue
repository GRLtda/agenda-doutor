<script setup>
// Poucas opções à vista, num toque, no lugar de uma caixa de seleção. Setas do teclado trocam a escolha.
import { useId } from 'vue'
const props = defineProps({ label: { type: String, required: true }, options: { type: Array, required: true }, required: Boolean, clearable: Boolean, error: { type: String, default: '' } }) // options: { value, label }
const selected = defineModel({ type: String, default: '' })
const id = useId()
// Escolha opcional: tocar de novo desmarca.
function press(event, value) { if (props.clearable && selected.value === value) { event.preventDefault(); selected.value = '' } }
</script>

<template>
  <fieldset :aria-describedby="error ? `${id}-erro` : undefined">
    <legend>{{ label }} <b v-if="required" aria-hidden="true">*</b></legend>
    <div class="options" :class="{ 'has-error': error }">
      <label v-for="option in options" :key="option.value" :class="{ 'is-on': selected === option.value }">
        <input v-model="selected" type="radio" :name="id" :value="option.value" @click="press($event, option.value)" />{{ option.label }}
      </label>
    </div>
    <span v-if="error" :id="`${id}-erro`" class="error">{{ error }}</span>
  </fieldset>
</template>

<style scoped>
fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
legend { margin-bottom: 0.5rem; padding: 0; font-size: 0.875rem; font-weight: 500; }
legend b { font-weight: inherit; color: var(--ds-red-500); }
.options { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); }
label { position: relative; display: inline-flex; align-items: center; height: var(--ds-control-height); padding: 0 var(--ds-space-4); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-surface); font-size: var(--ds-font-base); color: var(--ds-text-secondary); cursor: pointer; transition: border-color var(--ds-duration-base) ease, background-color var(--ds-duration-base) ease, color var(--ds-duration-base) ease; }
label:hover { border-color: var(--ds-border-control-hover); }
.is-on, .is-on:hover { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
label:has(:focus-visible) { box-shadow: var(--ds-ring); }
.has-error label { border-color: var(--ds-border-danger); }
input { position: absolute; width: 1px; height: 1px; margin: 0; opacity: 0; }
.error { display: block; margin-top: 0.375rem; font-size: 0.75rem; font-weight: 500; color: var(--ds-border-danger); }
@media (prefers-reduced-motion: reduce) { label { transition: none; } }
</style>
