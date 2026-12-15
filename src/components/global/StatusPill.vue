<script setup>
// Selo de status em pílula (Ativa, Recomendado, Sincronizada...). Sem borda; cor + ponto ou ícone.
// Documentação: docs/componentes-compartilhados.md
defineProps({
  tone: { type: String, default: 'neutral', validator: (v) => ['success', 'warning', 'danger', 'neutral'].includes(v) },
  // Componente lucide opcional; sem ele aparece o ponto colorido.
  icon: { type: [Object, Function], default: null },
})
</script>

<template>
  <span class="status-pill" :class="`is-${tone}`">
    <component :is="icon" v-if="icon" :size="12" aria-hidden="true" />
    <i v-else class="sp-dot" aria-hidden="true"></i>
    <slot />
  </span>
</template>

<style scoped>
.status-pill {
  --sp-bg: var(--ds-surface-muted);
  --sp-text: var(--ds-text-secondary);
  --sp-dot: var(--ds-slate-400);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--ds-radius-full);
  background: var(--sp-bg);
  color: var(--sp-text);
  font-size: var(--ds-font-sm);
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}
.sp-dot { display: block; width: 6px; height: 6px; border-radius: var(--ds-radius-full); background: var(--sp-dot); }
.is-success { --sp-bg: var(--ds-success-bg); --sp-text: var(--ds-success-text); --sp-dot: var(--ds-emerald-500); }
.is-warning { --sp-bg: var(--ds-warning-bg); --sp-text: var(--ds-warning-text); --sp-dot: var(--ds-warning-solid); }
.is-danger { --sp-bg: var(--ds-danger-bg); --sp-text: var(--ds-danger-text); --sp-dot: var(--ds-red-500); }
</style>
