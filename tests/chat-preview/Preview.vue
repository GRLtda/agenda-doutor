<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppToaster from '@/components/global/AppToaster.vue'
import Sidebar from '@/components/layout/Sidebar.vue'
import ChatWidget from '@/features/chat/components/ChatWidget.vue'
import MenuRail from './MenuRail.vue'
import { area, isCrmPath, version } from './menuIdeas'

// ?menu=a|b|c|hoje troca os links do topo pela sidebar do sistema.
const versions = [['hoje', 'Como está hoje'], ['a', 'Versão A: ícones'], ['b', 'Versão B: some'], ['c', 'Versão C: ícones com nome']]
const route = useRoute()
const collapsed = ref(false)
const open = ref(false)
// Versão B minimizada: o menu aparece por cima da tela enquanto o mouse está nele ou na faixa.
const peek = ref(false)
let timer
function showPeek() { clearTimeout(timer); peek.value = collapsed.value && version.value === 'b' }
function hidePeek() {
  clearTimeout(timer)
  timer = setTimeout(() => { peek.value = false; area.value = isCrmPath(route.path) ? 'crm' : 'clinica' }, 200)
}
function toggle() { collapsed.value = !collapsed.value; peek.value = false }
const onKey = event => { if (event.key === 'Escape') hidePeek() }
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => { clearTimeout(timer); document.removeEventListener('keydown', onKey) })
watch([() => route.path, version], () => { peek.value = false })
</script>

<template>
  <div class="preview">
    <nav class="preview__nav">
      <template v-if="version">
        <button type="button" class="preview__menu" @click="open = true">Abrir menu</button>
        <button v-for="[key, label] in versions" :key="key" type="button" class="preview__idea" :class="{ 'is-active': version === key }" @click="version = key">{{ label }}</button>
        <button v-if="version === 'hoje'" type="button" class="preview__idea is-desktop" @click="toggle">{{ collapsed ? 'Abrir' : 'Fechar' }}</button>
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
      <div v-if="version" class="preview__side" :class="[`is-${version}`, { 'is-open': open, 'is-collapsed': collapsed, 'is-peek': peek }]" @mouseenter="peek && showPeek()" @mouseleave="hidePeek">
        <MenuRail v-if="version !== 'hoje'" :collapsed="collapsed" :hover="collapsed && version === 'b'" :key="version" @peek="showPeek" @toggle="toggle" />
        <Sidebar :key="version" class="preview__sidebar" :is-collapsed="collapsed && version !== 'b'" @close="open = false" />
      </div>
      <main class="preview__main" :class="{ 'is-padded': $route.meta.padded, 'has-side': version }"><RouterView /></main>
    </div>
    <div v-if="!version" class="lia-launcher-area"><button type="button">Fale com a Lia</button></div>
    <ChatWidget v-if="!version" />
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
  /* B: o menu inteiro sai do lugar e volta por cima da tela. */
  .preview__side { position: relative; z-index: 10; }
  .is-b.is-collapsed .preview__sidebar { position: absolute; top: 0; bottom: 0; left: 60px; border-radius: 0 1rem 1rem 0; visibility: hidden; opacity: 0; transform: translateX(-12px); box-shadow: var(--ds-shadow-lg); transition: opacity 0.16s ease, transform 0.16s ease, visibility 0.16s; }
  .is-b.is-collapsed.is-peek .preview__sidebar { visibility: visible; opacity: 1; transform: none; }
  /* C: ícone com o nome embaixo. */
  .is-c.is-collapsed .preview__sidebar { width: 104px; }
  .is-c.is-collapsed .preview__sidebar :deep(*) { scrollbar-width: none; }
  .is-c.is-collapsed .preview__sidebar :deep(.sidebar-branding) { justify-content: center; }
  .is-c.is-collapsed .preview__sidebar :deep(.nav-link) { flex-direction: column; gap: 0.2rem; padding: 0.5rem 0.125rem; }
  .is-c.is-collapsed .preview__sidebar :deep(.nav-text) { display: block !important; flex-grow: 0; width: auto; font-size: 0.6875rem; line-height: 1.2; opacity: 1; }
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
