<script setup>
// Moldura de Configurações. No computador, uma janela com o menu ao lado; no celular, a lista de assuntos e a parte aberta tomam a tela, uma por vez.
// O botão principal de cada parte entra em #tab-actions.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import SettingsMenu from './SettingsMenu.vue'
const props = defineProps({
  tabs: { type: Array, required: true },
  current: { type: Object, default: null },
  isPhone: Boolean,
  isMenu: Boolean, // no celular, mostra a lista de assuntos
  back: { type: String, default: 'Configurações' }, // para onde o voltar leva
  hasLevel: Boolean, // algo aberto por cima da lista da parte: no celular o título da parte sai
})
defineEmits(['close', 'back', 'select'])
const body = ref(null)
watch(() => [props.current?.value, props.isMenu, props.isPhone && props.hasLevel], () => { if (body.value) body.value.scrollTop = 0 }, { flush: 'post' })
// A tela de trás não rola enquanto a janela está aberta.
const roots = [document.body, document.documentElement]
let previous = []
onMounted(() => { previous = roots.map(({ style }) => style.overflow); roots.forEach(({ style }) => { style.overflow = 'hidden' }) })
onBeforeUnmount(() => roots.forEach(({ style }, i) => { style.overflow = previous[i] }))
</script>

<template>
  <Teleport to="body">
    <div class="settings-overlay" :class="{ 'is-phone': isPhone }" @click.self="$emit('close')">
      <section class="settings-window" role="dialog" aria-label="Configurações">
        <aside v-if="!isPhone">
          <h1>Configurações</h1>
          <SettingsMenu :tabs="tabs" :active="current?.value" @select="$emit('select', $event)" />
        </aside>

        <div v-if="isPhone && isMenu" class="content">
          <header class="top">
            <h1>Configurações</h1>
            <button type="button" class="close" aria-label="Fechar configurações" @click="$emit('close')"><AnimatedIcon name="cancel" :size="20" /></button>
          </header>
          <div ref="body" class="body ds-scroll"><SettingsMenu :tabs="tabs" is-phone @select="$emit('select', $event)" /></div>
        </div>

        <div v-else-if="current" class="content" :class="{ 'has-level': hasLevel }">
          <header class="top">
            <button v-if="isPhone" type="button" class="back" @click="$emit('back')"><AnimatedIcon name="back" :size="18" />{{ back }}</button>
            <div v-else class="title"><h2>{{ current.label }}</h2><p>{{ current.description }}</p></div>
            <div id="tab-actions" />
            <button v-if="!isPhone" type="button" class="close" aria-label="Fechar configurações" @click="$emit('close')"><AnimatedIcon name="cancel" :size="18" /></button>
          </header>
          <div ref="body" class="body ds-scroll">
            <div v-if="isPhone && !hasLevel" class="title"><h2>{{ current.label }}</h2><p>{{ current.description }}</p></div>
            <slot />
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.settings-overlay { position: fixed; z-index: 6000; inset: 0; display: grid; place-items: center; padding: var(--ds-space-6); background: color-mix(in srgb, var(--ds-slate-900) 45%, transparent); font-family: var(--fonte-principal); color: var(--ds-text); animation: fade .2s ease-out; }
.settings-window { display: grid; grid-template-columns: 264px minmax(0, 1fr); overflow: hidden; width: min(1160px, 100%); height: min(840px, 100%); border-radius: 20px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); animation: rise .24s var(--ds-ease-out); }
aside { overflow-y: auto; padding: var(--ds-space-5) var(--ds-space-3); border-right: 1px solid var(--ds-border); background: var(--ds-surface-subtle); }
h1, h2, p { margin: 0; }
aside h1 { margin: 2px 0 var(--ds-space-5) 12px; font-size: var(--ds-font-lg); font-weight: 600; letter-spacing: -.01em; }
.content { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.top { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-5) var(--ds-space-6) var(--ds-space-4); }
.title { flex: 1; min-width: 0; }
h2 { font-size: 1.375rem; font-weight: 600; letter-spacing: -.02em; line-height: 1.25; }
.title p { margin-top: 2px; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
#tab-actions { display: flex; flex: none; gap: var(--ds-space-2); }
.close, .back { border: 0; background: none; font: inherit; cursor: pointer; }
.close { display: grid; flex: none; place-items: center; width: 32px; height: 32px; border-radius: var(--ds-radius-control); color: var(--ds-text-muted); }
.close:hover { background: var(--ds-surface-muted); color: var(--ds-text); }
.close:focus-visible, .back:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.body { flex: 1; display: flex; flex-direction: column; min-height: 0; overflow-y: auto; overscroll-behavior: contain; container-type: inline-size; padding: 0 var(--ds-space-6) var(--ds-space-6); }

.settings-overlay.is-phone { display: block; padding: 0; background: var(--ds-surface); animation: none; }
.is-phone .settings-window { grid-template-columns: minmax(0, 1fr); width: 100%; height: 100dvh; border-radius: 0; box-shadow: none; }
.is-phone .content { animation: open .26s var(--ds-ease-out); }
.is-phone .top { justify-content: space-between; min-height: 56px; padding: calc(var(--ds-space-2) + env(safe-area-inset-top, 0px)) var(--ds-space-4) var(--ds-space-2); }
.is-phone h1 { font-size: 1.5rem; font-weight: 600; letter-spacing: -.02em; }
.is-phone .body { padding: 0 var(--ds-space-4) max(var(--ds-space-6), env(safe-area-inset-bottom, 0px)); }
.is-phone .body > .title { flex: none; margin-bottom: var(--ds-space-4); }
.is-phone h2 { font-size: 1.5rem; }
.is-phone .close { width: 40px; height: 40px; margin-right: -8px; color: var(--ds-text-secondary); }
.back { display: flex; align-items: center; gap: 6px; min-height: 40px; padding: 0; font-size: var(--ds-font-base); font-weight: 500; color: var(--azul-principal); }
.is-phone .has-level #tab-actions { display: none; }
@media (max-width: 768px) { #tab-actions :deep(.app-button) { height: var(--ds-control-height-md); } }
@keyframes fade { from { opacity: 0; } }
@keyframes rise { from { opacity: 0; transform: translateY(8px) scale(.985); } }
@keyframes open { from { opacity: 0; transform: translateX(20px); } }
@media (prefers-reduced-motion: reduce) { .settings-overlay, .settings-window, .is-phone .content { animation: none; } }
</style>
