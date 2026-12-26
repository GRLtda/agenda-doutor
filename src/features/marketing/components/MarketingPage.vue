<script setup>
// Moldura das telas de Mensagens, Modelos, Histórico e Conexão: título, frase, botões e o conteúdo embaixo.
// "narrow" avisa quando só cabe uma coluna; com "isOpen", nesse espaço o topo sai e fica só o item aberto.
import { ref, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
defineProps({ title: { type: String, required: true }, subtitle: { type: String, required: true }, isOpen: Boolean })
const narrow = defineModel('narrow', { type: Boolean, default: false })
const root = ref(null)
const { width } = useElementSize(root)
watch(width, value => { narrow.value = value > 0 && value <= 620 })
</script>

<template>
  <div ref="root" class="marketing-page" :class="{ 'has-open': isOpen }">
    <header class="page-header">
      <div><h1>{{ title }}</h1><p>{{ subtitle }}</p></div>
      <div v-if="$slots.actions" class="header-actions"><slot name="actions" /></div>
    </header>
    <slot />
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.marketing-page)) { background-color: var(--ds-surface); }
.marketing-page { container-type: inline-size; display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
p { margin: 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.header-actions { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); }
@container (max-width: 620px) { .has-open > .page-header, .has-open > :slotted(:is(.overview, .connection-warning)) { display: none; } }
@media (max-width: 768px) {
  .marketing-page { height: auto; }
  .header-actions :deep(.app-button) { height: var(--ds-control-height-md); }
  /* Só o desenho: o nome do botão continua para o leitor de tela. */
  .header-actions :deep(.word) { display: none; }
  .header-actions :deep(.app-button:has(> .word:only-of-type)) { min-width: var(--ds-control-height-md); padding-inline: var(--ds-space-3); }
}
</style>
