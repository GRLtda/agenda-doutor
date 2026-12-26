<script setup>
// Valor em reais com nome em cima e erro embaixo, na mesma medida do FormInput. Documentação: docs/componentes-compartilhados.md#moneyfield
import { useId } from 'vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
defineProps({ label: { type: String, required: true }, hint: { type: String, default: '' }, error: { type: String, default: '' }, required: Boolean })
const value = defineModel({ type: Number, default: 0 })
const id = useId()
</script>

<template>
  <div class="money-field">
    <label :for="id">{{ label }}<span v-if="required" aria-hidden="true">*</span></label>
    <CurrencyInput :id="id" v-model="value" :class="{ 'has-error': error }" inputmode="numeric" autocomplete="off" :aria-invalid="error ? 'true' : undefined" :aria-describedby="error || hint ? `${id}-ajuda` : undefined" />
    <p v-if="error || hint" :id="`${id}-ajuda`" :class="{ 'is-error': error }" :role="error ? 'alert' : undefined">{{ error || hint }}</p>
  </div>
</template>

<style scoped>
.money-field { min-width: 0; font-family: var(--fonte-principal); color: var(--ds-text); }
label { display: block; margin-bottom: 0.5rem; font-size: 0.875rem; font-weight: 500; }
label span { margin-left: 0.5rem; color: var(--ds-text-danger); }
p { margin: 6px 0 0; font-size: var(--ds-font-sm); line-height: 1.4; color: var(--ds-text-muted); }
.is-error { font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-danger); }
</style>
