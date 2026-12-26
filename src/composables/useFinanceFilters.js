// Filtros de Contas e Caixa guardados no endereço: recarregar, voltar ou abrir um link mostra a mesma lista.
import { onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isoDay, monthPeriod } from '@/utils/financePeriod'
import { toDate } from '@/utils/periodLabel'

const one = value => (Array.isArray(value) ? value[0] : value) || ''

/** Link com uma data só: a outra vem do mês atual ou, se ficasse invertida, do mês da data que veio. */
function readPeriod(first, last) {
  const month = monthPeriod(new Date())
  const dates = [first || month[0], last || month[1]]
  if (dates[0] <= dates[1]) return dates
  if (first && last) return month
  return first ? [first, monthPeriod(first)[1]] : [monthPeriod(last)[0], last]
}

/** `start` e `end`: nomes das datas no endereço. `names`: rotas da tela; em outra rota, o endereço não é lido nem mudado. */
export function useFinanceFilters({ start, end, names }) {
  const route = useRoute()
  const router = useRouter()
  const period = ref([])
  const professionalId = ref('')
  const status = ref('')
  const typed = ref('') // o que está no campo de busca
  const search = ref('') // o que já vale para a lista

  function read() {
    const { query } = route
    period.value = readPeriod(toDate(one(query[start])), toDate(one(query[end])))
    professionalId.value = one(query.professionalId)
    status.value = one(query.status)
    typed.value = search.value = one(query.search)
  }
  const toQuery = () => ({
    [start]: isoDay(period.value[0]), [end]: isoDay(period.value[1]),
    ...(status.value && { status: status.value }), ...(professionalId.value && { professionalId: professionalId.value }), ...(search.value && { search: search.value }),
  })
  const isSame = (a, b) => [start, end, 'status', 'professionalId', 'search'].every(key => one(a[key]) === one(b[key]))
  const isHere = () => names.includes(route.name)

  read()
  watch(() => route.query, query => { if (isHere() && !isSame(query, toQuery())) read() })
  watch([period, professionalId, status, search], () => { if (isHere() && !isSame(route.query, toQuery())) router.replace({ query: toQuery() }) }, { immediate: true, flush: 'post' })
  let timer
  watch(typed, text => { clearTimeout(timer); timer = setTimeout(() => { search.value = text.trim() }, 300) })
  onUnmounted(() => clearTimeout(timer))
  return { period, professionalId, status, typed, search }
}
