// Lista do histórico de envios: cresce ao descer, filtra por situação e por paciente e conta cada situação.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { listMessageLogs } from '@/api/crm'
import { apiMessage } from '@/utils/apiError'
import { isUnsure, LOG_GROUPS, type MessageLog } from './messageLog'

const LIMIT = 30
interface Source { status?: string; keep?: (log: MessageLog) => boolean; items: MessageLog[]; page: number; done: boolean }

/** A API filtra uma situação por vez; as que juntam várias leem todas e devolvem na ordem do tempo. */
async function take(sources: Source[], patientId: string, count: number) {
  const taken: MessageLog[] = []
  while (taken.length < count) {
    await Promise.all(sources.map(async source => {
      while (!source.items.length && !source.done) { // uma parte pode não ter nenhuma deste grupo
        const { data } = await listMessageLogs({ page: source.page + 1, limit: LIMIT, status: source.status, patientId })
        source.page += 1
        source.items = source.keep ? data.logs.filter(source.keep) : [...data.logs]
        source.done = !data.logs.length || source.page * LIMIT >= data.total
      }
    }))
    const ready = sources.filter(({ items }) => items.length)
    if (!ready.length) break
    taken.push(ready.reduce((newest, source) => (source.items[0].createdAt > newest.items[0].createdAt ? source : newest)).items.shift()!)
  }
  return taken
}

/** Quantas incertas há entre os erros. A API não conta por motivo, então lê os erros; acima de mil, devolve nada em vez de adivinhar. */
async function countUnsure(patientId?: string) {
  let found = 0
  for (let page = 1; page <= 10; page += 1) {
    const { data } = await listMessageLogs({ page, limit: 100, status: 'ERROR_WHATSAPP', patientId })
    found += data.logs.filter(isUnsure).length
    if (!data.logs.length || page * 100 >= data.total) return found
  }
  return undefined
}

export function useMessageLogs() {
  const group = ref('')
  const patient = ref<{ _id: string; name: string } | null>(null)
  const logs = ref<MessageLog[]>([])
  const counts = ref<Record<string, number> | null>(null)
  const mode = ref('new') // o que está carregando: 'new' troca a lista, 'more' junta a próxima parte, 'quiet' troca sem esconder; vazio, nada
  const error = ref('')
  const hasMore = ref(false)
  let sources: Source[] = []
  let request = 0
  let counting = 0

  async function load(next = 'new') {
    const turn = ++request
    mode.value = next
    error.value = ''
    const wanted = LOG_GROUPS.find(({ key }) => key === group.value)
    const from: Source[] = next === 'more' ? sources : (wanted?.statuses || [undefined]).map(status => ({ status, keep: wanted?.keep, items: [], page: 0, done: false }))
    try {
      const found = await take(from, patient.value?._id || '', next === 'quiet' ? Math.max(LIMIT, logs.value.length) : LIMIT)
      if (turn !== request) return
      const before = next === 'more' ? logs.value : []
      const known = new Set(before.map(({ _id }) => _id)) // chegou mensagem nova enquanto a pessoa descia
      logs.value = [...before, ...found.filter(({ _id }) => !known.has(_id))]
      sources = from
      hasMore.value = from.some(({ items, done }) => items.length || !done)
    } catch (reason) {
      if (turn !== request) return
      error.value = apiMessage(reason, 'Não foi possível buscar o histórico. Tente de novo.')
      if (next === 'new') { logs.value = []; hasMore.value = false }
    }
    mode.value = ''
  }

  async function loadCounts() {
    const turn = ++counting
    const patientId = patient.value?._id
    const count = async (status?: string) => (await listMessageLogs({ limit: 1, status, patientId })).data.total || 0
    try {
      const statuses = [...new Set(LOG_GROUPS.filter(({ rest }) => !rest).flatMap(group => group.statuses))]
      const [total, unsure, ...sums] = await Promise.all([count(), countUnsure(patientId), ...statuses.map(count)])
      if (turn !== counting) return
      const by = Object.fromEntries(statuses.map((status, i) => [status, sums[i] || 0]))
      const known: Record<string, number> = { read: by.READ, delivered: by.DELIVERED, sent: by.SENT, waiting: Math.max(0, total! - statuses.reduce((sum, status) => sum + by[status], 0)) }
      if (unsure !== undefined) Object.assign(known, { failed: by.ERROR_WHATSAPP + by.ERROR_SYSTEM + by.ERROR_INVALID_NUMBER + by.EXPIRED - unsure, other: by.CANCELLED + unsure })
      counts.value = known
    } catch { if (turn === counting) counts.value ??= {} }
  }
  const refresh = () => Promise.all([load(logs.value.length ? 'quiet' : 'new'), loadCounts()])
  watch(group, () => load())
  watch(patient, () => { group.value = ''; load(); loadCounts() })
  onMounted(refresh)
  onUnmounted(() => { request += 1; counting += 1 })
  return { group, patient, logs, counts, mode, error, hasMore, isLoading: computed(() => mode.value === 'new'), load, refresh }
}
