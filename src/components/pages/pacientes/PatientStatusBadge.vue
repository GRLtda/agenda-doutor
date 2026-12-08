<script setup>
// Selo de situação usado nas tabelas das abas do paciente (Termos, Anamneses).
// Documentação: docs/detalhes-paciente.md
defineProps({
  // 'success' (concluído), 'warning' (aguardando) ou 'neutral' (encerrado/expirado).
  tone: { type: String, default: 'neutral', validator: (v) => ['success', 'warning', 'neutral'].includes(v) },
  icon: { type: [Object, Function], default: null },
})
</script>

<template>
  <span class="status-badge" :class="`tone-${tone}`">
    <component :is="icon" v-if="icon" :size="12" aria-hidden="true" />
    <slot />
  </span>
</template>

<style scoped>
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 500;
  white-space: nowrap;
}
.tone-success { color: var(--ds-emerald-600); background: var(--ds-emerald-100); }
.tone-warning { color: var(--ds-amber-600); background: var(--ds-amber-100); }
.tone-neutral { color: var(--ds-slate-500); background: var(--ds-slate-100); }
</style>
