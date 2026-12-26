// Exclusão com impacto, lote repetido e quantidade quebrada. docs/estoque.md
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.hoisted(() => ({ getProdutos: vi.fn(), getLotes: vi.fn(), getMovimentacoes: vi.fn(), getKits: vi.fn(), deleteProduto: vi.fn(), createLote: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('@/api/estoque', () => api)
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
import ProdutosListView from '@/views/pages/estoque/ProdutosListView.vue'
import FormLote from '@/components/estoque/EstoqueFormLote.vue'
import { useEstoqueStore } from '@/stores/estoque'
import { createPinia, setActivePinia } from 'pinia'
import { openStock, page, product, refuse } from './helpers/stock-screen'

const produto = product('p1', 'Seringa')
let wrapper
beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  api.getProdutos.mockResolvedValue(page('produtos', [produto]))
  api.getLotes.mockResolvedValue(page('lotes', []))
  api.getMovimentacoes.mockResolvedValue(page('movimentacoes', []))
})
afterEach(() => wrapper?.unmount())

const dialogButton = (label) => wrapper.findAll('.confirm-panel button').find((button) => button.text() === label)

it('produto em uso mostra o impacto e só exclui depois de confirmar de novo', async () => {
  const impacto = 'Este produto tem saldo de 5 em 1 lote. Se excluir, ele deixa de aparecer nas baixas e nos kits.'
  api.deleteProduto.mockRejectedValueOnce(refuse(409, { code: 'PRODUTO_EM_USO', message: impacto })).mockResolvedValueOnce({})
  ;({ wrapper } = await openStock(ProdutosListView, '/estoque/produtos'))
  await wrapper.get('.dropdown-item.delete').trigger('click')
  await dialogButton('Excluir').trigger('click')
  await flushPromises()
  expect(wrapper.get('.confirm-panel').text()).toContain(impacto)
  expect(wrapper.findAll('.split-row')).toHaveLength(1)
  expect(toast.error).not.toHaveBeenCalled()

  await dialogButton('Excluir mesmo assim').trigger('click')
  await flushPromises()
  expect(api.deleteProduto.mock.calls).toEqual([['p1', { confirmar: false }], ['p1', { confirmar: true }]])
  expect(toast.success).toHaveBeenCalledWith('Produto excluído.')
  expect(wrapper.find('.confirm-panel').exists()).toBe(false)
})

it('cancelar não exclui nada', async () => {
  ;({ wrapper } = await openStock(ProdutosListView, '/estoque/produtos'))
  await wrapper.get('.dropdown-item.delete').trigger('click')
  await dialogButton('Cancelar').trigger('click')
  expect(api.deleteProduto).not.toHaveBeenCalled()
})

it('entrada recusa quantidade quebrada e mostra no campo o lote repetido', async () => {
  const lote = { produtoId: 'p1', numeroLote: 'L1', dataValidade: '2099-01-01T12:00:00.000Z', saldoInicial: 1.5 }
  wrapper = mount(FormLote, { props: { modelValue: lote, produtos: [produto] } })
  expect(wrapper.vm.validate()).toBe(false)
  await wrapper.vm.$nextTick()
  expect(wrapper.text()).toContain('"Seringa" não aceita quantidade quebrada. Informe um número inteiro.')

  api.createLote.mockRejectedValue(refuse(409, { code: 'LOTE_DUPLICADO', message: 'x', details: { fields: [{ field: 'numeroLote', message: 'O lote L1 já está no estoque.' }] } }))
  const result = await useEstoqueStore().createLote(lote)
  wrapper.vm.setErrors(result.fields)
  await wrapper.vm.$nextTick()
  expect(wrapper.text()).toContain('O lote L1 já está no estoque.')
})

it('lote: a validade começa amanhã, digitada ou escolhida no mês', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 7) })
  try {
    wrapper = mount(FormLote, { props: { modelValue: { produtoId: 'p1', numeroLote: 'A', saldoInicial: 1, dataValidade: '' }, produtos: [produto], 'onUpdate:modelValue': value => wrapper.setProps({ modelValue: value }) } })
    const date = wrapper.get('.date-field input')
    await date.setValue('26/12/2026')
    expect(wrapper.vm.validate()).toBe(false)
    await flushPromises()
    expect(wrapper.text()).toContain('A validade deve ser uma data futura')
    await date.setValue('27/12/2026')
    expect(wrapper.vm.validate()).toBe(true)
    expect(wrapper.props('modelValue').dataValidade).toBe('2026-12-27T12:00:00.000Z')
  } finally { vi.useRealTimers() }
})
