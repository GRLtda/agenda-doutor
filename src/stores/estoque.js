// stores/estoque.js
// Store principal do módulo de estoque com Optimistic UI e rollback

import { usePermissionsStore } from '@/stores/permissions'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import * as estoqueApi from '@/api/estoque'
import { apiMessage } from '@/utils/apiError'
import { useAuthStore } from '@/stores/auth'

export const useEstoqueStore = defineStore('estoque', () => {
    // ─── Estado ───────────────────────────────────────────────────────────────

    // Produtos
    const produtos = ref([])

    // Lotes
    const lotes = ref([])

    // Kits
    const kits = ref([])
    const kitAtual = ref(null)
    const kitsMeta = ref({ total: 0, page: 1, totalPages: 1 })

    // Tudo que as telas de estoque precisam para dizer quanto tem: produtos e lotes com saldo (docs/estoque.md)
    const catalogo = ref(null)
    const recentes = ref(null) // { itens, dias }: movimentações do último mês, para o Resumo

    // Estoque é de uma clínica: ao sair da conta ou trocar de clínica, nada do anterior pode aparecer.
    const auth = useAuthStore()
    const conta = computed(() => {
        const { _id, id, clinic } = auth.user || {}
        return _id || id ? `${_id || id}:${clinic?._id || clinic?.id || clinic || ''}` : ''
    })
    watch(conta, () => {
        catalogo.value = null
        recentes.value = null
        produtos.value = []
        lotes.value = []
        kits.value = []
        sugestaoFEFO.value = null
        lotesDisponiveis.value = []
    }, { flush: 'sync' })

    // Sugestão FEFO
    const sugestaoFEFO = ref(null)

    // Lotes disponíveis para troca manual de lote no atendimento
    const lotesDisponiveis = ref([])
    const loadingLotesDisponiveis = ref(false)

    // Loading states granulares
    const loadingKits = ref(false)
    const loadingAcao = ref(false) // para create/update/delete

    // Erros
    const error = ref(null)

    // ─── Helpers ──────────────────────────────────────────────────────────────

    /**
     * Extrai mensagem de erro da resposta padronizada da API v2
     */
    function extrairMensagemErro(err, fallback) {
        return (
            err.response?.data?.error?.message ||
            err.response?.data?.message ||
            err.message ||
            fallback
        )
    }

    /** Erros por campo da API ({ campo: mensagem }), ou undefined. */
    function errosPorCampo(err) {
        const fields = err.response?.data?.error?.details?.fields
        if (!Array.isArray(fields) || !fields.length) return undefined
        return Object.fromEntries(fields.map(({ field, message }) => [field, message]))
    }

    /**
     * Normaliza resposta da API para sempre retornar um array.
     */
    function normalizarLista(responseData) {
        const dataObj = responseData?.data ?? responseData;
        const raw = dataObj?.items ?? dataObj?.produtos ?? dataObj?.lotes ?? dataObj?.movimentacoes ?? dataObj?.kits ?? dataObj ?? [];
        const arr = Array.isArray(raw) ? raw : (Array.isArray(dataObj) ? dataObj : []);
        // Garante _id em cada item
        return arr.map((item) => ({
            ...item,
            _id: item._id || item.id,
        }))
    }

    function normalizarMeta(responseData, fallback) {
        const dataObj = responseData?.data ?? responseData;
        return dataObj?.pagination ?? dataObj?.meta ?? fallback;
    }

    function normalizarItem(responseData) {
        let item = responseData?.data ?? responseData;
        if (!item) return null;

        // Se for um wrapper { produto: { ... } }, { lote: { ... } }, etc
        if (item.produto) item = item.produto;
        else if (item.lote) item = item.lote;
        else if (item.kit) item = item.kit;
        else if (item.movimentacao) item = item.movimentacao;

        return { ...item, _id: item._id || item.id };
    }

    // ─── CATÁLOGO COMPLETO ────────────────────────────────────────────────────

    /** Todas as páginas de uma lista, até `maximo`. As contas de saldo precisam da lista inteira. */
    async function buscarTudo(buscar, params = {}, maximo = Infinity) {
        const pagina = (page) => buscar({ ...params, page, limit: 100 }).then((response) => response.data)
        const primeira = await pagina(1)
        const paginas = normalizarMeta(primeira, {}).pages || 1
        const outras = await Promise.all(Array.from({ length: Math.min(paginas, maximo) - 1 }, (_, i) => pagina(i + 2)))
        // Um registro pode vir em duas páginas quando a lista muda entre elas: conta uma vez só.
        const itens = new Map([primeira, ...outras].flatMap((resposta) => normalizarLista(resposta)).map((item) => [item._id, item]))
        return { itens: [...itens.values()], completo: paginas <= maximo }
    }

    /** Lista avulsa para uma parte da tela, sem mexer no que as outras telas guardam aqui. */
    async function listar(recurso, params, maximo) {
        const rotas = { lotes: estoqueApi.getLotes, movimentacoes: estoqueApi.getMovimentacoes, kits: estoqueApi.getKits }
        try {
            return { success: true, ...(await buscarTudo(rotas[recurso], params, maximo)) }
        } catch (err) {
            console.error(`[estoque] listar ${recurso}:`, err)
            return { success: false, error: apiMessage(err, 'Não carregou. Confira sua conexão e tente de novo.') }
        }
    }

    async function fetchCatalogo() {
        const dono = conta.value
        try {
            const [listaProdutos, ativos, vencidos] = await Promise.all([
                buscarTudo(estoqueApi.getProdutos),
                buscarTudo(estoqueApi.getLotes, { status: 'ATIVO' }),
                buscarTudo(estoqueApi.getLotes, { status: 'VENCIDO' }),
            ])
            // O lote que venceu bem na hora pode vir nas duas listas.
            const comSaldo = new Map([...ativos.itens, ...vencidos.itens].map((lote) => [lote._id, lote]))
            if (dono !== conta.value) return { success: false, error: '' } // resposta da conta anterior
            catalogo.value = { produtos: listaProdutos.itens, lotes: [...comSaldo.values()] }
            return { success: true }
        } catch (err) {
            console.error('[estoque] fetchCatalogo:', err)
            return { success: false, error: apiMessage(err, 'O estoque não carregou. Confira sua conexão e tente de novo.') }
        }
    }

    // ─── PRODUTOS ─────────────────────────────────────────────────────────────

    async function createProduto(data) {
        loadingAcao.value = true
        error.value = null

        // Garante que produtos.value é um array antes do unshift optimistic
        if (!Array.isArray(produtos.value)) produtos.value = []

        const tempId = `temp_${Date.now()}`
        const otimista = { ...data, _id: tempId, ativo: true, _isTemp: true }
        produtos.value.unshift(otimista)

        try {
            const response = await estoqueApi.createProduto(data)
            const criado = normalizarItem(response.data)

            const idx = produtos.value.findIndex((p) => p._id === tempId)
            if (idx !== -1) produtos.value.splice(idx, 1, criado)

            return { success: true, data: criado }
        } catch (err) {
            console.error('[estoque] createProduto:', err)
            produtos.value = produtos.value.filter((p) => p._id !== tempId)
            error.value = extrairMensagemErro(err, 'Erro ao criar produto')
            return { success: false, error: error.value, fields: errosPorCampo(err) }
        } finally {
            loadingAcao.value = false
        }
    }

    async function updateProduto(id, data) {
        loadingAcao.value = true
        error.value = null

        // Optimistic: salva estado anterior
        const idx = produtos.value.findIndex((p) => p._id === id)
        const anterior = idx !== -1 ? { ...produtos.value[idx] } : null
        if (idx !== -1) produtos.value.splice(idx, 1, { ...anterior, ...data })

        try {
            const response = await estoqueApi.updateProduto(id, data)
            const atualizado = normalizarItem(response.data)
            if (idx !== -1) produtos.value.splice(idx, 1, atualizado)
            return { success: true, data: atualizado }
        } catch (err) {
            console.error('[estoque] updateProduto:', err)
            // Rollback
            if (idx !== -1 && anterior) produtos.value.splice(idx, 1, anterior)
            error.value = extrairMensagemErro(err, 'Erro ao atualizar produto')
            return { success: false, error: error.value, fields: errosPorCampo(err) }
        } finally {
            loadingAcao.value = false
        }
    }

    /** Com saldo ou kit ativo a API recusa até `confirmar`; `impacto` traz a explicação para a confirmação. */
    async function deleteProduto(id, { confirmar = false } = {}) {
        loadingAcao.value = true
        error.value = null

        // Optimistic: remove da lista
        const idx = produtos.value.findIndex((p) => p._id === id)
        const anterior = idx !== -1 ? { ...produtos.value[idx] } : null
        if (idx !== -1) produtos.value.splice(idx, 1)

        try {
            await estoqueApi.deleteProduto(id, { confirmar })
            return { success: true }
        } catch (err) {
            console.error('[estoque] deleteProduto:', err)
            // Rollback
            if (idx !== -1 && anterior) produtos.value.splice(idx, 0, anterior)
            error.value = extrairMensagemErro(err, 'O produto não foi excluído porque a conexão caiu. Tente de novo.')
            const precisaConfirmar = err.response?.data?.error?.code === 'PRODUTO_EM_USO'
            return { success: false, error: error.value, ...(precisaConfirmar && { impacto: error.value }) }
        } finally {
            loadingAcao.value = false
        }
    }

    // ─── LOTES ────────────────────────────────────────────────────────────────

    async function createLote(data) {
        loadingAcao.value = true
        error.value = null

        if (!Array.isArray(lotes.value)) lotes.value = []

        const tempId = `temp_${Date.now()}`
        const otimista = { ...data, _id: tempId, status: 'ATIVO', saldoAtual: data.saldoInicial, _isTemp: true }
        lotes.value.unshift(otimista)

        try {
            const response = await estoqueApi.createLote(data)
            const criado = normalizarItem(response.data)

            const idx = lotes.value.findIndex((l) => l._id === tempId)
            if (idx !== -1) lotes.value.splice(idx, 1, criado)

            return { success: true, data: criado }
        } catch (err) {
            console.error('[estoque] createLote:', err)
            // Rollback
            lotes.value = lotes.value.filter((l) => l._id !== tempId)
            error.value = extrairMensagemErro(err, 'A entrada não foi registrada porque a conexão caiu. Tente de novo.')
            return { success: false, error: error.value, fields: errosPorCampo(err) }
        } finally {
            loadingAcao.value = false
        }
    }

    async function descartarLote(id) {
        loadingAcao.value = true
        error.value = null

        // Optimistic
        const idx = lotes.value.findIndex((l) => l._id === id)
        const anterior = idx !== -1 ? { ...lotes.value[idx] } : null
        if (idx !== -1) lotes.value[idx] = { ...anterior, status: 'DESCARTADO' }

        try {
            const response = await estoqueApi.updateLoteStatus(id, 'DESCARTADO')
            const atualizado = normalizarItem(response.data)
            if (idx !== -1) lotes.value.splice(idx, 1, atualizado)
            return { success: true }
        } catch (err) {
            console.error('[estoque] descartarLote:', err)
            if (idx !== -1 && anterior) lotes.value.splice(idx, 1, anterior)
            error.value = extrairMensagemErro(err, 'Erro ao descartar lote')
            return { success: false, error: error.value }
        } finally {
            loadingAcao.value = false
        }
    }

    // ─── KITS ─────────────────────────────────────────────────────────────────

    async function fetchKits(params = {}) {
        if (!usePermissionsStore().mayRequest('estoque.view')) {
            kits.value = []
            return { success: true }
        }
        loadingKits.value = true
        error.value = null
        try {
            const response = await estoqueApi.getKits(params)
            kits.value = normalizarLista(response.data)
            kitsMeta.value = normalizarMeta(response.data, kitsMeta.value)
            return { success: true }
        } catch (err) {
            console.error('[estoque] fetchKits:', err)
            error.value = extrairMensagemErro(err, 'Erro ao carregar kits')
            kits.value = []
            return { success: false, error: error.value }
        } finally {
            loadingKits.value = false
        }
    }

    async function fetchKit(id) {
        loadingKits.value = true
        error.value = null
        try {
            const response = await estoqueApi.getKit(id)
            kitAtual.value = response.data.data
            return { success: true, data: response.data.data }
        } catch (err) {
            console.error('[estoque] fetchKit:', err)
            error.value = extrairMensagemErro(err, 'Erro ao carregar kit')
            return { success: false, error: error.value }
        } finally {
            loadingKits.value = false
        }
    }

    async function createKit(data) {
        loadingAcao.value = true
        error.value = null

        if (!Array.isArray(kits.value)) kits.value = []

        const tempId = `temp_${Date.now()}`
        const otimista = { ...data, _id: tempId, ativo: true, _isTemp: true }
        kits.value.unshift(otimista)

        try {
            const response = await estoqueApi.createKit(data)
            const criado = normalizarItem(response.data)
            const idx = kits.value.findIndex((k) => k._id === tempId)
            if (idx !== -1) kits.value.splice(idx, 1, criado)
            return { success: true, data: criado }
        } catch (err) {
            console.error('[estoque] createKit:', err)
            kits.value = kits.value.filter((k) => k._id !== tempId)
            error.value = extrairMensagemErro(err, 'O kit não foi criado porque a conexão caiu. Tente de novo.')
            return { success: false, error: error.value, fields: errosPorCampo(err) }
        } finally {
            loadingAcao.value = false
        }
    }

    async function updateKit(id, data) {
        loadingAcao.value = true
        error.value = null
        const idx = kits.value.findIndex((k) => k._id === id)
        const anterior = idx !== -1 ? { ...kits.value[idx] } : null
        if (idx !== -1) kits.value.splice(idx, 1, { ...anterior, ...data })

        try {
            const response = await estoqueApi.updateKit(id, data)
            const atualizado = normalizarItem(response.data)
            if (idx !== -1) kits.value.splice(idx, 1, atualizado)
            if (kitAtual.value?._id === id) kitAtual.value = atualizado
            return { success: true, data: atualizado }
        } catch (err) {
            console.error('[estoque] updateKit:', err)
            if (idx !== -1 && anterior) kits.value.splice(idx, 1, anterior)
            error.value = extrairMensagemErro(err, 'O kit não foi salvo porque a conexão caiu. Tente de novo.')
            return { success: false, error: error.value, fields: errosPorCampo(err) }
        } finally {
            loadingAcao.value = false
        }
    }

    async function deleteKit(id) {
        loadingAcao.value = true
        error.value = null
        const idx = kits.value.findIndex((k) => k._id === id)
        const anterior = idx !== -1 ? { ...kits.value[idx] } : null
        if (idx !== -1) kits.value[idx] = { ...anterior, ativo: false }

        try {
            await estoqueApi.deleteKit(id)
            // Mantém na lista com ativo: false (soft delete)
            return { success: true }
        } catch (err) {
            console.error('[estoque] deleteKit:', err)
            if (idx !== -1 && anterior) kits.value.splice(idx, 1, anterior)
            error.value = extrairMensagemErro(err, 'Erro ao desativar kit')
            return { success: false, error: error.value }
        } finally {
            loadingAcao.value = false
        }
    }

    // ─── MOVIMENTAÇÕES ────────────────────────────────────────────────────────

    async function registrarBaixa(data) {
        loadingAcao.value = true
        error.value = null
        try {
            const response = await estoqueApi.registrarBaixa(data)
            return { success: true, data: response.data.data }
        } catch (err) {
            console.error('[estoque] registrarBaixa:', err)
            error.value = extrairMensagemErro(err, 'Erro ao registrar baixa')
            return { success: false, error: error.value }
        } finally {
            loadingAcao.value = false
        }
    }

    async function registrarBaixaAdministrativa(data) {
        loadingAcao.value = true
        error.value = null
        try {
            const response = await estoqueApi.registrarBaixaAdministrativa(data)
            return { success: true, data: response.data.data }
        } catch (err) {
            console.error('[estoque] registrarBaixaAdministrativa:', err)
            error.value = extrairMensagemErro(err, 'Erro ao registrar baixa administrativa')
            return { success: false, error: error.value, fields: errosPorCampo(err) }
        } finally {
            loadingAcao.value = false
        }
    }

    // ─── LOTES DISPONÍVEIS PARA TROCA MANUAL ───────────────────────────────────

    /**
     * Busca lotes disponíveis (ATIVO, saldo > 0, não vencidos) para um produto.
     * Ordenados por FEFO. Usado no modal de adição de procedimento para troca de lote.
     */
    async function fetchLotesDisponiveis(produtoId) {
        loadingLotesDisponiveis.value = true
        error.value = null
        lotesDisponiveis.value = []
        try {
            const response = await estoqueApi.getLotesDisponiveis(produtoId)
            lotesDisponiveis.value = response.data?.data?.lotes ?? []
            return { success: true, data: lotesDisponiveis.value }
        } catch (err) {
            console.error('[estoque] fetchLotesDisponiveis:', err)
            error.value = extrairMensagemErro(err, 'Erro ao buscar lotes disponíveis')
            return { success: false, error: error.value }
        } finally {
            loadingLotesDisponiveis.value = false
        }
    }

    // ─── SUGESTÃO FEFO ────────────────────────────────────────────────────────

    async function fetchSugestaoFEFO(procedimentoId) {
        loadingAcao.value = true
        error.value = null
        sugestaoFEFO.value = null
        try {
            const response = await estoqueApi.getSugestaoFEFO(procedimentoId)
            sugestaoFEFO.value = response.data.data
            return { success: true, data: response.data.data }
        } catch (err) {
            console.error('[estoque] fetchSugestaoFEFO:', err)
            error.value = extrairMensagemErro(err, 'Erro ao buscar sugestão de consumo')
            return { success: false, error: error.value }
        } finally {
            loadingAcao.value = false
        }
    }

    // ─── DASHBOARD & ALERTAS ──────────────────────────────────────────────────
    // ─── Reset ────────────────────────────────────────────────────────────────

    function resetSugestao() {
        sugestaoFEFO.value = null
    }

    // ─── Exports ──────────────────────────────────────────────────────────────

    return {
        // Estado
        produtos,
        catalogo,
        recentes,
        conta,
        lotes,
        kits,
        kitAtual,
        kitsMeta,
        sugestaoFEFO,
        loadingKits,
        loadingAcao,
        loadingLotesDisponiveis,
        lotesDisponiveis,
        error,

        // Ações — Catálogo completo
        fetchCatalogo,
        listar,

        // Ações — Produtos
        createProduto,
        updateProduto,
        deleteProduto,

        // Ações — Lotes
        createLote,
        descartarLote,

        // Ações — Kits
        fetchKits,
        fetchKit,
        createKit,
        updateKit,
        deleteKit,

        // Ações — Movimentações
        registrarBaixa,
        registrarBaixaAdministrativa,

        // Ações — FEFO
        fetchSugestaoFEFO,
        fetchLotesDisponiveis,

        // Helpers
        resetSugestao,
    }
})
