<script setup>
// Linha de ligar e desligar: nome e explicação de um lado, chave do outro. A linha toda responde ao toque.
// Documentação: docs/componentes-compartilhados.md#switchrow
import Switch from '@/components/global/Switch.vue'
defineProps({ label: { type: String, required: true }, detail: { type: String, default: '' }, disabled: Boolean })
const on = defineModel({ type: Boolean, required: true })
</script>

<template>
  <div class="switch-row" :class="{ 'is-off': disabled }" @click.self="disabled || (on = !on)">
    <span class="words" @click="disabled || (on = !on)"><strong>{{ label }}</strong><small v-if="detail">{{ detail }}</small></span>
    <slot />
    <Switch v-model="on" :disabled="disabled" :aria-label="label" />
  </div>
</template>

<style scoped>
.switch-row { display: flex; align-items: center; gap: var(--ds-space-4); min-height: 60px; padding: 10px var(--ds-space-4); font-size: var(--ds-font-base); color: var(--ds-text); cursor: pointer; }
.switch-row + .switch-row { border-top: 1px solid var(--ds-border); }
.is-off { cursor: default; }
.words { flex: 1; display: grid; gap: 2px; min-width: 0; }
strong { font-weight: 500; }
small { font-size: var(--ds-font-sm); line-height: 1.4; color: var(--ds-text-muted); }
@media (max-width: 640px) { .switch-row { padding-inline: var(--ds-space-3); } }
</style>
