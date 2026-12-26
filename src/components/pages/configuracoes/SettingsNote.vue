<script setup>
// Recado no lugar da lista: vazio, erro ou busca sem resultado. O botão entra no espaço padrão.
defineProps({ title: { type: String, required: true }, text: { type: String, default: '' }, isError: Boolean })
</script>

<template>
  <div class="settings-note" :role="isError ? 'alert' : undefined"><strong>{{ title }}</strong><p v-if="text">{{ text }}</p><slot /></div>
</template>

<style scoped>
.settings-note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); min-height: 240px; padding: var(--ds-space-8) var(--ds-space-4); text-align: center; font-size: var(--ds-font-base); }
strong { font-weight: 600; }
p { max-width: 360px; margin: 0; line-height: 1.5; text-wrap: balance; color: var(--ds-text-muted); }
</style>
