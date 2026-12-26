<script setup>
// Visão geral do Financeiro: como está o dinheiro da clínica no período. Documentação: docs/financeiro-contas.md#visão-geral
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppliedFilters from '@/components/global/AppliedFilters.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import CashFlowChart from '@/components/financeiro/CashFlowChart.vue'
import FinancePeriod from '@/components/financeiro/FinancePeriod.vue'
import FinanceReport from '@/components/financeiro/FinanceReport.vue'
import MoneyBars from '@/components/financeiro/MoneyBars.vue'
import MoneyValue from '@/components/financeiro/MoneyValue.vue'
import ProcedureProfit from '@/components/financeiro/ProcedureProfit.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useFinanceiroProfessionals } from '@/composables/useFinanceiroProfessionals'
import { useFinanceOverview } from '@/composables/useFinanceOverview'
import { usePermissions } from '@/composables/usePermissions'
import { barName, flowBars, flowUnit } from '@/utils/cashFlow'
import { formatCents } from '@/utils/cents'
import { cashTotals, categoryRows, methodRows, procedureRows } from '@/utils/financeOverview'
import { isoDay } from '@/utils/financePeriod'

const router = useRouter()
const { can } = usePermissions()
const { professionalOptions, showProfessionalFilter } = useFinanceiroProfessionals()
const { period, professionalId, summary, performance, todo, ahead, difference, load } = useFinanceOverview()

const professional = computed(() => (professionalId.value && professionalOptions.value.find(({ value }) => value === professionalId.value)) || null)
const cash = computed(() => summary.data?.cash)
const totals = computed(() => (cash.value ? cashTotals(cash.value) : null))
const comparison = computed(() => {
  if (!difference.value) return ''
  const { cents, label } = difference.value
  const amount = Math.round(Math.abs(cents) / 100) * 100 // sem centavos: aqui importa o tamanho da diferença
  return amount ? `${formatCents(amount)} a ${cents > 0 ? 'mais' : 'menos'} que ${label}` : `Praticamente igual ao saldo ${label}`
})

// Enquanto o novo período carrega, o gráfico, o título e o botão continuam falando do que está na tela.
const shownPeriod = computed(() => summary.period || period.value)
const CHART_TITLES = { day: 'Dia a dia', week: 'Semana a semana', month: 'Mês a mês' }
const chartTitle = computed(() => CHART_TITLES[flowUnit(shownPeriod.value)])
const BEST_NAMES = { day: 'Melhor dia', week: 'Melhor semana', month: 'Melhor mês' }
const bestDay = computed(() => {
  const unit = flowUnit(shownPeriod.value)
  const best = (cash.value?.daily ? flowBars(cash.value.daily, shownPeriod.value) : []).reduce((top, bar) => (bar.inCents > (top?.inCents || 0) ? bar : top), null)
  if (!best) return ''
  const name = unit === 'day' ? best.start.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) : barName(best, unit).toLowerCase()
  return `${BEST_NAMES[unit]}: ${name}, ${formatCents(best.inCents)}`
})
const cashLink = ([start, end]) => ({ name: 'financeiro-caixa', query: { startDate: isoDay(start), endDate: isoDay(end), ...(professionalId.value ? { professionalId: professionalId.value } : {}) } })

const methods = computed(() => (summary.data ? methodRows(cash.value.byMethod) : null))
const revenue = computed(() => (summary.data ? categoryRows(summary.data.revenueByCategory) : null))
const expense = computed(() => (summary.data ? categoryRows(summary.data.expenseByCategory) : null))
const procedures = computed(() => (performance.data ? procedureRows(performance.data) : []))
const patients = computed(() => performance.data?.patients || [])
const visits = computed(() => {
  const { appointmentsCount = 0, averageTicket = 0 } = performance.data?.kpi || {}
  return appointmentsCount ? `${appointmentsCount} ${appointmentsCount === 1 ? 'atendimento' : 'atendimentos'}, em média ${formatCents(averageTicket * 100)}` : ''
})
const isReportOpen = ref(false)
</script>

<template>
  <div class="finance-overview">
    <header class="page-header">
      <div class="title">
        <h1>Financeiro</h1>
        <p>Como está o dinheiro da clínica.</p>
      </div>
      <div class="tools">
        <FinancePeriod v-model="period" v-model:professional="professionalId" :professionals="showProfessionalFilter ? professionalOptions : []" />
        <AppButton class="report" size="sm" variant="primary" :disabled="!summary.data || summary.loading || performance.loading || ahead.loading" @click="isReportOpen = true"><AnimatedIcon name="file" :size="16" />Relatório</AppButton>
      </div>
    </header>
    <AppliedFilters v-if="professional" :items="[{ key: 'professional', label: professional.label }]" @remove="professionalId = ''" />
    <p v-if="professional" class="only-person">Com um profissional escolhido, as despesas da clínica não entram nestes números.</p>

    <section v-if="summary.error" class="frame"><div class="note" role="alert"><strong>Não carregou</strong><p>{{ summary.error }}</p><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></div></section>
    <template v-else>
      <section class="frame money" :class="{ 'is-changing': summary.loading && summary.data }" :aria-busy="summary.loading" aria-label="Dinheiro do período">
        <div class="numbers">
          <div class="balance">
            <span>Saldo do período</span>
            <strong v-if="cash" :class="{ negative: cash.balanceCents < 0 }"><MoneyValue :cents="cash.balanceCents" /></strong><AppSkeleton v-else width="210px" height="48px" />
            <small v-if="cash">{{ comparison }}</small><AppSkeleton v-else width="240px" height="14px" />
          </div>
          <div class="figures">
            <div><span><i class="in" />Entrou</span><strong v-if="totals"><MoneyValue :cents="totals.inCents" /></strong><AppSkeleton v-else width="80%" height="26px" /></div>
            <div><span><i class="out" />Saiu</span><strong v-if="totals"><MoneyValue :cents="totals.outCents" /></strong><AppSkeleton v-else width="80%" height="26px" /></div>
            <div class="ahead"><span><i class="soon" />Ainda vai entrar</span><strong v-if="ahead.data"><MoneyValue :cents="ahead.data.inCents" /></strong><strong v-else-if="ahead.error">–</strong><AppSkeleton v-else width="80%" height="26px" /><small v-if="ahead.data?.outCents">e {{ formatCents(ahead.data.outCents) }} a pagar</small></div>
          </div>
        </div>
        <div v-if="!cash || cash.daily" class="chart-card">
          <header><div><h2>{{ chartTitle }}</h2><small>{{ bestDay }}</small></div><AppButton size="sm" variant="outline" :to="cashLink(shownPeriod)">Ver caixa</AppButton></header>
          <div class="chart">
            <div v-if="!cash" class="waiting" aria-hidden="true"><AppSkeleton v-for="n in 24" :key="n" :height="`${22 + ((n * 37) % 62)}%`" border-radius="4px" /></div>
            <div v-else-if="!cash.daily.length" class="note"><strong>Nenhum movimento no período</strong><p>Quando você receber ou pagar uma conta, o dia aparece aqui.</p></div>
            <CashFlowChart v-else :daily="cash.daily" :period="shownPeriod" @open="router.push(cashLink($event))" />
          </div>
        </div>
      </section>

      <div class="pair">
        <PatientPanel title="Para resolver" flush>
          <div v-if="todo.error" class="note" role="alert"><p>{{ todo.error }}</p><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></div>
          <ul v-else-if="!todo.data" class="rows" aria-hidden="true"><li v-for="n in 4" :key="n" class="row"><AppSkeleton :width="n % 2 ? '52%' : '44%'" height="14px" /><AppSkeleton width="72px" height="14px" /></li></ul>
          <div v-else-if="!todo.data.length" class="note"><strong>Tudo em dia</strong><p>Nada vencido e nada para os próximos 7 dias.</p></div>
          <ul v-else class="rows">
            <li v-for="item in todo.data" :key="item.key"><router-link class="row" :to="item.to"><i :class="item.tone" /><span>{{ item.title }}</span><strong>{{ formatCents(item.cents) }}</strong><AnimatedIcon name="next" :size="16" /></router-link></li>
          </ul>
        </PatientPanel>
        <PatientPanel title="Como pagaram"><MoneyBars :items="methods" color="var(--ds-emerald-500)" others="Outras formas" empty="Nenhum recebimento no período." /></PatientPanel>
      </div>

      <div class="pair">
        <PatientPanel title="De onde veio" hint="contas do período, pagas ou não"><MoneyBars :items="revenue" color="var(--ds-emerald-500)" empty="Nenhuma conta a receber no período." /></PatientPanel>
        <PatientPanel title="Para onde foi" hint="contas do período, pagas ou não"><MoneyBars :items="expense" color="var(--ds-red-500)" empty="Nenhuma conta a pagar no período." /></PatientPanel>
      </div>
    </template>

    <div class="pair wide">
      <PatientPanel title="Procedimentos" :hint="visits" flush :aria-busy="performance.loading" :class="{ 'is-changing': performance.loading && performance.data }">
        <div v-if="performance.error" class="note" role="alert"><p>{{ performance.error }}</p><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></div>
        <ul v-else-if="!performance.data" class="rows" aria-hidden="true"><li v-for="n in 6" :key="n" class="row"><AppSkeleton :width="n % 2 ? '58%' : '46%'" height="14px" /><AppSkeleton width="72px" height="14px" /></li></ul>
        <div v-else-if="!procedures.length" class="note"><strong>Nenhum procedimento</strong><p>Os procedimentos finalizados no período aparecem aqui.</p></div>
        <ProcedureProfit v-else :rows="procedures" :shows-cost="can('financeiro.valores')" />
      </PatientPanel>
      <PatientPanel title="Quem mais trouxe" flush :class="{ 'is-changing': performance.loading && performance.data }">
        <div v-if="performance.error || (performance.data && !patients.length)" class="note"><p>{{ performance.error ? 'Não carregou.' : 'Nenhum paciente no período.' }}</p></div>
        <ul v-else-if="!performance.data" class="rows" aria-hidden="true"><li v-for="n in 5" :key="n" class="row"><AppSkeleton width="32px" height="32px" border-radius="50%" /><AppSkeleton width="50%" height="14px" /></li></ul>
        <ul v-else class="rows">
          <li v-for="person in patients" :key="person._id">
            <component :is="can('pacientes.view') ? 'router-link' : 'div'" class="row" :to="can('pacientes.view') ? { name: 'detalhes-paciente', params: { id: person._id } } : undefined">
              <PatientInitials :name="person.name || 'Paciente'" :size="32" /><span>{{ person.name || 'Paciente' }}</span><strong>{{ formatCents(person.totalRevenue * 100) }}</strong>
            </component>
          </li>
        </ul>
      </PatientPanel>
    </div>

    <FinanceReport v-if="isReportOpen" :period="period" :summary="summary.data" :procedures="procedures" :professional="professional" :ahead="ahead.data" :shows-cost="can('financeiro.valores')" @close="isReportOpen = false" />
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.finance-overview)) { background-color: var(--ds-surface); }
.finance-overview { container-type: inline-size; display: flex; flex-direction: column; gap: var(--ds-space-4); font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.title p { margin: 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.tools { display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; }

.frame { padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.is-changing { opacity: .55; transition: opacity var(--ds-duration-base) ease; }
.numbers { display: grid; grid-template-columns: minmax(260px, 1fr) minmax(0, 1.9fr); gap: var(--ds-space-2); }
.balance { display: grid; align-content: center; gap: 6px; padding: var(--ds-space-3) var(--ds-space-4); }
.balance > span, .figures > div > span { font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.balance > strong { font-size: 2.75rem; font-weight: 600; letter-spacing: -0.035em; line-height: 1.05; }
.negative { color: var(--ds-red-600); }
small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.balance small { min-height: 2.8em; text-wrap: balance; line-height: 1.4; } /* a frase pode ocupar duas linhas: o bloco não pula */
.only-person { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.figures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.figures > div { display: grid; align-content: center; gap: 6px; min-width: 0; padding: var(--ds-space-4); }
.figures > div + div { border-left: 1px solid var(--ds-border); }
.figures > div > span { display: flex; align-items: center; gap: 6px; }
.figures strong { font-size: 1.625rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; }
i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.in { background: var(--ds-emerald-500); }
.out, .late { background: var(--ds-red-500); }
.soon { background: var(--ds-amber-500); }
.figures .soon { background: var(--ds-emerald-200); }

.chart-card { margin-top: var(--ds-space-2); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.chart-card header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); margin-bottom: var(--ds-space-3); }
.chart-card header > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px var(--ds-space-3); }
h2 { font-size: var(--ds-font-base); font-weight: 600; }
.chart { height: 330px; }
.waiting { display: flex; align-items: end; gap: 2%; height: 100%; }

.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ds-space-4); }
.wide { grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); }
.rows { display: flex; flex: 1; flex-direction: column; margin: 0; padding: 0; list-style: none; }
.rows li { display: flex; flex: 1; }
.rows:not(:has(li:nth-child(3))) li { flex: none; } /* uma ou duas linhas não esticam no cartão */
.rows li + li { border-top: 1px solid var(--ds-border); }
.row { display: flex; flex: 1; align-items: center; gap: var(--ds-space-3); min-width: 0; min-height: 52px; padding: var(--ds-space-2) var(--ds-space-4); font-size: var(--ds-font-base); text-decoration: none; color: var(--ds-text); transition: background-color var(--ds-duration-base) ease; }
a.row:hover { background: var(--ds-surface-subtle); }
a.row:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.row > span:not(.initials) { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row strong { font-weight: 600; font-variant-numeric: tabular-nums; }
.row .animated-icon { color: var(--ds-text-subtle); }
.note { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-2); height: 100%; min-height: 140px; padding: var(--ds-space-6) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; margin: 0; text-wrap: balance; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
.frame > .note { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }

@media (min-width: 1600px) { .chart { height: 400px; } }
@container (max-width: 860px) {
  .numbers, .wide { grid-template-columns: minmax(0, 1fr); }
}
@container (max-width: 620px) {
  .page-header { flex-wrap: wrap; }
  .page-header .report { order: 1; }
  .tools { display: contents; }
  .finance-period { order: 2; width: 100%; }
  .page-header .report { height: var(--ds-control-height-md); }
  .title p { display: none; }
  .pair { grid-template-columns: minmax(0, 1fr); gap: var(--ds-space-5); }
  .frame { padding: 0; background: none; }
  .balance { padding: 0 var(--ds-space-1) var(--ds-space-2); }
  .balance > strong { font-size: 2.5rem; }
  .figures { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .figures > div { padding: var(--ds-space-3); }
  .figures > .ahead { grid-column: 1 / -1; grid-template-columns: 1fr auto; align-items: center; gap: 2px var(--ds-space-2); border-top: 1px solid var(--ds-border); border-left: 0; }
  .ahead strong { font-size: 1.125rem; text-align: right; }
  .ahead small { grid-column: 1 / -1; }
  .figures strong { font-size: 1.375rem; }
  .figures .ahead strong { font-size: 1.125rem; }
  .chart-card { padding: var(--ds-space-3); }
  .chart-card .app-button { height: var(--ds-control-height-md); }
  .chart { height: 300px; }
}
</style>
