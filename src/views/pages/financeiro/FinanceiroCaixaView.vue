<script setup>
// Caixa: o que entrou e saiu, dia por dia, com o movimento aberto ao lado. Regras: docs/financeiro-contas.md
import { computed, ref, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import CashMovement from '@/components/financeiro/CashMovement.vue'
import FinanceList from '@/components/financeiro/FinanceList.vue'
import FinancePeriod from '@/components/financeiro/FinancePeriod.vue'
import MoneyValue from '@/components/financeiro/MoneyValue.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import { useCashMovements } from '@/composables/useCashMovements'
import { useFinanceFilters } from '@/composables/useFinanceFilters'
import { useFinanceiroProfessionals } from '@/composables/useFinanceiroProfessionals'
import { dayOf } from '@/utils/accounts'
import { flowOf, movementAmount, movementTitle, signedCents } from '@/utils/cashMovements'
import { formatCents } from '@/utils/cents'
import { cashTotals, METHOD_LABELS } from '@/utils/financeOverview'
import { inPeriod, isoDay } from '@/utils/financePeriod'
import { periodLabel } from '@/utils/periodLabel'

const { professionalOptions, showProfessionalFilter } = useFinanceiroProfessionals()
const professionals = computed(() => (showProfessionalFilter.value ? professionalOptions.value : []))
const { period, professionalId } = useFinanceFilters({ start: 'startDate', end: 'endDate', names: ['financeiro-caixa'] })
const { records, cash, mode, error, isLoading, hasMore, load } = useCashMovements({ period, professionalId })
const personName = computed(() => (professionalId.value ? professionals.value.find(({ value }) => value === professionalId.value)?.label || '' : ''))

// ---- Totais ---- Entrou e Saiu já descontam os estornos, para a conta fechar com o saldo.
const isKnown = computed(() => cash.value?.balanceCents !== undefined)
const totals = computed(() => (isKnown.value ? cashTotals(cash.value) : { inCents: 0, outCents: 0 }))
const days = computed(() => new Map((cash.value?.daily || []).map(day => [day.date, day])))

// ---- Lista por dia ----
const keyOf = ({ settledAt }) => { const day = dayOf(settledAt); return day ? isoDay(day) : '' }
const groups = computed(() => {
  const found = new Map()
  for (const movement of records.value) {
    const key = keyOf(movement)
    if (!found.has(key)) found.set(key, [])
    found.get(key).push(movement)
  }
  return [...found].map(([key, items]) => [key ? periodLabel([key, key]) : 'Sem data', items, days.value.get(key)])
})
const dayTotals = computed(() => new Map(groups.value.map(([name, , day]) => [name, day])))
const empty = computed(() => ({
  title: `Nenhum movimento ${inPeriod(period.value)}`,
  text: personName.value ? `Nada de ${personName.value} neste período.` : 'Quando um recebimento ou pagamento for registrado, aparece aqui.',
}))
/** Total do dia, um para cada lado que teve movimento. Só com estorno, o lado fica com o sinal e a cor contrários. */
const dayAmounts = ({ inCents = 0, outCents = 0 } = {}) => [inCents, -outCents].filter(Boolean)
const detailOf = movement => [movement.accountId?.party?.name && movement.accountId.title, movement.type === 'REVERSAL' ? 'Estorno' : METHOD_LABELS[movement.method]].filter(Boolean).join(' · ')

// ---- Aberto ---- No espaço largo o primeiro já vem aberto; no estreito, só no toque.
const root = ref(null)
const { width } = useElementSize(root)
const isNarrow = computed(() => width.value > 0 && width.value <= 620)
const selectedId = ref('')
const chosen = computed(() => records.value.find(({ _id }) => _id === selectedId.value))
const current = computed(() => chosen.value || (isNarrow.value ? null : records.value[0]))
watch([period, professionalId], () => {
  selectedId.value = ''
  const box = root.value?.querySelector('.finance-list > .card')
  if (box) box.scrollTop = 0
})
function onChanged(movement) { selectedId.value = movement._id; load('quiet') } // um estorno entra no alto da lista: a aberta continua a mesma
</script>

<template>
  <div ref="root" class="finance-cash" :class="{ 'has-open': chosen }">
    <header class="page-header">
      <div class="title">
        <h1>Caixa</h1>
        <p>Veja o que entrou e saiu em cada dia.</p>
      </div>
      <FinancePeriod v-model="period" v-model:professional="professionalId" :professionals="professionals" />
    </header>

    <section class="overview" aria-label="Totais do período">
      <div class="balance">
        <span>Saldo do período<template v-if="cash?.reversalsCents > 0">, já sem {{ formatCents(cash.reversalsCents) }} de estornos</template></span>
        <AppSkeleton v-if="!cash" width="180px" height="40px" />
        <strong v-else :class="{ negative: cash.balanceCents < 0 }"><MoneyValue v-if="isKnown" :cents="cash.balanceCents" /><template v-else>–</template></strong>
        <div class="bar" aria-hidden="true"><i class="in" :style="{ flexGrow: Math.max(0, totals.inCents) }" /><i class="out" :style="{ flexGrow: Math.max(0, totals.outCents) }" /></div>
      </div>
      <div v-for="item in [{ key: 'in', label: 'Entrou', cents: totals.inCents }, { key: 'out', label: 'Saiu', cents: totals.outCents }]" :key="item.key" class="figure">
        <span><i :class="item.key" />{{ item.label }}</span>
        <AppSkeleton v-if="!cash" width="110px" height="26px" />
        <strong v-else><MoneyValue v-if="isKnown" :cents="item.cents" /><template v-else>–</template></strong>
      </div>
    </section>

    <PatientSplit class="split" :is-open="Boolean(chosen)" :is-single="!isLoading && !records.length" back="Todos os movimentos" @back="selectedId = ''">
      <template #list>
        <FinanceList title="Movimentos" :hint="personName" :groups="groups" :mode="mode" :has-more="hasMore" :error="error" :empty="empty" :nouns="['movimento', 'movimentos']" @more="load('more')" @retry="load()">
          <template #aside="{ group }">
            <span class="day"><em v-for="(cents, index) in dayAmounts(dayTotals.get(group))" :key="index" :class="cents > 0 ? 'is-in' : 'is-out'">{{ signedCents(cents) }}</em></span>
          </template>
          <template #row="{ item }">
            <PatientSplitRow is-one-line :title="movementTitle(item)" :detail="detailOf(item)" :is-current="current?._id === item._id" @click="selectedId = item._id">
              <template #before><span class="arrow" :class="item.type === 'REVERSAL' ? 'is-back' : `is-${flowOf(item)}`"><AnimatedIcon :name="item.type === 'REVERSAL' ? 'undo' : 'back'" :size="18" /></span></template>
              <b class="amount" :class="flowOf(item) && `is-${flowOf(item)}`">{{ movementAmount(item) }}</b>
            </PatientSplitRow>
          </template>
        </FinanceList>
      </template>
      <CashMovement v-if="current && !isLoading" :key="current._id" :movement="current" @changed="onChanged(current)" />
    </PatientSplit>
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.finance-cash)) { background-color: var(--ds-surface); }
.finance-cash { --split-list: max(400px, 46cqi); container-type: inline-size; display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
p { margin: 0; }
.title p { font-size: var(--ds-font-base); color: var(--ds-text-muted); }

.overview { display: grid; grid-template-columns: minmax(280px, 1.4fr) repeat(2, minmax(0, 1fr)); gap: var(--ds-space-2); padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.overview > div > span { display: flex; align-items: center; gap: 6px; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.balance { display: grid; align-content: center; gap: 6px; padding: var(--ds-space-3) var(--ds-space-4); }
.balance strong { font-size: 2.25rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; }
.balance .negative { color: var(--ds-red-600); }
.bar { display: flex; gap: 3px; overflow: hidden; height: 10px; margin-top: 4px; border-radius: 99px; background: var(--ds-surface-muted); }
.bar i { flex-basis: 0; border-radius: 3px; transition: flex-grow var(--ds-duration-base) ease; }
.figure { display: grid; align-content: center; gap: 6px; min-width: 0; padding: var(--ds-space-3) var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.figure strong { font-size: 1.625rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; }
.figure > span > i { width: 8px; height: 8px; border-radius: 50%; }
.in { background: var(--ds-emerald-500); }
.out { background: var(--ds-red-500); }

.arrow { display: grid; flex: none; place-items: center; width: 40px; height: 40px; border-radius: 50%; }
.arrow.is-in { background: var(--ds-emerald-50); }
.arrow.is-in .animated-icon { transform: rotate(-45deg); }
.arrow.is-out { background: var(--ds-red-50); }
.arrow.is-out .animated-icon { transform: rotate(135deg); }
.arrow.is-back { background: var(--ds-slate-100); color: var(--ds-slate-600); }
.is-in { color: var(--ds-emerald-600); }
.is-out { color: var(--ds-red-600); }
.amount { font-size: var(--ds-font-base); font-weight: 600; font-variant-numeric: tabular-nums; }
.amount:not(.is-in, .is-out) { color: var(--ds-text-muted); }
.day { display: flex; gap: var(--ds-space-3); }
.day em { font-style: normal; }

@container (max-width: 860px) { .split { --split-list: clamp(320px, 48cqi, 420px); } }
@container (max-width: 620px) {
  .page-header { flex-wrap: wrap; }
  .title p { display: none; }
  .finance-period { width: 100%; }
  .overview { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .balance { grid-column: 1 / -1; padding: var(--ds-space-2); }
  .figure { padding: var(--ds-space-3); }
  .figure strong { font-size: 1.375rem; }
  /* Uma coisa por vez: com um movimento aberto, o topo da tela sai. */
  .has-open > :is(.page-header, .overview) { display: none; }
}
@media (max-width: 768px) { .finance-cash { height: auto; } }
@media (prefers-reduced-motion: reduce) { .bar i { transition: none; } }
</style>
