// Exclusão com impacto, lote repetido, quantidade quebrada e carga sob demanda dos kits. docs/estoque.md
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const api = vi.hoisted(() => ({ getProdutos: vi.fn(), deleteProduto: vi.fn(), createLote: vi.fn(), getKits: vi.fn(), createKit: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
const proc = vi.hoisted(() => ({ procedures: [], fetchProcedures: vi.fn() }))
vi.mock('@/api/estoque', () => api)
vi.mock('@/stores/procedures', () => ({ useProceduresStore: () => proc }))
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
import ProdutosListView from '@/views/pages/estoque/ProdutosListView.vue'
import KitsListView from '@/views/pages/estoque/KitsListView.vue'
import FormLote from '@/components/estoque/EstoqueFormLote.vue'
import { useEstoqueStore } from '@/stores/estoque'
import { grantAllPermissions } from './helpers/grantAllPermissions'

const produto = { _id: 'p1', nome: 'Seringa', unidadeMedida: 'UNIDADE', aceitaFracao: false, ativo: true }
const refuse = (status, error) => Object.assign(new Error('x'), { response: { status, data: { success: false, error } } })
const stubs = { StepDrawer: { template: '<div class="drawer"><slot /><button class="finish" @click="$emit(\'finish\')" /></div>' }, AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' }, Teleport: true }
let wrapper
beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  grantAllPermissions()
  api.getProdutos.mockResolvedValue({ data: { data: { produtos: [produto] } } })
  api.getKits.mockResolvedValue({ data: { data: { kits: [] } } })
  proc.fetchProcedures.mockResolvedValue({ success: true })
})
afterEach(() => wrapper?.unmount())

const dialogButton = (label) => wrapper.findAll('.confirm-panel button').find((button) => button.text() === label)

it('produto em uso mostra o impacto e só exclui depois de confirmar de novo', async () => {
  const impacto = 'Este produto tem saldo de 5 em 1 lote. Se excluir, ele deixa de aparecer nas baixas e nos kits.'
  api.deleteProduto.mockRejectedValueOnce(refuse(409, { code: 'PRODUTO_EM_USO', message: impacto })).mockResolvedValueOnce({})
  wrapper = mount(ProdutosListView, { global: { stubs } })
  await flushPromises()
  await wrapper.get('.dropdown-item.delete').trigger('click')
  await dialogButton('Excluir').trigger('click')
  await flushPromises()
  expect(wrapper.get('.confirm-panel').text()).toContain(impacto)
  expect(wrapper.findAll('tr.produto-row')).toHaveLength(1)
  expect(toast.error).not.toHaveBeenCalled()

  await dialogButton('Excluir mesmo assim').trigger('click')
  await flushPromises()
  expect(api.deleteProduto.mock.calls).toEqual([['p1', { confirmar: false }], ['p1', { confirmar: true }]])
  expect(toast.success).toHaveBeenCalledWith('Produto excluído.')
  expect(wrapper.find('.confirm-panel').exists()).toBe(false)
})

it('cancelar não exclui nada', async () => {
  wrapper = mount(ProdutosListView, { global: { stubs } })
  await flushPromises()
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

it('kits só baixa os produtos ao abrir o formulário e mostra cada erro no campo', async () => {
  wrapper = mount(KitsListView, { global: { stubs } })
  await flushPromises()
  expect(api.getProdutos).not.toHaveBeenCalled()
  await wrapper.get('.page-header button').trigger('click')
  await flushPromises()
  expect(api.getProdutos).toHaveBeenCalledOnce()

  await wrapper.get('.finish').trigger('click')
  for (const text of ['Informe o nome do kit.', 'Escolha o procedimento deste kit.', 'Escolha o produto.']) expect(wrapper.text()).toContain(text)
  expect(api.createKit).not.toHaveBeenCalled()
})
