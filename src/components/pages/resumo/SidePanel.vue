<script setup>
// Bloco da coluna ao lado da agenda: título no painel cinza e um cartão branco que preenche a altura.
defineProps({ title: { type: String, required: true } })
</script>

<template>
  <section class="side-panel">
    <header><h2>{{ title }}</h2><slot name="tools" /></header>
    <div class="card"><slot /></div>
  </section>
</template>

<style scoped>
.side-panel { display: flex; flex-direction: column; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); min-height: 40px; padding: 0 var(--ds-space-2) var(--ds-space-2); }
h2 { font-size: var(--ds-font-base); font-weight: 600; color: var(--ds-text); }
.card { display: flex; flex: 1; flex-direction: column; overflow: hidden; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
</style>
