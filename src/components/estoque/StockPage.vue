<script setup>
// Moldura das telas de estoque: título, atualizar, botão principal (espaço "actions") e o conteúdo. "isOpen": no celular, o item aberto fica sozinho na tela.
import { ref } from 'vue'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, required: true },
  refresh: { type: Function, required: true }, // devolve false quando não deu certo
  isOpen: Boolean,
})
const toast = useToast()
const arrows = ref(null)
const isRefreshing = ref(false)
async function run() {
  if (isRefreshing.value) return
  isRefreshing.value = true
  const spin = setInterval(() => arrows.value?.play(), 100) // as setas correm até a resposta chegar
  try { if (await props.refresh() === false) toast.error('Não atualizou. Confira sua conexão e tente de novo.') } finally { clearInterval(spin); isRefreshing.value = false }
}
</script>

<template>
  <div class="stock-page" :class="{ 'has-open': isOpen }">
    <header class="page-header">
      <div><h1>{{ title }}</h1><p>{{ subtitle }}</p></div>
      <div class="header-actions">
        <AppButton class="refresh" size="sm" variant="outline" :disabled="isRefreshing" title="Atualizar" aria-label="Atualizar" @click="run"><AnimatedIcon ref="arrows" click-only name="refresh" :size="16" /></AppButton>
        <slot name="actions" />
      </div>
    </header>
    <slot />
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.stock-page)) { background-color: var(--ds-surface); }
.stock-page { container-type: inline-size; display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
p { margin: 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.header-actions { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); }
.refresh { width: var(--ds-control-height-sm); padding: 0; }
.refresh:disabled { opacity: 1; }
/* Uma coisa por vez: com um item aberto, o topo da tela sai. */
@container (max-width: 620px) { .has-open > .page-header, .has-open > :slotted(.overview) { display: none; } }
@media (max-width: 768px) {
  .stock-page { height: auto; }
  .header-actions :slotted(.app-button), .refresh { height: var(--ds-control-height-md); }
  .refresh { width: var(--ds-control-height-md); }
}
</style>
