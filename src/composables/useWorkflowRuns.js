// Execuções das automações: a primeira parte se atualiza sozinha a cada 5 segundos, as outras entram ao descer a lista.
import { computed, ref, watch } from 'vue'
import api from '@/api/workflows'
import { useWorkflowPolling } from '@/composables/useWorkflowPolling'
import { RUN_GROUPS } from '@/utils/workflowRuns'

const LIMIT = 30
const DAY_EDGES = [[0, 0, 0, 0], [23, 59, 59, 999]]
/** definitionId: computed com a automação escolhida, ou vazio para todas. */
export function useWorkflowRuns(definitionId) {
  const group = ref('') // uma das quatro situações do topo
  const status = ref('all') // uma situação só, escolhida no Filtrar
  const period = ref(null)
  const base = computed(() => {
    const [from, to] = (period.value || []).map((day, i) => { const date = new Date(day); date.setHours(...DAY_EDGES[i]); return date.toISOString() })
    return { ...(definitionId.value && { definitionId: definitionId.value }), ...(from && to && { from, to }) }
  })
  // A API filtra uma situação por vez: as que ficam juntas no topo são buscadas lado a lado.
  const statuses = computed(() => (status.value !== 'all' ? [status.value] : RUN_GROUPS.find(({ key }) => key === group.value)?.statuses || [undefined]))
  const ask = async params => (await api.getRuns({ ...base.value, ...params })).data.data
  async function readPage(page) {
    const parts = await Promise.all(statuses.value.map(one => ask({ page, limit: LIMIT, ...(one && { status: one }) })))
    return { runs: parts.flatMap(({ runs }) => runs), total: parts.reduce((sum, { pagination }) => sum + pagination.total, 0), pages: Math.max(...parts.map(({ pagination }) => pagination.pages)) }
  }

  const key = () => JSON.stringify([base.value, statuses.value])
  const { data, loading, error, refresh } = useWorkflowPolling(key, () => readPage(1))
  const older = ref([])
  const page = ref(1)
  const isMore = ref(false)
  const moreFailed = ref(false)
  let turn = 0
  watch(key, () => { turn += 1; older.value = []; page.value = 1; isMore.value = false; moreFailed.value = false }, { flush: 'sync' })
  const runs = computed(() => {
    const known = new Map([...older.value, ...(data.value?.runs || [])].map(run => [run._id, run])) // a parte nova vale mais
    return [...known.values()].sort((a, b) => String(b.lastActivityAt).localeCompare(String(a.lastActivityAt)))
  })
  const hasMore = computed(() => page.value < (data.value?.pages || 1))
  async function loadMore() {
    if (isMore.value || !hasMore.value) return
    const mine = turn
    isMore.value = true
    moreFailed.value = false
    try {
      const next = await readPage(page.value + 1)
      if (mine !== turn) return
      older.value = [...older.value, ...next.runs]
      page.value += 1
    } catch { if (mine === turn) moreFailed.value = true } finally { if (mine === turn) isMore.value = false }
  }

  // ---- Números do topo ---- Valem para a automação e o período escolhidos; refeitos quando algo muda na lista.
  const counts = ref(null)
  let countTurn = 0
  async function loadCounts() {
    const mine = ++countTurn
    try {
      const [all, completed, failed] = await Promise.all([ask({ limit: 1 }), ask({ limit: 1, status: 'completed' }), ask({ limit: 1, status: 'failed' })])
      if (mine !== countTurn) return
      const done = { active: all.activeCount, completed: completed.pagination.total, failed: failed.pagination.total }
      counts.value = { ...done, stopped: Math.max(0, all.pagination.total - done.active - done.completed - done.failed) }
    } catch { if (mine === countTurn) counts.value ??= {} }
  }
  watch(() => JSON.stringify(base.value), () => { counts.value = null; loadCounts() }, { immediate: true })
  watch(() => (data.value ? data.value.runs.map(({ _id, status: now }) => _id + now).join() : null), (now, before) => { if (now !== null && before !== null) loadCounts() })
  return { group, status, period, runs, counts, loading, error, hasMore, isMore, moreFailed, loadMore, refresh: () => Promise.all([refresh(), loadCounts()]) }
}
