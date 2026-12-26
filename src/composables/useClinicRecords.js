// Dados das listas da clínica: números por situação, busca e a lista que cresce ao descer.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { apiMessage } from '@/utils/apiError'

const LIMIT = 30
/**
 * fetchPage(page, limit, status, search) devolve { data: { data, total } }, como as listas da API.
 * status: uma situação, 'Ativos' (sem as vencidas) ou 'Todos'.
 */
export function useClinicRecords({ fetchPage, situations, failText, status: first = 'Todos' }) {
  const status = ref(first)
  const search = ref('')
  const records = ref([])
  const total = ref(0)
  const mode = ref('new') // o que está carregando: 'new' troca a lista, 'more' junta a próxima parte, 'quiet' atualiza no lugar; vazio, nada
  const error = ref('')
  const counts = ref(null)
  const isLoading = computed(() => mode.value === 'new')
  const hasMore = computed(() => records.value.length < total.value)
  let request = 0
  let asked = ''
  let timer

  async function load(next = 'new') {
    clearTimeout(timer)
    const turn = ++request
    const text = search.value.trim()
    asked = `${status.value} ${text}`
    mode.value = next
    error.value = ''
    const loaded = next === 'new' ? 0 : records.value.length
    const [page, limit] = next === 'quiet' ? [1, Math.min(100, Math.max(LIMIT, loaded))] : [Math.floor(loaded / LIMIT) + 1, LIMIT]
    try {
      const { data } = await fetchPage(page, limit, status.value, text)
      if (turn !== request) return
      const before = next === 'more' ? records.value : []
      const known = new Set(before.map(({ _id }) => _id))
      records.value = [...before, ...data.data.filter(({ _id }) => !known.has(_id))]
      total.value = data.total || 0
    } catch (reason) {
      if (turn !== request) return
      error.value = apiMessage(reason, failText)
      if (next === 'new') { records.value = []; total.value = 0 }
    }
    mode.value = ''
  }
  // Os números são da clínica toda e não mudam com a busca.
  async function loadCounts() {
    try {
      const totals = await Promise.all(situations.map(({ key }) => fetchPage(1, 1, key, '')))
      counts.value = Object.fromEntries(situations.map(({ key }, i) => [key, totals[i].data.total || 0]))
    } catch { counts.value ??= {} }
  }
  const refresh = () => Promise.all([load(records.value.length ? 'quiet' : 'new'), loadCounts()])
  const hasChanged = () => asked !== `${status.value} ${search.value.trim()}`
  watch(status, () => { if (hasChanged()) load() })
  watch(search, () => { clearTimeout(timer); timer = setTimeout(() => { if (hasChanged()) load() }, 300) })
  onMounted(() => { load(); loadCounts() })
  onUnmounted(() => { clearTimeout(timer); request += 1 })
  return { status, search, records, mode, error, counts, isLoading, hasMore, load, loadCounts, refresh }
}
