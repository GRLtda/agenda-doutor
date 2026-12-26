<script setup>
// Menu de Configurações, por assunto. No computador fica ao lado, com a marca que desliza até o item; no celular é a tela inteira.
import { computed, nextTick, ref, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import NewTag from '@/components/global/NewTag.vue'
const props = defineProps({ tabs: { type: Array, required: true }, active: { type: String, default: '' }, isPhone: Boolean }) // tabs: { value, label, icon (nome em animatedIcons.js), group, isNew }
defineEmits(['select'])
const groups = computed(() => [...new Set(props.tabs.map(tab => tab.group))].map(name => ({ name, tabs: props.tabs.filter(tab => tab.group === name) })))
const root = ref(null)
const mark = ref(null)
const hover = ref(null)
const place = item => (item ? { transform: `translateY(${item.offsetTop}px)`, height: `${item.offsetHeight}px` } : null)
const measure = () => { mark.value = props.isPhone ? null : place(root.value?.querySelector('[aria-current]')) }
watch(() => [props.active, props.tabs, props.isPhone], async () => { await nextTick(); measure() }, { immediate: true, flush: 'post' })
useResizeObserver(root, measure)
const follow = event => { hover.value = props.isPhone ? null : place(event.target.closest('.item')) || hover.value }
</script>

<template>
  <nav ref="root" class="settings-menu" :class="{ 'is-phone': isPhone }" aria-label="Partes das configurações" @mouseover="follow" @mouseleave="hover = null">
    <span v-if="!isPhone" class="hover" :class="{ 'is-on': hover }" :style="hover" aria-hidden="true" />
    <span v-if="mark" class="mark" :style="mark" aria-hidden="true" />
    <div v-for="group in groups" :key="group.name" class="group" role="group" :aria-label="group.name">
      <h3>{{ group.name }}</h3>
      <button v-for="tab in group.tabs" :key="tab.value" type="button" class="item" :aria-current="!isPhone && active === tab.value ? 'page' : undefined" @click="$emit('select', tab.value)">
        <AnimatedIcon :name="tab.icon" :size="isPhone ? 20 : 18" /><span>{{ tab.label }}</span><NewTag v-if="tab.isNew" /><AnimatedIcon v-if="isPhone" class="chevron" name="next" :size="16" />
      </button>
    </div>
  </nav>
</template>

<style scoped>
.settings-menu { position: relative; display: grid; align-content: start; gap: var(--ds-space-4); }
h3 { margin: 0 0 var(--ds-space-1) 12px; font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-muted); }
.item { position: relative; z-index: 1; display: flex; align-items: center; gap: 10px; width: 100%; height: 36px; padding: 0 12px; border: 0; background: none; font: inherit; font-size: var(--ds-font-base); text-align: left; color: var(--ds-text-secondary); cursor: pointer; transition: color var(--ds-duration-base) ease; }
.item:hover { color: var(--ds-text); }
.item:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; border-radius: 10px; }
.item span:first-of-type { flex: 1; min-width: 0; }
[aria-current], [aria-current]:hover { font-weight: 600; color: var(--azul-principal); }
.mark, .hover { position: absolute; top: 0; right: 0; left: 0; border-radius: 10px; pointer-events: none; }
.mark { background: var(--ds-surface); box-shadow: 0 0 0 1px var(--ds-border); transition: transform .32s var(--ds-ease-out), height .32s var(--ds-ease-out); }
.hover { background: var(--ds-surface-muted); opacity: 0; transition: transform .18s var(--ds-ease-out), opacity .18s ease; }
.hover.is-on { opacity: 1; }

/* Celular: um cartão por assunto, com a linha separadora começando no nome. */
.is-phone { gap: var(--ds-space-5); }
.is-phone h3 { margin: 0 0 6px 14px; font-size: var(--ds-font-sm); }
.is-phone .item { gap: 12px; height: 52px; padding: 0 14px; background: var(--ds-surface-subtle); font-size: var(--ds-font-md); color: var(--ds-text); }
.is-phone .item:active { background: var(--ds-surface-brand); }
.is-phone .item > svg { color: var(--ds-text-secondary); }
.is-phone .item > .chevron { color: var(--ds-text-subtle); }
.is-phone .item:first-of-type { border-radius: 14px 14px 0 0; }
.is-phone .item:last-of-type { border-radius: 0 0 14px 14px; }
.is-phone .item:only-of-type { border-radius: 14px; }
.is-phone .item + .item::before { content: ''; position: absolute; top: 0; right: 0; left: 46px; height: 1px; background: var(--ds-border); }
@media (prefers-reduced-motion: reduce) { .item, .mark, .hover { transition: none; } }
</style>
