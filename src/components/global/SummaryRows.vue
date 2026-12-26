<script setup>
// Rótulo de um lado e valor do outro, alinhados: o resumo do que vai acontecer ou os dados de um registro.
// O espaço com o nome da linha troca o valor por outra coisa. Documentação: docs/componentes-compartilhados.md#summaryrows
defineProps({ rows: { type: Array, required: true } }) // { key, label, value }; sem valor, a linha não aparece
</script>

<template>
  <dl>
    <div v-for="row in rows.filter(({ value }) => value)" :key="row.key"><dt>{{ row.label }}</dt><dd><slot :name="row.key" :row="row">{{ row.value }}</slot></dd></div>
  </dl>
</template>

<style scoped>
dl, dd { margin: 0; }
dl { font-size: var(--ds-font-base); color: var(--ds-text); }
div { display: grid; grid-template-columns: 120px minmax(0, 1fr); align-items: baseline; gap: var(--ds-space-3); padding: 11px var(--ds-space-4); }
div + div { border-top: 1px solid var(--ds-border); }
dt { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dd { overflow-wrap: anywhere; font-variant-numeric: tabular-nums; line-height: 1.45; white-space: pre-line; }
@media (max-width: 400px) { div { grid-template-columns: 104px minmax(0, 1fr); gap: var(--ds-space-2); padding-inline: var(--ds-space-3); } }
</style>
