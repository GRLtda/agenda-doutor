// Kits: quantas vezes dá para usar, o que falta e a desativação. docs/estoque.md
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

const api = vi.hoisted(() => ({ getProdutos: vi.fn(), getLotes: vi.fn(), getKits: vi.fn(), getMovimentacoes: vi.fn(), createKit: vi.fn(), updateKit: vi.fn(), deleteKit: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
const proc = vi.hoisted(() => ({ procedures: [{ _id: 'pr1', name: 'Preenchimento' }], fetchProcedures: vi.fn() }))
vi.mock('@/api/estoque', () => api)
vi.mock('@/stores/procedures', () => ({ useProceduresStore: () => proc }))
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
import KitsListView from '@/views/pages/estoque/KitsListView.vue'
import { buttonOf, lot, openStock, page, product, refuse } from './helpers/stock-screen'

const item = (produtoId, nomeProduto, quantidadePadrao) => ({ produtoId, nomeProduto, quantidadePadrao, unidadeMedida: 'UNIDADE' })
const kits = [
  { _id: 'k1', nome: 'Kit Labial', ativo: true, procedimentoId: 'pr1', itens: [item('p1', 'Agulha', 2), item('p2', 'Botox', 1)] },
  { _id: 'k2', nome: 'Kit Rosto', ativo: true, procedimentoId: { _id: 'pr9', name: 'Limpeza' }, itens: [item('p3', 'Cânula', 1)] },
  { _id: 'k3', nome: 'Kit Antigo', ativo: false, procedimentoId: 'pr1', itens: [] },
]
let wrapper
const open = async () => { ({ wrapper } = await openStock(KitsListView, '/estoque/kits')) }
const confirm = async () => { await wrapper.findAll('.confirm-panel button').at(-1).trigger('click'); await flushPromises() }
beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  api.getProdutos.mockResolvedValue(page('produtos', [product('p1', 'Agulha'), product('p2', 'Botox'), product('p3', 'Cânula')]))
  api.getLotes.mockImplementation(({ status }) => Promise.resolve(page('lotes', status === 'VENCIDO' ? [] : [lot('l1', 'p1', 9, 200), lot('l2', 'p2', 30, 200)])))
  api.getKits.mockResolvedValue(page('kits', kits))
})
afterEach(() => wrapper?.unmount())

it('separa o que falta do que está pronto e abre o kit ao lado', async () => {
  await open()
  expect(wrapper.findAll('.list section[aria-label]').map(section => section.attributes('aria-label'))).toEqual(['Falta produto', 'Prontos para usar', 'Inativos'])
  expect(wrapper.get('.kit-detail').text()).toContain('Falta Cânula.')
  await wrapper.findAll('.split-row')[1].trigger('click')
  const detail = wrapper.get('.kit-detail').text()
  expect(detail).toContain('Dá para4usos')
  expect(detail).toContain('Agulha acaba primeiro.')
  expect(detail).toContain('Preenchimento')
  expect(wrapper.get('.kit-detail a').attributes('href')).toBe('/estoque/produtos/p1')
})

it('traz todas as páginas de kits', async () => {
  api.getKits.mockImplementation(({ page: number }) => Promise.resolve(page('kits', [kits[number - 1]], 3)))
  await open()
  expect(wrapper.findAll('.split-row')).toHaveLength(3)
})

it('mostra o motivo da falha, deixa tentar de novo e explica o vazio', async () => {
  api.getKits.mockRejectedValueOnce(new Error('caiu')).mockResolvedValue(page('kits', []))
  await open()
  expect(wrapper.get('[role="alert"]').text()).toContain('Não carregou')
  await buttonOf(wrapper, 'Tentar de novo').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Nenhum kit ainda')
})

it('desativa vários só depois de confirmar, sem deixar marcar o inativo', async () => {
  api.deleteKit.mockResolvedValue({})
  await open()
  await buttonOf(wrapper, 'Selecionar').trigger('click')
  for (const row of wrapper.findAll('.split-row')) await row.trigger('click')
  expect(wrapper.findAll('.split-row').map(row => row.attributes('aria-checked'))).toEqual(['true', 'true', 'false'])
  expect(wrapper.get('.selection-bar').text()).toContain('kits selecionados')
  await wrapper.findAll('.selection-bar button').at(-1).trigger('click')
  expect(wrapper.get('.confirm-panel').text()).toContain('Desativar 2 kits?')
  expect(api.deleteKit).not.toHaveBeenCalled()
  await confirm()
  expect(api.deleteKit.mock.calls).toEqual([['k2'], ['k1']])
  expect(toast.success).toHaveBeenCalledWith('2 kits desativados.')
  expect(wrapper.find('.selection-bar').exists()).toBe(false)
})

it('explica quando a desativação falha', async () => {
  api.deleteKit.mockRejectedValue(refuse(409, { message: 'Este kit está em uso.' }))
  await open()
  await wrapper.get('.kit-detail .dropdown-item.delete').trigger('click')
  await confirm()
  expect(toast.error).toHaveBeenCalledWith('Não foi possível desativar 1 kit. Este kit está em uso.')
})

it('kit novo mostra cada erro no campo e não salva', async () => {
  await open()
  await buttonOf(wrapper, 'Novo kit').trigger('click')
  await wrapper.get('.finish').trigger('click')
  for (const text of ['Informe o nome do kit.', 'Escolha o procedimento deste kit.', 'Escolha o produto.']) expect(wrapper.text()).toContain(text)
  expect(api.createKit).not.toHaveBeenCalled()
})

it('editar manda só o que a API espera e fecha a janela', async () => {
  api.updateKit.mockResolvedValue({ data: { data: { kit: kits[1] } } })
  await open()
  await buttonOf(wrapper, 'Editar').trigger('click')
  await wrapper.get('.finish').trigger('click')
  await flushPromises()
  expect(api.updateKit).toHaveBeenCalledWith('k2', { nome: 'Kit Rosto', descricao: '', procedimentoId: 'pr9', ativo: true, itens: [{ produtoId: 'p3', quantidadePadrao: 1 }] })
  expect(toast.success).toHaveBeenCalledWith('Kit atualizado!')
  expect(wrapper.find('.drawer').exists()).toBe(false)
})
