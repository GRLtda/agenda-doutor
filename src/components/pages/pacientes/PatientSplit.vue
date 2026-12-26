<script setup>
// Duas colunas das abas da ficha: a lista de um lado e o item aberto do outro. Em espaço estreito, abre um por vez.
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
const props = defineProps({ isOpen: Boolean, isSingle: Boolean, back: { type: String, required: true } }) // isOpen: em espaço estreito, mostra o item no lugar da lista. isSingle: só a lista, na largura toda
const emit = defineEmits(['back'])
const root = ref(null)
/** Volta ao começo do bloco quando a pessoa já tinha descido a tela. */
function toTop() { if (root.value?.getBoundingClientRect().top < 0) root.value.scrollIntoView({ block: 'start' }) }
// Um por vez: o item abre no começo da tela e, ao voltar, a lista está onde a pessoa deixou.
// O item aberto conta como uma tela: o voltar do aparelho (gesto ou botão) fecha ele em vez de sair da aba.
let left = 0
let hasEntry = false
function onPop() { if (hasEntry) { hasEntry = false; emit('back') } }
onMounted(() => window.addEventListener('popstate', onPop))
onBeforeUnmount(() => window.removeEventListener('popstate', onPop))
const goBack = () => (hasEntry ? window.history.back() : emit('back'))
watch(() => props.isOpen, async isOpen => {
  const page = root.value?.closest('.main-content')
  if (!page || root.value.clientWidth > 620) return
  if (isOpen) {
    left = page.scrollTop
    window.history.pushState(window.history.state, '')
    hasEntry = true
  } else if (hasEntry) { // fechou por outro caminho, como excluir
    hasEntry = false
    window.history.back()
  }
  await nextTick()
  page.scrollTop = isOpen ? 0 : left
})
defineExpose({ toTop })
</script>

<template>
  <div ref="root" class="patient-split" :class="{ 'is-open': isOpen, 'is-single': isSingle }">
    <div class="columns">
      <div class="list"><slot name="list" /></div>
      <div class="detail">
        <button type="button" class="back" @click="goBack"><AnimatedIcon name="back" :size="16" />{{ back }}</button>
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.patient-split { flex: 1; min-width: 0; scroll-margin-top: 64px; container-type: inline-size; }
.columns { display: grid; grid-template-columns: minmax(250px, var(--split-list, 320px)) minmax(0, 1fr); gap: var(--ds-space-4); height: 100%; }
.is-single .columns { grid-template-columns: minmax(0, 1fr); }
.is-single .detail { display: none; }
.list, .detail { display: flex; flex-direction: column; min-width: 0; min-height: 420px; }
.detail > :deep(.panel) { flex: 1; }
/* A lista rola dentro do bloco: a tela continua terminando na mesma linha do menu. */
.list > :deep(.panel) { flex: 1 1 0; min-height: 0; }
.is-single .list > :deep(.panel) { flex: none; }
.list :deep(.card) { overflow-y: auto; overscroll-behavior: contain; }
.back { display: none; align-items: center; align-self: flex-start; gap: 6px; min-height: 40px; padding: 0; border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.back:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
@container (max-width: 620px) {
  .columns { grid-template-columns: minmax(0, 1fr); height: auto; }
  .patient-split:not(.is-open) .detail, .is-open .list { display: none; }
  .list, .detail { min-height: 0; }
  .list > :deep(.panel) { flex: none; }
  /* Desconta o respiro da área que rola, igual às abas. */
  .back { position: sticky; z-index: 6; top: -1.5rem; display: flex; align-self: stretch; min-height: 48px; background: var(--ds-surface); }
  .is-open .detail { animation: open .28s var(--ds-ease-out); }
}
@keyframes open { from { opacity: 0; transform: translateX(28px); } }
@media (prefers-reduced-motion: reduce) { .is-open .detail { animation: none !important; }
}
</style>
