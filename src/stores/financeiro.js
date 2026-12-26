// Gravações do Financeiro (contas, baixas, comprovantes) e categorias. As listas ficam em composables/useFinance*.js.
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as api from '@/api/financeiro'

const unwrap = response => response?.data?.data ?? response?.data ?? {}
const messageOf = (err, fallback) => err.response?.data?.error?.message || err.response?.data?.message || fallback
/** Erros por campo da API ({ campo: mensagem }), ou undefined. */
function fieldsOf(err) {
  const fields = err.response?.data?.error?.details?.fields
  return Array.isArray(fields) && fields.length ? Object.fromEntries(fields.map(({ field, message }) => [field, message])) : undefined
}
/** Toda ação devolve { success, data } ou { success: false, error, fields }. */
async function attempt(action, fallback) {
  try {
    return { success: true, data: unwrap(await action()) }
  } catch (err) {
    return { success: false, error: messageOf(err, fallback), fields: fieldsOf(err) }
  }
}

export const useFinanceiroStore = defineStore('financeiroV2', () => {
  const categorias = ref([])
  const loadingCategorias = ref(false)
  const loadingAcao = ref(false)
  const categoriasReceita = computed(() => categorias.value.filter(({ type }) => ['REVENUE', 'BOTH'].includes(type)))
  const categoriasDespesa = computed(() => categorias.value.filter(({ type }) => ['EXPENSE', 'BOTH'].includes(type)))

  async function during(flag, ...args) {
    flag.value = true
    try { return await attempt(...args) } finally { flag.value = false }
  }

  // ---- Contas ----
  const createConta = async (data, key) => {
    const result = await during(loadingAcao, () => api.createConta(data, key), 'A conta não foi criada porque a conexão caiu. Tente de novo.')
    return result.success ? { ...result, data: result.data.conta ?? result.data } : result
  }
  const updateConta = (id, data) => during(loadingAcao, () => api.updateConta(id, data), 'A conta não foi salva porque a conexão caiu. Tente de novo.')
  const deleteConta = (id, scope = 'ONE') => during(loadingAcao, () => api.deleteConta(id, scope), 'A conta não foi excluída porque a conexão caiu. Tente de novo.')

  // ---- Baixas e comprovantes ----
  const registrarBaixa = (id, data) => during(loadingAcao, () => api.createBaixa(id, data), 'Não foi registrado porque a conexão caiu. Tente de novo.')
  const estornarBaixa = (id, data = {}) => during(loadingAcao, () => api.estornarBaixa(id, data), 'O estorno não foi feito porque a conexão caiu. Tente de novo.')
  const enviarComprovante = (id, file) => attempt(() => api.uploadComprovante(id, file), 'O comprovante não foi enviado porque a conexão caiu. Tente de novo.')
  const abrirComprovante = id => attempt(() => api.getComprovante(id), 'Não foi possível abrir o comprovante porque a conexão caiu. Tente de novo.')

  // ---- Categorias ----
  async function fetchCategorias(params = {}) {
    const result = await during(loadingCategorias, () => api.getCategorias(params), 'As categorias não carregaram.')
    const list = result.data?.categorias ?? result.data
    categorias.value = Array.isArray(list) ? list : []
    return result
  }
  async function createCategoria(data) {
    const result = await during(loadingCategorias, () => api.createCategoria(data), 'A categoria não foi criada porque a conexão caiu. Tente de novo.')
    if (!result.success) return result
    const categoria = result.data.categoria ?? result.data.category ?? result.data
    if (categoria?._id && !categorias.value.some(({ _id }) => _id === categoria._id)) categorias.value.push(categoria)
    return { success: true, data: categoria }
  }
  async function updateCategoria(id, data) {
    const result = await during(loadingCategorias, () => api.updateCategoria(id, data), 'A categoria não foi renomeada porque a conexão caiu. Tente de novo.')
    if (!result.success) return result
    categorias.value = categorias.value.map(item => (item._id === id ? { ...item, ...result.data.categoria } : item))
    return { success: true, data: result.data.categoria }
  }
  async function deleteCategoria(id) {
    const result = await during(loadingCategorias, () => api.deleteCategoria(id), 'A categoria não foi excluída porque a conexão caiu. Tente de novo.')
    if (result.success) categorias.value = categorias.value.filter(({ _id }) => _id !== id)
    return result
  }

  return {
    categorias, categoriasReceita, categoriasDespesa, loadingCategorias, loadingAcao,
    createConta, updateConta, deleteConta, registrarBaixa, estornarBaixa, enviarComprovante, abrirComprovante,
    fetchCategorias, createCategoria, updateCategoria, deleteCategoria,
  }
})
