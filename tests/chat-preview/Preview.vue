<script setup>
import AppToaster from '@/components/global/AppToaster.vue'
import ChatWidget from '@/features/chat/components/ChatWidget.vue'
</script>

<template>
  <div class="preview">
    <nav class="preview__nav">
      <strong>Prévia do chat</strong>
      <RouterLink to="/marketing/chat">Marketing → Chat</RouterLink>
      <RouterLink to="/marketing/chat/depuracao">Depuração (use ?papel=dono)</RouterLink>
      <RouterLink to="/outra">Outra tela (balão)</RouterLink>
    </nav>
    <main class="preview__main"><RouterView /></main>
    <ChatWidget />
    <AppToaster />
  </div>
</template>

<style scoped>
.preview { display: flex; flex-direction: column; height: 100dvh; background: var(--ds-surface-subtle); }
.preview__nav { display: flex; gap: 1rem; align-items: center; padding: 0.5rem 1rem; border-bottom: 1px solid var(--ds-border); background: var(--ds-surface); font-size: 0.875rem; }
.preview__nav a { color: var(--azul-principal); }
.preview__main { flex: 1; min-height: 0; overflow: auto; }
</style>
