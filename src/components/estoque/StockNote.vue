<script setup>
// Recado no lugar da lista: vazio, erro ou busca sem resultado. O espaço padrão recebe um botão.
defineProps({ title: { type: String, required: true }, text: { type: String, default: '' }, framed: Boolean }) // framed: com moldura, quando toma a tela
</script>

<template>
  <div class="stock-note" :class="{ framed }"><div><strong>{{ title }}</strong><p v-if="text">{{ text }}</p><slot /></div></div>
</template>

<style scoped>
.stock-note { display: grid; flex: 1; }
.stock-note > div { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-8, 2rem) var(--ds-space-4); text-align: center; }
strong { font-size: var(--ds-font-base); font-weight: 600; }
p { max-width: 360px; margin: 0; text-wrap: balance; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
.framed { flex: none; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.framed > div { min-height: 260px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
</style>
