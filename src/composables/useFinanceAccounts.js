// Lista de contas que cresce ao descer, com as somas do período. Resposta de um filtro que já mudou é descartada.
import { computed, onUnmounted, ref, watch } from 'vue'
import { getContas } from '@/api/financeiro'
import { accountRequests } from '@/utils/accounts'
import { apiMessage } from '@/utils/apiError'
import { isoDay } from '@/utils/financePeriod'

const LIMIT = 30
const read = request => request.then(response => response.data.data)

export function useFinanceAccounts({ type, period, professionalId, status, search }) {
  const records = ref([])
  const totals = ref(null) // null: carregando; vazio: não carregou
  const mode = ref('new') // 'new' troca a lista, 'more' junta a próxima parte, 'quiet' atualiza no lugar; vazio, nada
  const error = ref('')
  const pending = ref([]) // pedidos que ainda faltam: { params, keep, page }
  const isLoading = computed(() => mode.value === 'new')
  const hasMore = computed(() => pending.value.length > 0)
  let turn = 0

  const scope = () => ({ type: type.value, ...(professionalId.value && { professionalId: professionalId.value }), ...(search.value && { search: search.value }) })
  // As somas não mudam com a situação escolhida: só são pedidas de novo quando muda o resto.
  const totalsParams = () => ({ ...scope(), dueStart: isoDay(period.value[0]), dueEnd: isoDay(period.value[1]), limit: 1 })
  const isKnown = () => known === JSON.stringify(totalsParams())
  let known = ''
  let totalsTurn = 0
  async function loadTotals() {
    const current = ++totalsTurn
    const params = totalsParams()
    try {
      const data = await read(getContas(params))
      if (current === totalsTurn) { totals.value = data.totals || {}; known = JSON.stringify(params) }
    } catch { if (current === totalsTurn) { totals.value = {}; known = '' } }
  }

  async function load(next = 'new') {
    const current = ++turn
    const isMore = next === 'more'
    const plan = isMore ? pending.value.map(item => ({ ...item })) : accountRequests(status.value, period.value).map(item => ({ ...item, page: 1 }))
    const found = isMore ? [...records.value] : []
    const goal = isMore ? found.length + LIMIT : next === 'quiet' ? Math.max(LIMIT, records.value.length) : LIMIT
    mode.value = next
    error.value = ''
    if (next === 'new') { records.value = []; if (!isKnown()) totals.value = null }
    // As somas esperam a primeira resposta: é ela que cria as contas que se repetem.
    let needsTotals = !isMore && (next === 'quiet' || !isKnown())
    try {
      while (plan.length && found.length < goal) {
        const [step] = plan
        const { contas = [], pagination = {} } = await read(getContas({ ...scope(), sort: 'dueDate', ...step.params, page: step.page, limit: LIMIT }))
        if (current !== turn) return
        if (needsTotals) { needsTotals = false; loadTotals() }
        const ids = new Set(found.map(({ _id }) => _id))
        found.push(...contas.filter(account => !ids.has(account._id) && (!step.keep || step.keep(account))))
        if (step.page < (pagination.pages || 1)) step.page += 1
        else plan.shift()
        // O que já chegou aparece enquanto o resto vem.
        if (next !== 'quiet' && found.length) { records.value = [...found]; pending.value = plan.map(item => ({ ...item })); mode.value = 'more' }
      }
      records.value = found
      pending.value = plan
    } catch (reason) {
      if (current !== turn) return
      error.value = apiMessage(reason, 'Confira sua conexão e tente de novo.')
    }
    if (needsTotals) loadTotals()
    mode.value = ''
  }
  watch([type, period, professionalId, status, search], () => load(), { immediate: true })
  onUnmounted(() => { turn += 1; totalsTurn += 1 })
  return { records, totals, mode, error, isLoading, hasMore, load }
}
