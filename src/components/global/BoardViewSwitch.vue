<script setup>
// Troca entre quadro e lista: dois ícones, da altura dos botões ao lado. Usado em Atendimentos (md) e no Funil (sm).
import { LayoutGrid, List } from 'lucide-vue-next'
defineProps({ size: { type: String, default: 'md', validator: value => ['sm', 'md'].includes(value) } }) // no celular é sempre 40px
const view = defineModel({ type: String, required: true }) // 'kanban' | 'list'
const OPTIONS = [{ key: 'kanban', icon: LayoutGrid, label: 'Ver em quadro' }, { key: 'list', icon: List, label: 'Ver em lista' }]
</script>

<template>
  <div class="view-switcher" :class="`is-${size}`" role="group" aria-label="Forma de ver">
    <button v-for="{ key, icon, label } in OPTIONS" :key="key" type="button" class="view-btn" :class="{ active: view === key }" :title="label" :aria-label="label" :aria-pressed="view === key" @click="view = key">
      <component :is="icon" :size="18" />
    </button>
  </div>
</template>

<style scoped>
.view-switcher { display: flex; flex-shrink: 0; gap: 2px; height: var(--ds-control-height-md); padding: 3px; background: var(--ds-surface-muted); border-radius: var(--ds-radius-control); border: 1px solid var(--ds-border); }
.view-btn { display: flex; align-items: center; justify-content: center; width: 36px; height: 32px; border: none; background: transparent; color: var(--ds-text-muted); border-radius: 7px; cursor: pointer; transition: all 0.2s; }
.view-btn:hover { background: color-mix(in srgb, var(--ds-surface) 50%, transparent); color: var(--ds-slate-700); }
.view-btn:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.view-btn.active { background: var(--ds-surface); color: var(--azul-principal); box-shadow: 0 1px 2px color-mix(in srgb, var(--ds-black) 5%, transparent); }
@media (min-width: 769px) {
  .is-sm { height: var(--ds-control-height-sm); padding: 2px; }
  .is-sm .view-btn { width: 32px; height: 26px; }
}
</style>
