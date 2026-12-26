// Movimentos do caixa, do mais novo para o mais antigo, com os totais do período e de cada dia vindos da API.
import { computed, onUnmounted, ref, watch } from 'vue'
import { getCaixa, getResumo } from '@/api/financeiro'
import { apiMessage } from '@/utils/apiError'
import { isoDay } from '@/utils/financePeriod'

const LIMIT = 40
const read = request => request.then(response => response.data.data)

export function useCashMovements({ period, professionalId }) {
  const records = ref([])
  const total = ref(0)
  const cash = ref(null) // null: carregando; vazio: não carregou
  const mode = ref('new')
  const error = ref('')
  const isLoading = computed(() => mode.value === 'new')
  const hasMore = computed(() => records.value.length < total.value)
  let page = 0
  let turn = 0

  const scope = () => ({ startDate: isoDay(period.value[0]), endDate: isoDay(period.value[1]), ...(professionalId.value && { professionalId: professionalId.value }) })
  let totalsTurn = 0
  async function loadTotals() {
    const current = ++totalsTurn
    try {
      const data = await read(getResumo(scope()))
      if (current === totalsTurn) cash.value = data.cash || {}
    } catch { if (current === totalsTurn) cash.value = {} }
  }
  async function load(next = 'new') {
    const current = ++turn
    const isMore = next === 'more'
    mode.value = next
    error.value = ''
    if (next === 'new') { records.value = []; total.value = 0; cash.value = null }
    if (!isMore) loadTotals()
    try {
      // Atualizar no lugar traz de novo todas as partes já abertas.
      const pages = next === 'quiet' ? Math.max(1, page) : 1
      let found = isMore ? records.value : []
      let last = isMore ? page : 0
      let count = 0
      for (let i = 0; i < pages; i += 1) {
        const { movimentos = [], pagination = {} } = await read(getCaixa({ ...scope(), page: last + 1, limit: LIMIT }))
        if (current !== turn) return
        const ids = new Set(found.map(({ _id }) => _id))
        found = [...found, ...movimentos.filter(({ _id }) => !ids.has(_id))]
        last += 1
        count = movimentos.length ? pagination.total || 0 : found.length // página vazia: não há mais nada
      }
      records.value = found
      total.value = count
      page = last
    } catch (reason) {
      if (current !== turn) return
      error.value = apiMessage(reason, 'Confira sua conexão e tente de novo.')
    }
    mode.value = ''
  }
  watch([period, professionalId], () => load(), { immediate: true })
  onUnmounted(() => { turn += 1; totalsTurn += 1 })
  return { records, cash, mode, error, isLoading, hasMore, load }
}
