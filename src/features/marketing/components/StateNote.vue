<script setup>
// Aviso no meio de um bloco: vazio, erro ou busca sem resultado. O botão entra no espaço padrão.
defineProps({ title: { type: String, required: true }, text: { type: String, default: '' } })
</script>

<template>
  <div class="state-note"><strong>{{ title }}</strong><p v-if="text">{{ text }}</p><slot /></div>
</template>

<style scoped>
.state-note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); min-height: 240px; padding: var(--ds-space-8) var(--ds-space-4); text-align: center; }
strong { font-size: var(--ds-font-base); font-weight: 600; }
p { max-width: 360px; margin: 0; text-wrap: balance; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
</style>
