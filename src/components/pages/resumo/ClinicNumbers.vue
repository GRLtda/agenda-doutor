<script setup>
import AppSkeleton from '@/components/global/AppSkeleton.vue'
// Números da clínica lado a lado; cada um leva para a sua tela.
defineProps({ items: { type: Array, required: true }, loading: Boolean })
</script>

<template>
  <div class="numbers">
    <router-link v-for="item in items" :key="item.key" :to="item.to"><AppSkeleton v-if="loading" width="56px" height="32px" /><strong v-else>{{ item.value }}</strong><span>{{ item.label }}</span></router-link>
  </div>
</template>

<style scoped>
.numbers { display: grid; flex: 1; grid-auto-columns: 1fr; grid-auto-flow: column; }
a { display: flex; flex-direction: column; justify-content: center; padding: var(--ds-space-4); text-decoration: none; color: var(--ds-text); transition: background-color var(--ds-duration-base) ease; }
a:hover { background: var(--ds-surface-subtle); }
a:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
a + a { border-left: 1px solid var(--ds-border); }
strong { font-size: 1.75rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.15; font-variant-numeric: tabular-nums; }
span { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
</style>
