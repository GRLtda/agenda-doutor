// Resumo, Produtos, Lotes e Movimentações. docs/estoque.md
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

const api = vi.hoisted(() => ({ getProdutos: vi.fn(), getLotes: vi.fn(), getMovimentacoes: vi.fn(), getKits: vi.fn(), updateLoteStatus: vi.fn(), updateProduto: vi.fn(), createLote: vi.fn(), registrarBaixaAdministrativa: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('@/api/estoque', () => api)
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
import Dashboard from '@/views/pages/estoque/EstoqueDashboardView.vue'
import Lotes from '@/views/pages/estoque/LotesListView.vue'
import Movimentacoes from '@/views/pages/estoque/MovimentacoesView.vue'
import Produtos from '@/views/pages/estoque/ProdutosListView.vue'
import { useAuthStore } from '@/stores/auth'
import { useEstoqueStore } from '@/stores/estoque'
import { usePermissionsStore } from '@/stores/permissions'
import { buttonOf, lot, openStock, page, product } from './helpers/stock-screen'

const products = [product('p1', 'Agulha'), product('p2', 'Botox'), product('p3', 'Cânula')]
const lots = [lot('l1', 'p1', 50, 200), lot('l2', 'p2', 4, 12), lot('l3', 'p1', 3, -5)]
let wrapper
let router
const open = async (view, path) => ({ wrapper, router } = await openStock(view, path))
beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  api.getProdutos.mockResolvedValue(page('produtos', products))
  api.getLotes.mockImplementation(({ status }) => Promise.resolve(page('lotes', status === 'VENCIDO' ? [] : lots)))
  api.getMovimentacoes.mockResolvedValue(page('movimentacoes', []))
})
afterEach(() => wrapper?.unmount())

it('o resumo junta vencido, em falta e a vencer, e cada linha leva ao produto', async () => {
  await open(Dashboard, '/estoque')
  const names = wrapper.findAll('.stock-attention section').map(section => [section.attributes('aria-label'), section.find('strong').text()])
  expect(names).toEqual([['Vencidos', 'Agulha'], ['Sem estoque', 'Cânula'], ['Abaixo do mínimo', 'Botox'], ['A vencer', 'Botox']])
  expect(wrapper.get('.stock-attention a.row').attributes('href')).toBe('/estoque/produtos/p1')
})

it('o resumo não inventa zero quando a consulta falha, e deixa tentar de novo', async () => {
  api.getProdutos.mockRejectedValueOnce(new Error('caiu'))
  await open(Dashboard, '/estoque')
  expect(wrapper.get('[role="alert"]').text()).toContain('Não carregou')
  expect(wrapper.find('.stock-attention').exists()).toBe(false)
  await buttonOf(wrapper, 'Tentar de novo').trigger('click')
  await flushPromises()
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  expect(wrapper.text()).toContain('Botox')
})

it('o saldo usa todas as páginas de produtos', async () => {
  api.getProdutos.mockImplementation(({ page: number }) => Promise.resolve(page('produtos', [products[number - 1]], 3)))
  await open(Produtos, '/estoque/produtos')
  expect(wrapper.findAll('.split-row')).toHaveLength(3)
})

it('o endereço antigo do produto abre o produto certo', async () => {
  await open(Produtos, '/estoque/produtos/p2')
  expect(wrapper.get('.product-detail h2').text()).toBe('Botox')
  expect(wrapper.get('.split-row.is-current').text()).toContain('Botox')
  expect(api.getMovimentacoes).toHaveBeenCalledWith(expect.objectContaining({ produtoId: 'p2' }))
})

it('endereço de produto que não existe avisa e volta para a lista', async () => {
  await open(Produtos, '/estoque/produtos/sumiu')
  expect(toast.error).toHaveBeenCalledWith('Produto não encontrado.')
  expect(router.currentRoute.value.fullPath).toBe('/estoque/produtos')
})

it('Produtos abre com o estoque já guardado de outra tela', async () => {
  await open(Dashboard, '/estoque')
  const { catalogo } = useEstoqueStore()
  wrapper.unmount()
  // A loja nova recebe o guardado antes de a tela montar: a primeira pintura já tem produto aberto.
  const { createPinia, setActivePinia } = await import('pinia')
  const { mount } = await import('@vue/test-utils')
  const pinia = createPinia()
  setActivePinia(pinia)
  useEstoqueStore().catalogo = catalogo
  usePermissionsStore().$patch({ permissions: [] })
  wrapper = mount(Produtos, { global: { plugins: [pinia, router], stubs: { Teleport: true } } })
  expect(wrapper.find('.product-detail').exists()).toBe(true)
})

it('os números filtram a lista e a busca sem resultado se explica', async () => {
  await open(Produtos, '/estoque/produtos')
  await wrapper.findAll('.overview button').find(button => button.text().includes('Abaixo')).trigger('click')
  expect(wrapper.findAll('.split-row').map(row => row.get('strong').text())).toEqual(['Botox'])
  await wrapper.get('.products button[aria-label="Buscar produto"]').trigger('click')
  await wrapper.get('.products input').setValue('zzz')
  expect(wrapper.get('.stock-note').text()).toContain('Nada com “zzz” no que está filtrado.')
})

it('lotes ficam por validade; o vencido pode ser descartado, com confirmação', async () => {
  api.updateLoteStatus.mockResolvedValue({ data: { data: { lote: lots[2] } } })
  await open(Lotes, '/estoque/lotes')
  expect(wrapper.findAll('li.lot').map(row => row.get('a').text())).toEqual(['Agulha', 'Botox', 'Agulha'])
  const [expired, soon] = wrapper.findAll('li.lot')
  expect(expired.text()).not.toContain('Dar baixa')
  expect(soon.text()).toContain('Dar baixa')
  await expired.get('.dropdown-item.delete').trigger('click')
  expect(api.updateLoteStatus).not.toHaveBeenCalled()
  await wrapper.findAll('.confirm-panel button').at(-1).trigger('click')
  await flushPromises()
  expect(api.updateLoteStatus).toHaveBeenCalledWith('l3', 'DESCARTADO')
  expect(toast.success).toHaveBeenCalledWith('Lote descartado.')
})

it('movimentações mostram o dia, o sinal e quem fez; o filtro de produto vem do endereço', async () => {
  const move = (_id, tipo, quantidade) => ({ _id, tipo, quantidade, createdAt: new Date().toISOString(), produto: { _id: 'p2', nome: 'Botox', unidadeMedida: 'UNIDADE' }, usuario: { nome: 'Ana Souza' } })
  api.getMovimentacoes.mockResolvedValue(page('movimentacoes', [move('m1', 'ENTRADA', 5), move('m2', 'SAIDA_USO', 2)]))
  await open(Movimentacoes, '/estoque/movimentacoes?produto=p2')
  expect(api.getMovimentacoes).toHaveBeenCalledWith(expect.objectContaining({ produtoId: 'p2' }))
  expect(wrapper.findAll('.moves section')).toHaveLength(1)
  expect(wrapper.get('.moves h3').text()).toContain('Hoje')
  const rows = wrapper.findAll('.moves li').map(row => row.text())
  expect(rows[0]).toContain('+5')
  expect(rows[1]).toMatch(/[-−–]2/)
  await wrapper.get('.applied-filters button, [class*="applied"] button').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/estoque/movimentacoes')
})

/** Muda o que a API devolve depois da ação e conclui a janela aberta. */
async function finish(after) {
  api.getLotes.mockImplementation(({ status }) => Promise.resolve(page('lotes', status === 'VENCIDO' ? [] : after)))
  await wrapper.get('.finish').trigger('click')
  await flushPromises()
}
const filterBy = text => wrapper.findAll('.overview button').find(button => button.text().includes(text)).trigger('click')
const opened = () => wrapper.get('.product-detail h2').text()

it('depois da entrada o mesmo produto continua aberto, e o filtro só sai se o esconderia', async () => {
  api.createLote.mockResolvedValue({ data: { data: { lote: lots[1] } } })
  const scrolled = []
  Element.prototype.scrollIntoView = function () { scrolled.push(this.dataset.product) }
  await open(Produtos, '/estoque/produtos')
  await filterBy('Abaixo')
  const enter = async after => {
    await buttonOf(wrapper, 'Entrada').trigger('click')
    const [number, date, amount] = wrapper.findAll('.drawer input')
    await number.setValue('N1')
    await date.setValue('2099-01-01')
    await amount.setValue('2')
    await finish(after)
  }
  await enter([...lots, lot('l9', 'p2', 2, 300)]) // 6 de 10: segue abaixo do mínimo
  expect(opened()).toBe('Botox')
  expect(wrapper.findAll('.split-row')).toHaveLength(1)
  await enter([...lots, lot('l9', 'p2', 40, 300)]) // passou do mínimo
  expect(opened()).toBe('Botox')
  expect(wrapper.findAll('.split-row')).toHaveLength(3)
  expect(scrolled.at(-1)).toBe('p2')
  delete Element.prototype.scrollIntoView
})

it('depois da baixa e do descarte o mesmo produto continua aberto', async () => {
  api.registrarBaixaAdministrativa.mockResolvedValue({ data: { data: {} } })
  api.updateLoteStatus.mockResolvedValue({ data: { data: { lote: lots[1] } } })
  await open(Produtos, '/estoque/produtos/p1')
  await filterBy('Em dia')
  await buttonOf(wrapper, 'Baixa').trigger('click')
  wrapper.findAllComponents({ name: 'StyledSelect' })[1].vm.$emit('update:modelValue', 'l1')
  await buttonOf(wrapper, 'Avaria').trigger('click')
  await wrapper.get('.drawer input[inputmode]').setValue('45')
  await finish([lot('l1', 'p1', 5, 200), lots[1], lots[2]])
  expect(api.registrarBaixaAdministrativa).toHaveBeenCalledWith(expect.objectContaining({ loteId: 'l1', quantidade: 45, motivo: 'AVARIA' }))
  expect(opened()).toBe('Agulha')

  await wrapper.get('.product-detail .is-expired .discard').trigger('click')
  const question = wrapper.get('.confirm-panel').text()
  expect(question).toContain('Agulha: 3 unidades vencidas serão descartadas.')
  expect(question).toContain('não aparece em Movimentações')
  api.getLotes.mockImplementation(({ status }) => Promise.resolve(page('lotes', status === 'VENCIDO' ? [] : [lots[1]])))
  await wrapper.findAll('.confirm-panel button').at(-1).trigger('click')
  await flushPromises()
  expect(opened()).toBe('Agulha')
})

it('lote descartado aparece sem saldo', async () => {
  await open(Lotes, '/estoque/lotes')
  api.getLotes.mockImplementation(({ status }) => Promise.resolve(page('lotes', status === 'DESCARTADO' ? [lot('l8', 'p1', 12, 50, { status, produto: products[0] })] : [])))
  await buttonOf(wrapper, 'Ver os que acabaram').trigger('click')
  await flushPromises()
  expect(wrapper.get('li.lot').text()).toContain('Agulha')
  expect(wrapper.get('li.lot .amount').text()).toBe('')
})

it('no celular o resumo mostra 5 por grupo e abre o resto no lugar', async () => {
  vi.stubGlobal('matchMedia', query => ({ matches: query.includes('max-width'), media: query, addEventListener() {}, removeEventListener() {} }))
  api.getProdutos.mockResolvedValue(page('produtos', Array.from({ length: 7 }, (_, i) => product(`n${i}`, `Item ${i}`))))
  await open(Dashboard, '/estoque')
  expect(wrapper.findAll('.stock-attention a.row')).toHaveLength(5)
  await buttonOf(wrapper, 'Ver os 7').trigger('click')
  expect(wrapper.findAll('.stock-attention a.row')).toHaveLength(7)
  vi.unstubAllGlobals()
})

it('sair da conta ou trocar de clínica esvazia o estoque, e resposta atrasada não volta', async () => {
  await open(Dashboard, '/estoque')
  const store = useEstoqueStore()
  const auth = useAuthStore()
  auth.user = { _id: 'u1', clinic: { _id: 'c1' } }
  await flushPromises()
  expect(store.catalogo.produtos).toHaveLength(3)
  expect(store.recentes).not.toBeNull()
  let answer
  api.getProdutos.mockReturnValueOnce(new Promise(done => { answer = done }))
  const late = store.fetchCatalogo()
  auth.user = null
  expect([store.catalogo, store.recentes]).toEqual([null, null])
  answer(page('produtos', products))
  await late
  await flushPromises()
  expect(store.catalogo).toBeNull()
  auth.user = { _id: 'u1', clinic: { _id: 'c2' } }
  await flushPromises()
  expect(store.catalogo.produtos).toHaveLength(3)
})

it('registro repetido entre páginas conta uma vez só', async () => {
  api.getLotes.mockImplementation(({ status }) => Promise.resolve(page('lotes', status === 'VENCIDO' ? [] : lots, 2)))
  await open(Produtos, '/estoque/produtos/p1')
  expect(wrapper.get('.balance strong').text()).toBe('50')
})
