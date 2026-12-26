<script setup>
// Menu da ficha. No computador fica ao lado, com o ícone que se mexe ao passar o mouse e uma marca que desliza até o item; no celular são só os nomes, que rolam de lado, preso no topo, com um botão que abre todas as partes.
import { computed, nextTick, ref, watch } from 'vue'
import { useMediaQuery, useResizeObserver } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'
const props = defineProps({ tabs: { type: Array, required: true }, counts: { type: Object, default: () => ({}) } }) // tabs: { value, label, icon (nome em animatedIcons.js), group }
const active = defineModel({ type: String, required: true })
const isPhone = useMediaQuery('(max-width: 768px)')
const groups = computed(() => [...new Set(props.tabs.map(tab => tab.group))].map(name => ({ name, tabs: props.tabs.filter(tab => tab.group === name) })))
const isOpen = ref(false)
const bar = ref(null)
// Quando a barra rola, a aba aberta vem para o centro. Os números chegam depois e empurram os nomes.
watch([active, bar, isPhone, () => Object.values(props.counts).join()], async () => {
  await nextTick()
  const box = bar.value
  const tab = box?.querySelector('[aria-current]')
  if (!tab || box.scrollWidth <= box.clientWidth) return
  box.scrollLeft += tab.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - tab.offsetWidth) / 2
}, { flush: 'post', immediate: true })
// Duas marcas deslizam por trás dos nomes: a azul fica no item aberto e a cinza acompanha o mouse.
const mark = ref(null)
const hover = ref(null)
const place = item => (item ? { transform: `translateY(${item.offsetTop}px)`, height: `${item.offsetHeight}px` } : null)
const measure = () => { mark.value = isPhone.value ? null : place(bar.value?.querySelector('[aria-current]')) }
watch([active, isPhone, () => props.tabs], async () => { await nextTick(); measure() }, { immediate: true, flush: 'post' })
useResizeObserver(bar, measure)
const follow = event => { hover.value = isPhone.value ? null : place(event.target.closest('.group button')) || hover.value }
function pick(value) { isOpen.value = false; active.value = value }
</script>

<template>
  <nav class="tabs" aria-label="Partes da ficha">
    <div ref="bar" class="bar" @mouseover="follow" @mouseleave="hover = null">
      <span class="hover" :class="{ 'is-on': hover }" :style="hover" aria-hidden="true" />
      <span v-if="mark" class="mark" :style="mark" aria-hidden="true" />
      <div v-for="group in groups" :key="group.name" class="group" role="group" :aria-label="group.name">
        <button v-for="tab in group.tabs" :key="tab.value" type="button" :aria-current="active === tab.value ? 'page' : undefined" @click="pick(tab.value)"><AnimatedIcon v-if="!isPhone" :name="tab.icon" :size="18" />{{ tab.label }}<small v-if="counts[tab.value]">{{ counts[tab.value] }}</small></button>
      </div>
    </div>
    <button v-if="isPhone" type="button" class="all" aria-label="Ver todas as partes da ficha" aria-haspopup="dialog" @click="isOpen = true"><AnimatedIcon name="grid" :size="18" /></button>
    <!-- No body para ficar por cima da barra de baixo. -->
    <Teleport to="body">
      <BottomSheet v-if="isOpen" title="Ir para" @close="isOpen = false">
        <div v-for="group in groups" :key="group.name" class="part" role="group" :aria-label="group.name">
          <h4>{{ group.name }}</h4>
          <button v-for="tab in group.tabs" :key="tab.value" type="button" :aria-current="active === tab.value ? 'page' : undefined" @click="pick(tab.value)"><AnimatedIcon :name="tab.icon" :size="20" /><span>{{ tab.label }}</span><small v-if="counts[tab.value]">{{ counts[tab.value] }}</small></button>
        </div>
      </BottomSheet>
    </Teleport>
  </nav>
</template>

<style scoped>
.tabs { min-width: 0; font-family: var(--fonte-principal); }
button { border: 0; font: inherit; color: var(--ds-text-secondary); cursor: pointer; }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.bar { position: relative; display: grid; padding: var(--ds-space-2); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); }
.group { display: grid; }
.group + .group { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--ds-border); }
.group button { z-index: 1; display: flex; align-items: center; gap: 10px; width: 100%; height: 34px; padding: 0 12px; background: none; font-size: var(--ds-font-base); text-align: left; white-space: nowrap; transition: color var(--ds-duration-base) ease; }
.group button:hover { color: var(--ds-text); }
.group [aria-current], .group [aria-current]:hover { font-weight: 600; color: var(--azul-principal); }
small { margin-left: auto; font-size: var(--ds-font-xs); font-weight: 500; font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
[aria-current] small { color: inherit; }
.mark, .hover { position: absolute; top: 0; right: var(--ds-space-2); left: var(--ds-space-2); border-radius: 10px; pointer-events: none; }
.mark { background: var(--ds-surface-brand); transition: transform .32s var(--ds-ease-out), height .32s var(--ds-ease-out); }
.hover { background: var(--ds-surface-subtle); opacity: 0; transition: transform .18s var(--ds-ease-out), opacity .18s ease; }
.hover.is-on { opacity: 1; }
@media (min-width: 769px) and (max-height: 810px) {
  .bar { padding: 6px; }
  .mark, .hover { right: 6px; left: 6px; }
  .group button { height: 31px; }
  .group + .group { margin-top: 4px; padding-top: 4px; }
}
@media (min-width: 769px) and (max-height: 640px) { .group button { height: 28px; } }

/* Lista de partes no celular: um cartão por assunto, com a linha separadora começando no nome. */
.part + .part { margin-top: var(--ds-space-4); }
.part h4 { margin: 0 0 6px 14px; font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-muted); }
.part button { position: relative; display: flex; align-items: center; gap: 12px; width: 100%; height: 46px; padding: 0 14px; background: var(--ds-surface-subtle); font-size: var(--ds-font-md); text-align: left; color: var(--ds-text); }
.part button :deep(svg) { flex: none; color: var(--ds-text-secondary); }
.part button:active { background: var(--ds-surface-brand); }
.part button:first-of-type { border-radius: 14px 14px 0 0; }
.part button:last-of-type { border-radius: 0 0 14px 14px; }
.part button:only-of-type { border-radius: 14px; }
.part button + button::before { content: ''; position: absolute; top: 0; right: 0; left: 46px; height: 1px; background: var(--ds-border); }
.part [aria-current], .part [aria-current] :deep(svg) { font-weight: 600; color: var(--azul-principal); }

@media (max-width: 768px) {
  /* Desconta o respiro da área que rola, para nada aparecer por cima da barra. */
  .tabs { position: sticky; z-index: 6; top: -1.5rem; display: flex; gap: var(--ds-space-2); padding: var(--ds-space-2) 0; background: var(--ds-surface); }
  .bar { display: flex; flex: 1; gap: 20px; min-width: 0; padding: 0; overflow-x: auto; border: 0; border-radius: 0; box-shadow: inset 0 -1px var(--ds-border); scrollbar-width: none; }
  .bar::-webkit-scrollbar { display: none; }
  .hover { display: none; }
  .group { display: contents; }
  .group button { flex: 0 0 auto; gap: 6px; width: auto; height: 44px; padding: 0; border-bottom: 2px solid transparent; }
  .group [aria-current] { border-bottom-color: var(--azul-principal); }
  .all { display: grid; flex: 0 0 44px; place-items: center; height: 44px; border-radius: 12px; background: none; }
}
@media (prefers-reduced-motion: reduce) { .group button, .mark, .hover { transition: none; } }
</style>
