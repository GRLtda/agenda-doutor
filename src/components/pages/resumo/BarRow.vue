<script setup>
// Linha com número grande, título, detalhe e a barra colorida do Resumo. `parts` são as fatias; `total` é a barra cheia.
import AppSkeleton from '@/components/global/AppSkeleton.vue'
defineProps({
  to: { type: Object, required: true },
  value: { type: [Number, String], required: true },
  title: { type: String, required: true },
  detail: { type: String, default: '' },
  parts: { type: Array, required: true },
  total: { type: Number, required: true },
  loading: Boolean,
  quiet: Boolean,
})
const width = (count, total) => `${total ? Math.min(100, (count / total) * 100) : 0}%`
</script>

<template>
  <router-link :to="to" class="bar-row" :class="{ 'is-quiet': quiet }">
    <AppSkeleton v-if="loading" width="26px" height="24px" />
    <strong v-else>{{ value }}</strong>
    <span class="info">
      <span class="text"><b>{{ title }}</b><small v-if="!loading">{{ detail }}</small></span>
      <span class="bar" aria-hidden="true"><template v-if="!loading"><i v-for="(part, index) in parts" :key="index" :style="{ width: width(part.count, total), background: part.color }" /></template></span>
    </span>
  </router-link>
</template>

<style scoped>
.bar-row { display: flex; flex: 1; align-items: center; gap: var(--ds-space-3); min-height: 60px; padding: var(--ds-space-2) var(--ds-space-4); text-decoration: none; color: var(--ds-text); transition: background-color var(--ds-duration-base) ease; }
.bar-row + .bar-row { border-top: 1px solid var(--ds-border); }
.bar-row:hover { background: var(--ds-surface-subtle); }
.bar-row:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
strong { min-width: 32px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; }
.is-quiet strong { color: var(--ds-text-subtle); }
.info { display: grid; flex: 1; gap: var(--ds-space-2); min-width: 0; }
.text { display: flex; align-items: baseline; justify-content: space-between; gap: var(--ds-space-3); }
b { flex-shrink: 0; font-size: var(--ds-font-base); font-weight: 500; }
small { min-width: 0; overflow: hidden; font-size: var(--ds-font-sm); text-overflow: ellipsis; white-space: nowrap; color: var(--ds-text-muted); }
.bar { display: flex; gap: 2px; height: 6px; border-radius: 99px; overflow: hidden; background: var(--ds-surface-muted); }
.bar i { border-radius: 2px; transition: width var(--ds-duration-base) ease; }
@media (prefers-reduced-motion: reduce) { .bar i { transition: none; } }
</style>
