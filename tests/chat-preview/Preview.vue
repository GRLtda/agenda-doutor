<script setup>
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppToaster from '@/components/global/AppToaster.vue'
import Sidebar from '@/components/layout/Sidebar.vue'
import ChatWidget from '@/features/chat/components/ChatWidget.vue'

// ?menu=1 troca os links do topo pelo menu do sistema; ?menu=0 já abre minimizado.
const menu = new URLSearchParams(location.search).get('menu')
const route = useRoute()
const collapsed = ref(menu === '0')
const open = ref(false)
watch(() => route.fullPath, () => { open.value = false })
</script>

<template>
  <div class="preview">
    <nav class="preview__nav">
      <template v-if="menu">
        <button type="button" class="preview__menu" @click="open = true">Abrir menu</button>
        <button type="button" class="preview__idea is-desktop" @click="collapsed = !collapsed">{{ collapsed ? 'Abrir menu' : 'Minimizar menu' }}</button>
      </template>
      <template v-else>
        <strong>Prévia do chat</strong>
        <RouterLink to="/marketing/chat">Marketing → Chat</RouterLink>
        <RouterLink to="/marketing/funil">Marketing → Funil</RouterLink>
        <RouterLink to="/marketing/mensagens">Mensagens</RouterLink>
        <RouterLink to="/workflows">Workflows</RouterLink>
        <RouterLink to="/atendimentos">Atendimentos</RouterLink>
        <RouterLink to="/outra">Outra tela (balão)</RouterLink>
      </template>
    </nav>
    <div class="preview__body">
      <Sidebar v-if="menu" class="preview__side" :class="{ 'is-open': open }" :is-collapsed="collapsed" @close="open = false" />
      <main class="preview__main" :class="{ 'is-padded': $route.meta.padded, 'has-side': menu }"><RouterView /></main>
    </div>
    <div v-if="!menu" class="lia-launcher-area"><button type="button">Fale com a Lia</button></div>
    <ChatWidget v-if="!menu" />
    <AppToaster />
  </div>
</template>

<style scoped>
.lia-launcher-area { position: fixed; right: 1.5rem; bottom: 1.5rem; z-index: 3000; }
.lia-launcher-area button { height: 50px; padding: 0 1rem; border: 1px solid var(--ds-border); border-radius: 999px; background: var(--ds-surface); }
.preview { display: flex; flex-direction: column; height: 100dvh; background: var(--ds-surface-subtle); }
.preview__nav { display: flex; overflow-x: auto; white-space: nowrap; gap: 1rem; align-items: center; padding: 0.5rem 1rem; border-bottom: 1px solid var(--ds-border); background: var(--ds-surface); font-size: 0.875rem; }
.preview__nav a { color: var(--azul-principal); }
.preview__idea, .preview__menu { padding: 0.25rem 0.75rem; border: 1px solid var(--ds-border); border-radius: 999px; background: var(--ds-surface); cursor: pointer; }
.preview__menu { display: none; }
.preview__side { height: 100%; }
.preview__body { display: flex; flex: 1; min-height: 0; background: var(--ds-surface); }
.preview__main { flex: 1; min-width: 0; min-height: 0; overflow: auto; background: var(--ds-surface-subtle); }
.preview__main.has-side { border: 1px solid var(--ds-slate-200); border-radius: 1rem 0 0 0; }
.preview__main.is-padded { padding: 1.5rem; }
@media (max-width: 1024px) {
  .preview__main.is-padded { padding: 1.5rem 1rem; }
  .preview__menu { display: block; }
  .is-desktop { display: none; }
  .preview__side { position: fixed; inset: 0; z-index: 5000; display: none; background: var(--ds-surface); }
  .preview__side.is-open { display: flex; }
}
</style>
