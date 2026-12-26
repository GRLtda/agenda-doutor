<script setup>
// Relatório do período numa folha só, para imprimir ou guardar em PDF pelo navegador. Na impressão some tudo que não é a folha.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { getContas } from '@/api/financeiro'
import { useClinicStore } from '@/stores/clinic'
import { isOwed } from '@/utils/accounts'
import { formatCents } from '@/utils/cents'
import { categoryRows, cashTotals } from '@/utils/financeOverview'
import { isoDay, periodName } from '@/utils/financePeriod'
import { formatFinancialDate } from '@/utils/financialDate'

const props = defineProps({
  period: { type: Array, required: true },
  summary: { type: Object, required: true },
  procedures: { type: Array, required: true }, // de procedureRows()
  professional: { type: Object, default: null }, // { value, label }
  ahead: { type: Object, default: null }, // { inCents, outCents }: soma da API do que ainda falta
  showsCost: { type: Boolean, default: true }, // false para quem não vê custos
})
const emit = defineEmits(['close'])
const clinic = useClinicStore()
const name = computed(() => periodName(props.period))
const totals = computed(() => cashTotals(props.summary.cash))
const sum = (rows, key = 'cents') => rows.reduce((total, row) => total + row[key], 0)
const categories = computed(() => [
  { title: 'De onde veio', rows: categoryRows(props.summary.revenueByCategory) },
  { title: 'Para onde foi', rows: categoryRows(props.summary.expenseByCategory) },
])

// Contas que vencem no período e ainda têm valor em aberto.
const LIMIT = 100
const open = ref(null) // [{ title, rows, cents }]
const failed = ref(false)
async function loadOpen() {
  open.value = null
  failed.value = false
  const scope = { dueStart: isoDay(props.period[0]), dueEnd: isoDay(props.period[1]), limit: LIMIT, ...(props.professional ? { professionalId: props.professional.value } : {}) }
  // Três pedidos, porque a API separa as abertas em vencidas, a vencer e pagas em parte. Uma parcial vencida vem em dois deles.
  const read = async (title, type, known) => {
    const found = new Map()
    for (const status of ['OVERDUE', 'OPEN', 'PARTIAL']) {
      for (let page = 1, pages = 1; page <= pages; page += 1) {
        const { data } = await getContas({ ...scope, type, status, page })
        for (const account of data.data.contas) if (isOwed(account)) found.set(account._id, account)
        pages = data.data.pagination.pages || Math.ceil((data.data.pagination.total || 0) / LIMIT)
      }
    }
    const rows = [...found.values()].sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    return { title, rows, cents: known ?? sum(rows, 'remainingAmountCents') }
  }
  try { open.value = await Promise.all([read('A receber', 'RECEIVABLE', props.ahead?.inCents), read('A pagar', 'PAYABLE', props.ahead?.outCents)]) } catch { failed.value = true }
}

const sheet = ref(null)
const print = () => window.print()
function onKey(event) { if (event.key === 'Escape') emit('close') }
let title = ''
let focused = null
onMounted(() => {
  loadOpen()
  focused = document.activeElement
  title = document.title
  document.title = `Relatório financeiro - ${name.value}` // vira o nome do arquivo
  document.body.classList.add('is-printing-report')
  addEventListener('keydown', onKey)
  sheet.value.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  document.title = title
  document.body.classList.remove('is-printing-report')
  removeEventListener('keydown', onKey)
  focused?.focus?.()
})
</script>

<template>
  <Teleport to="body">
    <div class="finance-report" role="dialog" aria-modal="true" :aria-label="`Relatório de ${name}`">
      <div class="bar">
        <AppButton size="sm" variant="outline" @click="emit('close')"><AnimatedIcon name="back" :size="16" />Voltar</AppButton>
        <AppButton size="sm" variant="primary" :disabled="!open && !failed" @click="print"><AnimatedIcon name="download" :size="16" />Imprimir ou salvar PDF</AppButton>
      </div>
      <article ref="sheet" class="sheet" tabindex="-1">
        <header>
          <div><strong>{{ clinic.currentClinic?.name || 'Clínica' }}</strong><span v-if="professional">{{ professional.label }}</span></div>
          <div class="when"><strong>{{ name }}</strong><span>{{ formatFinancialDate(period[0]) }} a {{ formatFinancialDate(period[1]) }}</span></div>
        </header>
        <h1>Relatório financeiro</h1>

        <section class="balance">
          <div><span>Saldo do período</span><strong>{{ formatCents(summary.cash.balanceCents) }}</strong></div>
          <div><span><i class="in" />Entrou</span><b>{{ formatCents(totals.inCents) }}</b></div>
          <div><span><i class="out" />Saiu</span><b>{{ formatCents(totals.outCents) }}</b></div>
        </section>

        <p v-if="professional" class="warning">Só o que é de {{ professional.label }}. As despesas da clínica não entram nestes números.</p>

        <div class="pair">
          <section v-for="part in categories" :key="part.title">
            <h2>{{ part.title }} <small>contas do período, pagas ou não</small></h2>
            <table>
              <tbody><tr v-for="row in part.rows" :key="row.key"><td>{{ row.label }}</td><td>{{ formatCents(row.cents) }}</td></tr></tbody>
              <tfoot v-if="part.rows.length"><tr><td>Total das contas</td><td>{{ formatCents(sum(part.rows)) }}</td></tr></tfoot>
            </table>
            <p v-if="!part.rows.length">Nada no período.</p>
          </section>
        </div>

        <section v-if="procedures.length">
          <h2>Procedimentos</h2>
          <table>
            <thead><tr><th>Nome</th><th>Vezes</th><th>Trouxe</th><template v-if="showsCost"><th>Custou</th><th>Sobrou</th></template></tr></thead>
            <tbody>
              <tr v-for="row in procedures" :key="row.key"><td>{{ row.name }}</td><td>{{ row.quantity }}</td><td>{{ formatCents(row.revenueCents) }}</td><template v-if="showsCost"><td>{{ row.hasCost ? formatCents(row.costCents) : '–' }}</td><td>{{ row.hasCost ? formatCents(row.profitCents) : '–' }}</td></template></tr>
            </tbody>
          </table>
        </section>

        <div v-if="!open && !failed" aria-hidden="true"><AppSkeleton width="120px" height="16px" /><AppSkeleton height="90px" /></div>
        <p v-else-if="failed" role="alert">As contas em aberto não carregaram. <AppButton size="sm" variant="outline" @click="loadOpen">Tentar de novo</AppButton></p>
        <template v-else>
          <section v-for="part in open" :key="part.title">
            <h2>{{ part.title }}</h2>
            <table v-if="part.rows.length">
              <thead><tr><th>Conta</th><th class="left">Nome</th><th>Vence em</th><th>Falta</th></tr></thead>
              <tbody><tr v-for="row in part.rows" :key="row._id"><td>{{ row.title }}</td><td class="left">{{ row.party?.name || '–' }}</td><td>{{ formatFinancialDate(row.dueDate) }}</td><td>{{ formatCents(row.remainingAmountCents) }}</td></tr></tbody>
              <tfoot><tr><td colspan="3">Total</td><td>{{ formatCents(part.cents) }}</td></tr></tfoot>
            </table>
            <p v-else>{{ part.cents > 0 ? `${formatCents(part.cents)} em aberto no período.` : 'Nada em aberto no período.' }}</p>
          </section>
        </template>
        <footer>Feito em {{ formatFinancialDate(new Date()) }}</footer>
      </article>
    </div>
  </Teleport>
</template>

<style scoped>
.finance-report { position: fixed; z-index: 11000; inset: 0; overflow: auto; background: var(--ds-surface-muted); font-family: var(--fonte-principal); color: var(--ds-text); }
.bar { position: sticky; z-index: 1; top: 0; display: flex; justify-content: space-between; gap: var(--ds-space-2); padding: max(var(--ds-space-3), env(safe-area-inset-top, 0px)) var(--ds-space-4) var(--ds-space-3); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface); }
.sheet { display: grid; gap: var(--ds-space-8); box-sizing: border-box; width: min(794px, calc(100% - 32px)); margin: var(--ds-space-6) auto; padding: var(--ds-space-12); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-sm); background: var(--ds-surface); outline: none; }
header { display: flex; justify-content: space-between; gap: var(--ds-space-4); padding-bottom: var(--ds-space-4); border-bottom: 2px solid var(--azul-principal); font-size: var(--ds-font-sm); }
header div { display: grid; gap: 2px; }
header strong { font-size: var(--ds-font-md); font-weight: 600; }
header span, footer, .balance span, section > p { color: var(--ds-text-muted); }
.when { text-align: right; }
h1 { margin: 0; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; }
h2 { margin: 0 0 var(--ds-space-2); font-size: var(--ds-font-base); font-weight: 600; }
h2 small { font-size: var(--ds-font-xs); font-weight: 400; color: var(--ds-text-muted); }
.balance { display: grid; grid-template-columns: 1.4fr 1fr 1fr; align-items: end; gap: var(--ds-space-4); }
.balance div { display: grid; gap: var(--ds-space-1); }
.balance span { display: flex; align-items: center; gap: 6px; font-size: var(--ds-font-sm); }
.balance :is(strong, b) { font-weight: 600; letter-spacing: -0.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }
.balance strong { font-size: 2rem; }
.balance b { font-size: 1.25rem; }
i { width: 8px; height: 8px; border-radius: 50%; }
.in { background: var(--ds-emerald-500); }
.out { background: var(--ds-red-500); }
.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ds-space-8); }
table { width: 100%; border-collapse: collapse; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; }
th, td { padding: 7px 0 7px var(--ds-space-3); border-bottom: 1px solid var(--ds-border); text-align: right; font-weight: 400; white-space: nowrap; }
:is(th, td):first-child { padding-left: 0; text-align: left; white-space: normal; }
:is(th, td).left { text-align: left; white-space: normal; }
th { color: var(--ds-text-muted); }
tfoot td { border: 0; font-weight: 600; }
.warning, section > p { margin: 0; font-size: var(--ds-font-sm); }
footer { font-size: var(--ds-font-xs); }
@media (max-width: 640px) {
  .bar .app-button { height: var(--ds-control-height-md); }
  .sheet { width: 100%; margin: 0; padding: var(--ds-space-5) var(--ds-space-4); border: 0; border-radius: 0; }
  .pair { grid-template-columns: minmax(0, 1fr); }
  .balance { grid-template-columns: 1fr 1fr; }
  .balance div:first-child { grid-column: 1 / -1; }
  section:not(.balance) { overflow-x: auto; }
}
@media print {
  :global(body.is-printing-report > *:not(.finance-report)) { display: none !important; }
  :global(:is(html, body):has(.finance-report)) { overflow: visible !important; height: auto !important; background: none !important; }
  .finance-report { position: static; overflow: visible; background: none; }
  .bar { display: none; }
  .sheet { width: 100%; margin: 0; padding: 0; border: 0; }
  i { print-color-adjust: exact; }
  tfoot { display: table-row-group; } /* o total sai uma vez, não em toda página */
  tr, .balance { break-inside: avoid; }
  h2 { break-after: avoid; }
}
</style>
