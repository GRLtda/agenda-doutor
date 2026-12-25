<script setup>
import { ref } from 'vue'
import AppToaster from '@/components/global/AppToaster.vue'
import Sidebar from '@/components/layout/Sidebar.vue'
import ChatWidget from '@/features/chat/components/ChatWidget.vue'
import MenuRail from './MenuRail.vue'
import { model } from './menuIdeas'

// ?menu=0..3 troca os links do topo pela sidebar do sistema.
const models = ['Como está hoje', 'Modelo 1: bolas', 'Modelo 2: azul', 'Modelo 3: compacto']
const collapsed = ref(false)
const open = ref(false)
</script>

<template>
  <div class="preview">
    <nav class="preview__nav">
      <template v-if="model !== null">
        <button type="button" class="preview__menu" @click="open = true">Abrir menu</button>
        <button v-for="(label, key) in models" :key="key" type="button" class="preview__idea" :class="{ 'is-active': model === key }" @click="model = key">{{ label }}</button>
        <button v-if="!model" type="button" class="preview__idea is-desktop" @click="collapsed = !collapsed">{{ collapsed ? 'Abrir' : 'Fechar' }}</button>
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
      <div v-if="model !== null" class="preview__side" :class="[`is-model-${model}`, { 'is-open': open, 'is-collapsed': collapsed }]">
        <MenuRail v-if="model" :look="model" :collapsed="collapsed" @toggle="collapsed = !collapsed" />
        <Sidebar :key="model" class="preview__sidebar" :is-collapsed="collapsed" @close="open = false" />
      </div>
      <main class="preview__main" :class="{ 'is-padded': $route.meta.padded, 'has-side': model !== null }"><RouterView /></main>
    </div>
    <div v-if="model === null" class="lia-launcher-area"><button type="button">Fale com a Lia</button></div>
    <ChatWidget v-if="model === null" />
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
.preview__idea.is-active { border-color: var(--azul-principal); color: var(--azul-principal); font-weight: 600; }
.preview__menu { display: none; }
.preview__body { display: flex; flex: 1; min-height: 0; background: var(--ds-surface); }
.preview__side { display: flex; flex-shrink: 0; min-height: 0; }
.preview__side .preview__sidebar { height: 100%; }
.preview__main { flex: 1; min-width: 0; min-height: 0; overflow: auto; background: var(--ds-surface-subtle); }
.preview__main.has-side { border: 1px solid var(--ds-slate-200); border-radius: 1rem 0 0 0; }
.preview__main.is-padded { padding: 1.5rem; }
@media (min-width: 1025px) {
  .preview__side.is-model-1.is-collapsed .preview__sidebar { display: none; }
  .preview__side.is-model-3.is-collapsed { flex-direction: column; }
  .preview__side.is-model-3.is-collapsed .preview__sidebar { flex: 1; height: auto; min-height: 0; }
}
@media (max-width: 1024px) {
  .preview__main.is-padded { padding: 1.5rem 1rem; }
  .preview__menu { display: block; }
  .is-desktop { display: none; }
  .preview__side { position: fixed; inset: 0; z-index: 5000; display: none; background: var(--ds-surface); }
  .preview__side.is-open { display: flex; }
  .preview__side .preview__sidebar { flex: 1; width: auto; min-width: 0; }
}
</style>
