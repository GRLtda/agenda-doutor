<script setup lang="ts">
/**
 * Balão azul que aponta para um elemento da tela e apresenta uma novidade.
 * Só o visual e a posição; para anunciar uma função, use o catálogo de avisos
 * (docs/avisos-funcionalidades.md). O alvo é `[data-notice-anchor="<anchor>"]`.
 * Sem o alvo visível na tela, o balão não aparece.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { Component, CSSProperties } from 'vue'
import { X } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'

const props = withDefaults(defineProps<{
  anchor: string
  title: string
  text: string
  icon: Component
  actionLabel?: string
  dismissLabel?: string
  /** Lado preferido. Sem espaço à direita, o balão vai para baixo do alvo. */
  placement?: 'right' | 'bottom'
}>(), { actionLabel: '', dismissLabel: 'Entendi', placement: 'right' })

const emit = defineEmits<{ action: []; dismiss: [] }>()

const WIDTH = 356
const GAP = 12
const MARGIN = 12
const ARROW = 14

const titleId = useId()
const isPlaced = ref(false)
const side = ref<'right' | 'bottom' | 'top'>('right')
const boxStyle = ref<CSSProperties>({})
const arrowStyle = ref<CSSProperties>({})
let observer: ResizeObserver | null = null

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

// O mesmo alvo pode existir em dois lugares (menu do topo e barra do celular): vale o que está à vista.
function findTarget(): HTMLElement | undefined {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-notice-anchor="${props.anchor}"]`)]
  return all.find((element) => element.getBoundingClientRect().width > 0) ?? all[0]
}

function place(): void {
  const target = findTarget()
  const rect = target?.getBoundingClientRect()
  if (!rect || !rect.width || !rect.height || rect.right <= 0 || rect.left >= window.innerWidth) {
    isPlaced.value = false
    return
  }
  const width = Math.min(WIDTH, window.innerWidth - MARGIN * 2)
  side.value = props.placement === 'right' && rect.right + GAP + width + MARGIN <= window.innerWidth ? 'right' : rect.top > window.innerHeight / 2 ? 'top' : 'bottom'
  if (side.value === 'right') {
    const center = rect.top + rect.height / 2
    const top = Math.max(MARGIN, center - 36)
    boxStyle.value = { left: `${rect.right + GAP}px`, top: `${top}px`, width: `${width}px` }
    arrowStyle.value = { left: `${-ARROW / 2 + 1}px`, top: `${Math.max(ARROW, center - top - ARROW / 2)}px` }
  } else {
    const center = rect.left + rect.width / 2
    const left = clamp(center - 36, MARGIN, window.innerWidth - width - MARGIN)
    const edge = side.value === 'top' ? 'bottom' : 'top'
    boxStyle.value = { left: `${left}px`, [edge]: `${side.value === 'top' ? window.innerHeight - rect.top + GAP : rect.bottom + GAP}px`, width: `${width}px` }
    arrowStyle.value = { [edge]: `${-ARROW / 2 + 1}px`, left: `${clamp(center - left - ARROW / 2, ARROW, width - ARROW * 2)}px` }
  }
  isPlaced.value = true
}

function follow(): void {
  observer?.disconnect()
  const target = findTarget()
  if (observer) {
    // O alvo muda ao recolher o menu; o conteúdo, quando uma faixa de aviso empurra a página.
    if (target) observer.observe(target)
    const main = document.querySelector('main')
    if (main) observer.observe(main)
  }
  place()
}

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') observer = new ResizeObserver(place)
  window.addEventListener('resize', place)
  void nextTick(follow)
})
watch(() => [props.anchor, props.placement], () => { void nextTick(follow) })
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', place)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="ds-pop" appear>
      <section v-if="isPlaced" class="feature-balloon" :class="`is-${side}`" :style="boxStyle" :aria-labelledby="titleId">
        <span class="fb-arrow" :style="arrowStyle" aria-hidden="true"></span>
        <header class="fb-head">
          <span class="fb-icon" aria-hidden="true"><component :is="icon" :size="20" /></span>
          <h2 :id="titleId">{{ title }}</h2>
          <button type="button" class="fb-close" aria-label="Fechar aviso" @click="emit('dismiss')"><X :size="18" /></button>
        </header>
        <p>{{ text }}</p>
        <div class="fb-actions">
          <AppButton v-if="actionLabel" variant="inverse" @click="emit('action')">{{ actionLabel }}</AppButton>
          <AppButton variant="inverse-ghost" @click="emit('dismiss')">{{ dismissLabel }}</AppButton>
        </div>
      </section>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Acima da página e abaixo de menus, drawers e modais (a partir de 1000). */
.feature-balloon {
  position: fixed;
  z-index: 900;
  box-sizing: border-box;
  padding: 1.125rem;
  border-radius: var(--ds-radius-lg);
  background: var(--azul-principal);
  color: var(--branco);
  box-shadow: 0 18px 40px color-mix(in srgb, var(--ds-brand-700) 28%, transparent);
  font-family: var(--fonte-principal);
}
.fb-arrow { position: absolute; width: 14px; height: 14px; border-radius: 2px; background: var(--azul-principal); transform: rotate(45deg); }
.fb-head { display: flex; align-items: center; gap: 0.75rem; }
.fb-icon {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: var(--ds-radius-control);
  background: color-mix(in srgb, var(--branco) 18%, transparent);
}
.fb-head h2 { flex: 1; min-width: 0; margin: 0; color: inherit; font-size: var(--ds-font-lg); font-weight: 600; line-height: 1.3; text-wrap: balance; }
.fb-close {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  align-self: flex-start;
  margin: -0.65rem -0.65rem -0.65rem -0.25rem;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: var(--ds-radius-sm);
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.fb-close:hover { background: color-mix(in srgb, var(--branco) 14%, transparent); }
.fb-close:focus-visible { outline: 2px solid var(--branco); outline-offset: -4px; }
.feature-balloon p { margin: 0.75rem 0 0; color: var(--ds-brand-75); font-size: var(--ds-font-base); line-height: 1.5; }
.fb-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1rem; }

/* No celular o balão é mais compacto para não esconder a tela. */
@media (max-width: 768px) {
  .feature-balloon { padding: 0.75rem 0.875rem; }
  .fb-head { gap: 0.5rem; }
  .fb-icon { width: 28px; height: 28px; }
  .fb-icon :deep(svg) { width: 16px; height: 16px; }
  .fb-head h2 { font-size: var(--ds-font-base); }
  .feature-balloon p { margin-top: 0.375rem; font-size: 0.8125rem; line-height: 1.4; }
  .fb-actions { margin-top: 0.625rem; }
}
</style>
