<script setup>
// Bloco padrão de Pacientes: moldura clara com título e um cartão branco dentro. Botões do bloco entram em "actions".
defineProps({ title: { type: String, required: true }, hint: { type: String, default: '' }, flush: Boolean }) // flush: lista encostada nas bordas
</script>

<template>
  <section class="panel">
    <header><div><h2>{{ title }}</h2><small v-if="hint">{{ hint }}</small></div><slot name="actions" /></header>
    <div class="card" :class="{ flush }"><slot /></div>
  </section>
</template>

<style scoped>
.panel { display: flex; flex-direction: column; min-width: 0; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); font-family: var(--fonte-principal); color: var(--ds-text); }
header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); min-height: 44px; padding: 0 var(--ds-space-2) var(--ds-space-1); }
header > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px var(--ds-space-2); min-width: 0; }
h2 { font-size: var(--ds-font-base); font-weight: 600; }
small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.card { flex: 1; min-width: 0; padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.card.flush { display: flex; flex-direction: column; overflow: hidden; padding: 0; }
.card :deep(.fields) { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ds-space-4); }
.card :deep(.fields .wide) { grid-column: 1 / -1; }
.card :deep(.form-group) { margin-bottom: 0; }
/* No celular sai a moldura: fica só o título e o cartão. */
@media (max-width: 768px) {
  .panel { padding: 0; background: none; }
  .panel :deep(.app-button.size-sm) { height: var(--ds-control-height-md); } /* alvo do dedo */
  header { padding: 0 var(--ds-space-1) var(--ds-space-2); }
}
@media (max-width: 640px) {
  .card { padding: var(--ds-space-3); }
  .card :deep(.fields) { grid-template-columns: minmax(0, 1fr); }
}
</style>
