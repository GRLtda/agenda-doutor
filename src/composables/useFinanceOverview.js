// Dados da visão geral do Financeiro. Cada parte carrega e falha sozinha; resposta de um período que já não está na tela é descartada.
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { addDays, addYears } from 'date-fns'
import { getAnalise, getContas, getLucratividadeProcedimentos, getResumo } from '@/api/financeiro'
import { useFinanceFilters } from '@/composables/useFinanceFilters'
import { usePermissions } from '@/composables/usePermissions'
import { apiMessage } from '@/utils/apiError'
import { comparisonFor, isoDay } from '@/utils/financePeriod'

const FAILED = 'Os números não carregaram. Confira sua conexão e tente de novo.'
const DUE_SOON_DAYS = 7
const range = ([start, end]) => ({ startDate: isoDay(start), endDate: isoDay(end) })

export function useFinanceOverview() {
  const { can } = usePermissions()
  const { period, professionalId } = useFinanceFilters({ start: 'startDate', end: 'endDate', names: ['financeiro-resumo'] })
  // data vazia com loading: primeira vez. Com loading e data: trocando de período; `period` continua sendo o dos dados que estão na tela.
  const part = () => reactive({ data: null, period: null, loading: true, error: '' })
  const summary = part()
  const performance = part()
  const todo = part()
  const ahead = part() // { inCents, outCents }: o que ainda falta das contas que vencem no período
  const before = ref(null) // { balanceCents, label }
  let turn = 0

  const person = () => (professionalId.value ? { professionalId: professionalId.value } : {})
  async function fill(target, current, request) {
    Object.assign(target, { loading: true, error: '' })
    const asked = period.value
    try {
      const data = await request()
      if (current === turn) Object.assign(target, { data, period: asked, loading: false })
    } catch (error) {
      if (current === turn) Object.assign(target, { data: null, loading: false, error: apiMessage(error, FAILED) })
    }
  }
  const read = request => request.then(response => response.data.data)

  // O que venceu e o que vence logo não dependem do período: é o que há para resolver hoje.
  async function loadTodo(current) {
    const today = new Date()
    const window = { dueStart: isoDay(addYears(today, -5)), dueEnd: isoDay(addDays(today, DUE_SOON_DAYS)), limit: 1, ...person() }
    const totals = type => read(getContas({ ...window, type })).then(data => data.totals)
    await fill(todo, current, async () => {
      const [receivable, payable] = await Promise.all([totals('RECEIVABLE'), totals('PAYABLE')])
      const late = { status: 'OVERDUE', dueStart: window.dueStart, dueEnd: isoDay(addDays(today, -1)), ...person() }
      const soon = { status: 'OPEN', dueStart: isoDay(today), dueEnd: window.dueEnd, ...person() }
      return [
        { key: 'late-in', title: 'Recebimentos vencidos', cents: receivable.overdueCents, tone: 'late', to: { name: 'financeiro-a-receber', query: late } },
        { key: 'late-out', title: 'Pagamentos vencidos', cents: payable.overdueCents, tone: 'late', to: { name: 'financeiro-a-pagar', query: late } },
        { key: 'soon-in', title: `Para receber em ${DUE_SOON_DAYS} dias`, cents: receivable.openCents - receivable.overdueCents, tone: 'soon', to: { name: 'financeiro-a-receber', query: soon } },
        { key: 'soon-out', title: `Para pagar em ${DUE_SOON_DAYS} dias`, cents: payable.openCents - payable.overdueCents, tone: 'soon', to: { name: 'financeiro-a-pagar', query: soon } },
      ].filter(({ cents }) => cents > 0)
    })
  }

  function loadAhead(current) {
    const [dueStart, dueEnd] = period.value.map(isoDay)
    const open = type => read(getContas({ type, dueStart, dueEnd, limit: 1, ...person() })).then(({ totals }) => totals.openCents || 0)
    ahead.data = null
    return fill(ahead, current, async () => {
      const [inCents, outCents] = await Promise.all([open('RECEIVABLE'), open('PAYABLE')])
      return { inCents, outCents }
    })
  }

  async function loadBefore(current) {
    before.value = null
    const comparison = comparisonFor(period.value)
    if (!comparison) return
    try {
      const { cash } = await read(getResumo({ ...range(comparison.period), ...person() }))
      const hadMovement = cash.receivedCents || cash.paidCents || cash.reversalsCents
      if (current === turn && hadMovement) before.value = { balanceCents: cash.balanceCents, label: comparison.label }
    } catch { /* sem a comparação, a tela continua inteira */ }
  }

  async function load() {
    const current = ++turn
    const params = { ...range(period.value), ...person() }
    const seesValues = can('financeiro.valores')
    fill(performance, current, async () => {
      const [profit, analysis] = await Promise.all([
        seesValues ? read(getLucratividadeProcedimentos(params)) : { procedimentos: [] },
        read(getAnalise(params)),
      ])
      return { profit: profit.procedimentos || [], byProcedure: analysis.revenueByProcedure || [], patients: analysis.topClients || [], kpi: analysis.kpi || {} }
    })
    // A primeira consulta também cria as contas que se repetem: as outras esperam por ela.
    await fill(summary, current, () => read(getResumo(params)))
    if (current !== turn) return
    loadBefore(current)
    loadAhead(current)
    loadTodo(current)
  }
  onMounted(load)
  watch([period, professionalId], load)

  const difference = computed(() => (before.value && summary.data && !summary.loading ? { cents: summary.data.cash.balanceCents - before.value.balanceCents, label: before.value.label } : null))
  return { period, professionalId, summary, performance, todo, ahead, difference, load }
}
