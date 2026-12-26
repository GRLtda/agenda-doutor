<script setup>
// Quanto tempo ainda dura o que mais sai, no ritmo de uso dos últimos 30 dias. A barra cheia vale dois meses.
import { computed } from 'vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { amountLabel, coverage, formatAmount } from '@/utils/stock'
import StockNote from './StockNote.vue'

const props = defineProps({ products: { type: Array, required: true }, moves: { type: Array, default: null }, days: { type: Number, default: 30 }, loading: Boolean, failed: { type: String, default: '' } })
defineEmits(['retry'])
const FULL = 60
const rows = computed(() => coverage(props.products, props.moves || [], props.days).slice(0, 5))
const tone = days => `var(--ds-${days <= 7 ? 'red' : days <= 21 ? 'orange' : 'emerald'}-500)`
const lasts = days => (days < 1 ? 'acaba hoje' : days > 365 ? 'mais de um ano' : days > FULL ? `${Math.round(days / 30.4)} meses` : `${days} ${days === 1 ? 'dia' : 'dias'}`)
const pace = ({ perWeek, product }) => `Tem ${amountLabel(product.balance, product.unidadeMedida)}, ${perWeek < 1 ? 'sai menos de 1' : `${perWeek < 1.5 ? 'sai' : 'saem'} ${formatAmount(Math.round(perWeek))}`} por semana`
</script>

<template>
  <PatientPanel title="Quanto tempo ainda dura" hint="pelo uso do último mês" flush>
    <ul v-if="loading" aria-hidden="true"><li v-for="n in 5" :key="n" class="row"><AppSkeleton :width="n % 2 ? '64%' : '48%'" height="14px" /><AppSkeleton height="6px" border-radius="99px" /></li></ul>
    <StockNote v-else-if="failed" title="Não carregou" :text="failed" role="alert"><AppButton size="sm" variant="outline" @click="$emit('retry')">Tentar de novo</AppButton></StockNote>
    <StockNote v-else-if="!rows.length" title="Ainda sem uso para medir" text="Quando os atendimentos derem baixa nos produtos, aparece aqui quantos dias o estoque aguenta." />
    <ul v-else>
      <li v-for="row in rows" :key="row.product._id">
        <router-link class="row" :to="{ name: 'estoque-produto-detalhe', params: { id: row.product._id } }">
          <span class="line"><strong>{{ row.product.nome }}</strong><b>{{ lasts(row.days) }}</b></span>
          <span class="bar" aria-hidden="true"><i :style="{ width: `${Math.max(2, Math.min(100, row.days / FULL * 100))}%`, background: tone(row.days) }" /></span>
          <small>{{ pace(row) }}</small>
        </router-link>
      </li>
    </ul>
  </PatientPanel>
</template>

<style scoped>
ul { margin: 0; padding: 0; list-style: none; }
li + li { border-top: 1px solid var(--ds-border); }
.row { display: grid; gap: 6px; padding: 10px var(--ds-space-4); text-decoration: none; color: var(--ds-text); transition: background-color var(--ds-duration-base) ease; }
li.row { align-content: center; gap: 12px; min-height: 74px; }
a.row:hover { background: var(--ds-surface-subtle); }
a.row:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.line { display: flex; align-items: baseline; justify-content: space-between; gap: var(--ds-space-3); font-size: var(--ds-font-base); }
strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
b { flex: none; font-weight: 600; font-variant-numeric: tabular-nums; }
.bar { height: 6px; border-radius: 99px; overflow: hidden; background: var(--ds-surface-muted); }
i { display: block; height: 100%; border-radius: inherit; }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
@media (prefers-reduced-motion: reduce) { .row { transition: none; } }
</style>
