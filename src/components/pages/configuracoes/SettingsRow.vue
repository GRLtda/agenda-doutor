<script setup>
// Linha de Configurações: nome (e explicação curta) de um lado, valor ou controle do outro. "field" é campo de digitar: no estreito, desce para baixo do nome.
defineProps({ label: { type: String, required: true }, hint: { type: String, default: '' }, required: Boolean, field: Boolean })
</script>

<template>
  <div class="settings-row" :class="{ 'is-field': field }">
    <div class="name"><strong>{{ label }}<b v-if="required" aria-hidden="true"> *</b></strong><small v-if="hint">{{ hint }}</small></div>
    <div class="control"><slot /></div>
  </div>
</template>

<style scoped>
.settings-row { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-6); min-height: 64px; padding: 10px var(--ds-space-4); font-size: var(--ds-font-base); }
.settings-row + .settings-row { border-top: 1px solid var(--ds-border); }
.name { flex: 1; min-width: 0; }
strong { display: block; font-weight: 500; }
b { font-weight: 500; color: var(--ds-red-500); }
small { display: block; max-width: 420px; margin-top: 2px; font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-muted); }
.control { flex: none; max-width: 100%; }
.control :deep(.form-group) { margin: 0; }
.is-field .control { width: min(320px, 50%); }
@container (max-width: 620px) {
  .is-field { flex-direction: column; align-items: stretch; gap: var(--ds-space-2); padding-block: var(--ds-space-3); }
  .is-field .control { width: 100%; }
}
</style>
