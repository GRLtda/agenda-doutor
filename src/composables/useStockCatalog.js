// Produtos e lotes com saldo, prontos para as telas de estoque. Quem já abriu uma delas vê o que tinha enquanto o novo chega.
import { computed, onMounted, ref, watch } from 'vue'
import { useEstoqueStore } from '@/stores/estoque'
import { buildCatalog } from '@/utils/stock'

export function useStockCatalog() {
  const store = useEstoqueStore()
  const catalog = computed(() => buildCatalog(store.catalogo || {}))
  const products = computed(() => catalog.value.products)
  const lots = computed(() => catalog.value.lots)
  const failed = ref('')
  const isLoading = ref(!store.catalogo)
  const isFresh = ref(false) // já chegou resposta nova nesta visita: só então dá para dizer que algo não existe
  async function load() {
    failed.value = ''
    isLoading.value = !store.catalogo
    const owner = store.conta
    const { success, error } = await store.fetchCatalogo()
    if (owner !== store.conta) return false // a conta mudou no meio: quem responde é a busca nova
    // Com a lista já na tela, uma falha ao atualizar não apaga nada.
    if (!success && !store.catalogo) failed.value = error
    isLoading.value = false
    if (success) isFresh.value = true
    return success
  }
  onMounted(load)
  watch(() => store.conta, conta => { isFresh.value = false; if (conta) load() }) // trocou de clínica com a tela aberta
  return { products, lots, isLoading, isFresh, failed, load }
}
