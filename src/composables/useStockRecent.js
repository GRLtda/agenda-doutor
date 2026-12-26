// O que entrou e saiu nos últimos 30 dias: base de "quanto tempo ainda dura" e das últimas saídas do Resumo.
import { computed, onMounted, ref, watch } from 'vue'
import { useEstoqueStore } from '@/stores/estoque'

const DAYS = 30
const MAX_PAGES = 5 // clínica com mais de 500 registros no mês: vale o ritmo dos dias que couberam
export function useStockRecent() {
  const store = useEstoqueStore()
  const moves = computed(() => store.recentes?.itens || null)
  const days = computed(() => store.recentes?.dias || DAYS)
  const failed = ref('')
  async function load() {
    failed.value = ''
    const now = new Date()
    const owner = store.conta
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS + 1)
    const result = await store.listar('movimentacoes', { dataInicio: start.toISOString() }, MAX_PAGES)
    if (owner !== store.conta) return false // resposta da conta anterior
    if (!result.success) { if (!moves.value) failed.value = result.error; return false }
    const oldest = result.itens.at(-1)
    store.recentes = { itens: result.itens, dias: result.completo || !oldest ? DAYS : Math.max(1, (now - new Date(oldest.createdAt)) / 86400000) }
    return true
  }
  onMounted(load)
  watch(() => store.conta, account => { if (account) load() })
  return { moves, days, failed, load }
}
