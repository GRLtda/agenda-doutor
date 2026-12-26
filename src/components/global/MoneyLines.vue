<script setup>
// Conta linha a linha: nome à esquerda, valor à direita, total em destaque no fim. Vai dentro de um PatientPanel flush.
// Documentação: docs/componentes-compartilhados.md#moneylines
defineProps({ rows: { type: Array, required: true } }) // { key, label, value, isLess?, isTotal? }
</script>

<template>
  <dl>
    <div v-for="row in rows" :key="row.key" :class="{ 'is-less': row.isLess, 'is-total': row.isTotal }"><dt>{{ row.label }}</dt><dd>{{ row.isLess ? '−' : '' }}{{ row.value }}</dd></div>
  </dl>
</template>

<style scoped>
dl, dd { margin: 0; }
dl { padding: var(--ds-space-2) 0; font-size: var(--ds-font-base); }
div { display: flex; align-items: baseline; justify-content: space-between; gap: var(--ds-space-4); padding: 6px var(--ds-space-4); }
dt { min-width: 0; overflow-wrap: anywhere; color: var(--ds-text-muted); }
dd { flex: none; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.is-less dd { color: var(--ds-text-danger); }
.is-total { margin-top: var(--ds-space-2); padding-top: var(--ds-space-3); border-top: 1px solid var(--ds-border); }
.is-total dt { font-weight: 600; color: var(--ds-text); }
.is-total dd { font-size: var(--ds-font-xl); font-weight: 600; letter-spacing: -.01em; }
@media (max-width: 640px) { div { padding-inline: var(--ds-space-3); } }
</style>
