<script setup>
// Linha de item dentro de um SecurityCard (chave de acesso, dispositivo confiável...). Sem borda.
defineProps({
  icon: { type: [Object, Function], required: true },
  title: { type: String, default: '' },
  meta: { type: String, default: '' },
})
</script>

<template>
  <div class="sec-row">
    <component :is="icon" :size="20" class="sr-icon" aria-hidden="true" />
    <div class="sr-info">
      <slot>
        <strong class="sr-title">{{ title }}</strong>
        <span v-if="meta" class="sr-meta">{{ meta }}</span>
      </slot>
    </div>
    <slot name="badge" />
    <div v-if="$slots.actions" class="sr-actions"><slot name="actions" /></div>
  </div>
</template>

<style scoped>
.sec-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  flex-wrap: wrap;
  padding: 10px 10px 10px 16px;
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.sr-icon { flex: none; color: var(--ds-text-muted); }
.sr-info { display: flex; flex: 1 1 220px; flex-direction: column; gap: 2px; min-width: 0; }
.sr-title { color: var(--ds-text); font-size: var(--ds-font-base); font-weight: 600; line-height: 1.4; }
.sr-meta { color: var(--ds-text-muted); font-size: var(--ds-font-sm); line-height: 1.5; }
.sr-actions { display: flex; align-items: center; gap: 2px; }
@media (max-width: 768px) {
  .sec-row { padding: 12px; }
  .sr-info { flex-basis: calc(100% - 32px); }
  .sr-actions { width: 100%; justify-content: flex-end; }
  .sr-actions :deep(.app-button) { min-height: 44px; }
}
</style>
