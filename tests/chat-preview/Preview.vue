<script setup>
import AppToaster from '@/components/global/AppToaster.vue'
import ChatWidget from '@/features/chat/components/ChatWidget.vue'
</script>

<template>
  <div class="preview">
    <nav class="preview__nav">
      <strong>Prévia do chat</strong>
      <RouterLink to="/marketing/chat">Marketing → Chat</RouterLink>
      <RouterLink to="/marketing/funil">Marketing → Funil</RouterLink>
      <RouterLink to="/marketing/mensagens">Mensagens</RouterLink>
      <RouterLink to="/workflows">Workflows</RouterLink>
      <RouterLink to="/atendimentos">Atendimentos</RouterLink>
      <RouterLink to="/outra">Outra tela (balão)</RouterLink>
    </nav>
    <main class="preview__main" :class="{ 'is-padded': $route.meta.padded }"><RouterView /></main>
    <div class="lia-launcher-area"><button type="button">Fale com a Lia</button></div>
    <ChatWidget />
    <AppToaster />
  </div>
</template>

<style scoped>
.lia-launcher-area { position: fixed; right: 1.5rem; bottom: 1.5rem; z-index: 3000; }
.lia-launcher-area button { height: 50px; padding: 0 1rem; border: 1px solid var(--ds-border); border-radius: 999px; background: var(--ds-surface); }
.preview { display: flex; flex-direction: column; height: 100dvh; background: var(--ds-surface-subtle); }
.preview__nav { display: flex; overflow-x: auto; white-space: nowrap; gap: 1rem; align-items: center; padding: 0.5rem 1rem; border-bottom: 1px solid var(--ds-border); background: var(--ds-surface); font-size: 0.875rem; }
.preview__nav a { color: var(--azul-principal); }
.preview__main.is-padded { padding: 1.5rem; }
@media (max-width: 1024px) { .preview__main.is-padded { padding: 1.5rem 1rem; } }
.preview__main { flex: 1; min-height: 0; overflow: auto; }
</style>
