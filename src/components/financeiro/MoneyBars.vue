<script setup>
// Barras deitadas de dinheiro: nome, quanto e a parte do total. Do sexto em diante vira "Outras".
import { computed } from 'vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { formatCents } from '@/utils/cents'
import { sharesOf } from '@/utils/financeOverview'

const props = defineProps({
  items: { type: Array, default: null }, // { key, label, cents }, do maior para o menor; null: carregando
  color: { type: String, required: true },
  empty: { type: String, required: true },
  others: { type: String, default: 'Outras' },
})
const LIMIT = 5
const rows = computed(() => {
  const list = props.items.filter(({ cents }) => cents > 0)
  // Sexta linha só quando ela junta mais de um: "Outras" de um item só esconderia o nome à toa.
  const shown = list.length > LIMIT + 1 ? [...list.slice(0, LIMIT), { key: 'others', label: props.others, cents: list.slice(LIMIT).reduce((sum, { cents }) => sum + cents, 0) }] : list
  const shares = sharesOf(shown.map(({ cents }) => cents))
  const largest = Math.max(...shown.map(({ cents }) => cents))
  return shown.map((item, i) => ({ ...item, width: `${(item.cents / largest) * 100}%`, share: shares[i] }))
})
</script>

<template>
  <ul v-if="!items" class="bars" aria-hidden="true"><li v-for="n in 4" :key="n"><AppSkeleton :width="n % 2 ? '58%' : '44%'" height="14px" /><AppSkeleton height="6px" border-radius="99px" /></li></ul>
  <p v-else-if="!rows.length" class="empty">{{ empty }}</p>
  <ul v-else class="bars">
    <li v-for="row in rows" :key="row.key">
      <p><span>{{ row.label }}</span><small>{{ row.share < 1 ? '< 1' : row.share }}%</small><strong>{{ formatCents(row.cents) }}</strong></p>
      <span class="track" aria-hidden="true"><i :style="{ width: row.width, background: row.key === 'others' ? 'var(--ds-slate-400)' : color }" /></span>
    </li>
  </ul>
</template>

<style scoped>
.bars { display: grid; align-content: space-between; height: 100%; gap: var(--ds-space-4); margin: 0; padding: 0; list-style: none; }
li { display: grid; gap: var(--ds-space-2); min-width: 0; }
li p { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(84px, auto); align-items: baseline; gap: var(--ds-space-2); margin: 0; font-size: var(--ds-font-base); font-variant-numeric: tabular-nums; }
li p span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
strong { font-weight: 600; text-align: right; }
.track { display: block; height: 6px; border-radius: 99px; background: var(--ds-surface-muted); }
i { display: block; height: 100%; min-width: 4px; border-radius: 99px; transition: width var(--ds-duration-slow) var(--ds-ease-out); }
.empty { display: grid; place-content: center; box-sizing: border-box; height: 100%; margin: 0; padding: var(--ds-space-6) 0; font-size: var(--ds-font-base); text-align: center; color: var(--ds-text-muted); }
@media (prefers-reduced-motion: reduce) { i { transition: none; } }
</style>
