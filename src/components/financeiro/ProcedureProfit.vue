<script setup>
// Procedimentos do período numa lista só: quanto trouxe, quanto custou e quanto sobrou. Tocar abre os detalhes.
import { computed, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import { formatCents } from '@/utils/cents'

const props = defineProps({
  rows: { type: Array, required: true }, // de procedureRows()
  showsCost: { type: Boolean, default: true }, // false para quem não vê custos: some tudo que fala deles
})
const LIMIT = 6
const showsAll = ref(false)
const opened = ref('')
const shown = computed(() => (showsAll.value ? props.rows : props.rows.slice(0, LIMIT)))
const largest = computed(() => Math.max(1, ...props.rows.map(({ revenueCents }) => revenueCents)))
const width = cents => `${Math.max(0, cents / largest.value) * 100}%`
const times = count => `${count} ${count === 1 ? 'vez' : 'vezes'}`
const margin = value => `${Math.round(value)}%`
</script>

<template>
  <ul class="procedures" :class="{ 'no-cost': !showsCost }">
    <li v-for="row in shown" :key="row.key" :class="{ 'is-open': opened === row.key }">
      <button type="button" :aria-expanded="opened === row.key" @click="opened = opened === row.key ? '' : row.key">
        <span class="name"><b>{{ row.name }}</b><small>{{ times(row.quantity) }}</small></span>
        <span class="bar" aria-hidden="true"><template v-if="showsCost && row.hasCost"><i class="profit" :style="{ width: width(row.profitCents) }" /><i class="cost" :style="{ width: width(Math.min(row.costCents, row.revenueCents)) }" /></template><i v-else class="whole" :style="{ width: width(row.revenueCents) }" /></span>
        <strong>{{ formatCents(row.revenueCents) }}</strong>
        <span v-if="showsCost" class="margin">{{ row.hasCost ? `sobra ${margin(row.marginPercent)}` : 'sem custo' }}</span>
        <AnimatedIcon class="chevron" name="next" :size="16" />
      </button>
      <dl v-if="opened === row.key">
        <div><dt>Média por vez</dt><dd>{{ formatCents(row.revenueCents / row.quantity) }}</dd></div>
        <template v-if="showsCost && row.hasCost">
          <div><dt><i class="cost" />Custou</dt><dd>{{ formatCents(row.costCents) }}</dd></div>
          <div><dt><i class="profit" />Sobrou</dt><dd>{{ formatCents(row.profitCents) }}</dd></div>
        </template>
        <div v-else-if="showsCost" class="hint"><dt>Este procedimento não tem custo registrado, por isso não dá para saber quanto sobrou.</dt></div>
      </dl>
    </li>
  </ul>
  <div v-if="rows.length > LIMIT" class="more"><AppButton size="sm" variant="outline" @click="showsAll = !showsAll">{{ showsAll ? 'Mostrar menos' : `Ver todos (${rows.length})` }}</AppButton></div>
</template>

<style scoped>
.procedures { margin: 0; padding: 0; list-style: none; container-type: inline-size; }
li + li, .more { border-top: 1px solid var(--ds-border); }
button:not(.app-button) { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) 84px 76px 16px; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 56px; padding: var(--ds-space-2) var(--ds-space-4); border: 0; background: none; font: inherit; text-align: left; color: var(--ds-text); cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
.no-cost button:not(.app-button) { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) 84px 16px; }
button:not(.app-button):hover { background: var(--ds-surface-subtle); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.name { display: grid; min-width: 0; }
b { overflow: hidden; font-size: var(--ds-font-base); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
small, .margin { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
strong { font-size: var(--ds-font-base); font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
.margin { text-align: right; white-space: nowrap; }
.bar { display: flex; gap: 2px; height: 8px; }
.bar i { border-radius: 2px; }
.bar i:first-child { border-radius: 99px 2px 2px 99px; }
.bar i:last-child { border-radius: 2px 99px 99px 2px; }
.bar i:only-child { border-radius: 99px; }
.profit { background: var(--ds-emerald-500); }
.cost { background: var(--ds-red-300); }
.whole { background: var(--ds-slate-400); }
.chevron { color: var(--ds-text-subtle); transition: transform var(--ds-duration-base) ease; }
.is-open .chevron { transform: rotate(90deg); }
dl { display: flex; flex-wrap: wrap; gap: var(--ds-space-2) var(--ds-space-8); margin: 0; padding: var(--ds-space-1) var(--ds-space-4) var(--ds-space-4); }
dt { display: flex; align-items: center; gap: 6px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dt i { width: 8px; height: 8px; border-radius: 50%; }
dd { margin: 2px 0 0; font-size: var(--ds-font-base); font-weight: 600; font-variant-numeric: tabular-nums; }
.more { display: grid; place-items: center; padding: var(--ds-space-3); }
@container (max-width: 480px) {
  button:not(.app-button) { grid-template-columns: minmax(0, 1fr) auto 16px; gap: 6px var(--ds-space-3); padding-block: var(--ds-space-3); }
  .no-cost button:not(.app-button) { grid-template-columns: minmax(0, 1fr) auto 16px; }
  .name { display: flex; align-items: baseline; gap: var(--ds-space-2); }
  small { flex: none; }
  .bar { grid-row: 2; grid-column: 1; height: 6px; }
  .margin { grid-row: 2; grid-column: 2; }
  .chevron { grid-row: 1 / 3; grid-column: 3; }
}
@media (prefers-reduced-motion: reduce) { .chevron { transition: none; } }
</style>
