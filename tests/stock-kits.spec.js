import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ store: null, proc: null, toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('@/stores/estoque', () => ({ useEstoqueStore: () => mocks.store }))
vi.mock('@/stores/procedures', () => ({ useProceduresStore: () => mocks.proc }))
vi.mock('vue-toastification', () => ({ useToast: () => mocks.toast }))

import KitsListView from '@/views/pages/estoque/KitsListView.vue'
import { grantAllPermissions } from './helpers/grantAllPermissions'

function setup(overrides = {}) {
  mocks.store = reactive({
    kits: [
      { _id: 'k1', nome: 'Kit Labial', ativo: true, procedimentoId: 'p1', itens: [{ produtoId: 'x', nomeProduto: 'Ácido', quantidadePadrao: 2, unidadeMedida: 'mL' }] },
      { _id: 'k2', nome: 'Kit Antigo', ativo: false, procedimentoId: 'p1', itens: [] },
    ],
    kitsMeta: { total: 2, page: 1, totalPages: 1 },
    loadingKits: false,
    produtos: [],
    fetchKits: vi.fn().mockResolvedValue({ success: true }),
    fetchProdutos: vi.fn().mockResolvedValue({ success: true }),
    deleteKit: vi.fn().mockResolvedValue({ success: true }),
    ...overrides,
  })
  mocks.proc = reactive({ procedures: [{ _id: 'p1', name: 'Preenchimento' }], fetchProcedures: vi.fn().mockResolvedValue({}) })
  grantAllPermissions()
  return mount(KitsListView, { attachTo: document.body, global: { stubs: { StepDrawer: true, AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' } } } })
}

describe('Listagem de kits', () => {
  it('usa a tabela padrão do estoque com uma linha por kit', async () => {
    const wrapper = setup()
    await flushPromises()
    expect(wrapper.find('.app-table-list-container').exists()).toBe(true)
    expect(wrapper.findAll('tr.kit-row')).toHaveLength(2)
    expect(wrapper.text()).toContain('Kit Labial')
    expect(wrapper.text()).toContain('Preenchimento')
    expect(wrapper.text()).toContain('Inativo')
    expect(mocks.store.fetchKits).toHaveBeenCalledWith({ page: 1, limit: 20 })
  })

  it('expande e recolhe os insumos do kit ao clicar na linha', async () => {
    const wrapper = setup()
    await flushPromises()
    expect(wrapper.find('.kit-detail-row').exists()).toBe(false)
    await wrapper.get('tr.kit-row').trigger('click')
    expect(wrapper.get('.kit-detail-row').text()).toContain('Ácido')
    await wrapper.get('tr.kit-row').trigger('click')
    expect(wrapper.find('.kit-detail-row').exists()).toBe(false)
  })

  it('mostra o motivo e permite tentar de novo quando a lista não carrega', async () => {
    const wrapper = setup({ kits: [], fetchKits: vi.fn().mockResolvedValue({ success: false, error: 'Não foi possível carregar os kits agora.' }) })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Não foi possível carregar os kits agora.')
    await wrapper.get('[role="alert"] button').trigger('click')
    expect(mocks.store.fetchKits).toHaveBeenCalledTimes(2)
  })

  it('mostra o vazio sem kits cadastrados', async () => {
    const wrapper = setup({ kits: [] })
    await flushPromises()
    expect(wrapper.text()).toContain('Nenhum kit cadastrado')
  })

  it('desativa em lote só os kits ativos marcados, depois de confirmar', async () => {
    const wrapper = setup()
    await flushPromises()
    await wrapper.get('thead [role="checkbox"]').trigger('click')
    const bar = document.body.querySelector('.selection-bar.is-floating')
    expect(bar.textContent).toContain('kits selecionados')

    const desativar = [...bar.querySelectorAll('button')].find((b) => b.textContent.includes('Desativar kits'))
    desativar.click()
    await flushPromises()
    expect(mocks.store.deleteKit).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('Desativar este kit?')

    const confirmar = [...document.body.querySelectorAll('.confirm-panel button')].find((b) => b.textContent.trim() === 'Desativar')
    confirmar.click()
    await flushPromises()
    expect(mocks.store.deleteKit.mock.calls).toEqual([['k1']])
    expect(mocks.toast.success).toHaveBeenCalledWith('1 kit desativado.')
    expect(document.body.querySelector('.selection-bar')).toBeNull()
    wrapper.unmount()
  })

  it('explica quando a desativação falha e mantém o motivo na mensagem', async () => {
    const wrapper = setup({ deleteKit: vi.fn().mockResolvedValue({ success: false, error: 'Este kit está em uso.' }) })
    await flushPromises()
    await wrapper.findAll('tbody tr.kit-row')[0].get('[role="checkbox"]').trigger('click')
    const bar = document.body.querySelector('.selection-bar.is-floating')
    ;[...bar.querySelectorAll('button')].find((b) => b.textContent.includes('Desativar kit')).click()
    await flushPromises()
    ;[...document.body.querySelectorAll('.confirm-panel button')].find((b) => b.textContent.trim() === 'Desativar').click()
    await flushPromises()
    expect(mocks.toast.error).toHaveBeenCalledWith('Não foi possível desativar 1 kit. Este kit está em uso.')
    wrapper.unmount()
  })
})
