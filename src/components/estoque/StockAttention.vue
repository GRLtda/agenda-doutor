<script setup>
// O que precisa de atenção: vencidos, em falta e o que vence logo. Cada linha leva ao produto.
import { computed, ref, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { amountLabel, formatAmount, lotDeadline } from '@/utils/stock'
import StockLevel from './StockLevel.vue'
import StockNote from './StockNote.vue'

const props = defineProps({ groups: { type: Array, required: true }, only: { type: String, default: '' }, loading: Boolean }) // groups: attention(); only: situação escolhida nos números
const days = defineModel('days', { type: Number, default: 30 })
const shown = computed(() => props.groups.filter(({ key, items }) => items.length && (!props.only || props.only === key)))
// No celular cada grupo mostra os primeiros; o resto abre no lugar.
const SHORT = 5
const isPhone = useMediaQuery('(max-width: 768px)')
const opened = ref([])
watch(() => props.only, () => { opened.value = [] })
const rowsOf = ({ key, items }) => (isPhone.value && !opened.value.includes(key) ? items.slice(0, SHORT) : items)
const title = computed(() => props.groups.find(({ key }) => key === props.only)?.label || 'Precisa de atenção')
function detailOf({ product, lot }) {
  if (lot) return `Lote ${lot.numeroLote} · ${amountLabel(lot.saldoAtual, product.unidadeMedida)}`
  const missing = product.quantidadeMinima - product.balance
  return product.quantidadeMinima > 0 ? `${missing < 2 ? 'Falta' : 'Faltam'} ${amountLabel(missing, product.unidadeMedida)} para o mínimo` : 'Nenhum lote em casa'
}
</script>

<template>
  <PatientPanel class="stock-attention" :title="title" flush :aria-busy="loading">
    <template #actions>
      <div class="days" role="group" aria-label="Prazo para avisar o vencimento">
        <button v-for="option in [30, 60, 90]" :key="option" type="button" :aria-pressed="days === option" :aria-label="`Avisar o que vence em ${option} dias`" @click="days = option">{{ option }}<span v-if="days === option"> dias</span></button>
      </div>
    </template>
    <ul v-if="loading" aria-hidden="true"><li v-for="n in 8" :key="n" class="row"><span><AppSkeleton :width="n % 2 ? '58%' : '44%'" height="14px" /><AppSkeleton width="34%" height="12px" /></span><AppSkeleton width="84px" height="14px" /></li></ul>
    <StockNote v-else-if="!shown.length" title="Tudo em dia" :text="only ? 'Nenhum produto nessa situação agora.' : `Nada em falta, nada vencido e nada para vencer em ${days} dias.`" />
    <section v-for="group in loading ? [] : shown" :key="group.key" :aria-label="group.label">
      <h3 v-if="!only"><i :style="{ background: group.color }" />{{ group.label }}<template v-if="group.key === 'soon'"> em {{ days }} dias</template></h3>
      <ul>
        <li v-for="item in rowsOf(group)" :key="item.id">
          <router-link class="row" :to="{ name: 'estoque-produto-detalhe', params: { id: item.product._id } }">
            <span><strong>{{ item.product.nome }}</strong><small>{{ detailOf(item) }}</small></span>
            <em v-if="item.lot" :class="`is-${group.key}`">{{ lotDeadline(item.lot) }}</em>
            <b v-else>{{ formatAmount(item.product.balance) }}<template v-if="item.product.quantidadeMinima"> de {{ formatAmount(item.product.quantidadeMinima) }}</template><StockLevel :product="item.product" /></b>
          </router-link>
        </li>
      </ul>
      <AppButton v-if="rowsOf(group).length < group.items.length" class="more" size="sm" variant="ghost" @click="opened.push(group.key)">Ver os {{ group.items.length }}</AppButton>
    </section>
  </PatientPanel>
</template>

<style scoped>
.days { display: flex; flex: none; overflow: hidden; border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); }
.days button { height: calc(var(--ds-control-height-sm) - 2px); min-width: 34px; padding: 0 10px; border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); cursor: pointer; }
.days button + button { border-left: 1px solid var(--ds-border); }
.days button:hover { background: var(--ds-surface-subtle); }
.days button[aria-pressed='true'] { background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.days button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.stock-attention :deep(.card) { overflow-y: auto; overscroll-behavior: contain; }
ul { margin: 0; padding: 0; list-style: none; }
h3 { position: sticky; z-index: 1; top: 0; display: flex; align-items: center; gap: 8px; padding: 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
h3 i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
li + li { border-top: 1px solid var(--ds-border); }
.row { display: flex; align-items: center; gap: var(--ds-space-4); min-height: 60px; padding: 9px var(--ds-space-4); text-decoration: none; color: var(--ds-text); transition: background-color var(--ds-duration-base) ease; }
a.row:hover { background: var(--ds-surface-subtle); }
a.row:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.row > span { display: grid; flex: 1; gap: 1px; min-width: 0; }
li[class='row'] > span { gap: 8px; }
strong { overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 500; }
small, em { font-size: var(--ds-font-sm); font-style: normal; font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
em { flex: none; font-weight: 500; }
em.is-expired { color: var(--ds-red-600); }
em.is-soon { color: var(--ds-orange-700); }
.more { width: 100%; border-top: 1px solid var(--ds-border); border-radius: 0; color: var(--azul-principal); }
b { display: grid; flex: none; gap: 6px; width: 84px; font-size: var(--ds-font-sm); font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
@media (max-width: 768px) { .days button { height: calc(var(--ds-control-height-md) - 2px); min-width: 40px; } }
@media (prefers-reduced-motion: reduce) { .row { transition: none; } }
</style>
