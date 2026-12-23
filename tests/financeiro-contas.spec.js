import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import Contas from '@/views/pages/financeiro/FinanceiroContasView.vue'

const mocks = vi.hoisted(() => ({ store: null, success: vi.fn(), error: vi.fn() }))
// Tela fora do escopo do RBAC: todas as permissões liberadas (docs/permissoes.md).
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/financeiro', () => ({ useFinanceiroStore: () => mocks.store }))
vi.mock('@/stores/employees', () => ({ useEmployeesStore: () => ({ formerProfessionals: [], fetchFormerProfessionals: () => Promise.resolve({ success: true }) }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: null }) }))
vi.mock('@/stores/patients', () => ({
  usePatientsStore: () => ({ allPatients: [], fetchAllPatients: vi.fn() }),
}))
vi.mock('vue-toastification', () => ({ useToast: () => mocks }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: vi.fn().mockResolvedValue() }),
}))

let wrapper
beforeEach(() => {
  mocks.store = {
    contas: [{ _id: 'conta', amountCents: 10000, remainingAmountCents: 10000, paidAmountCents: 0, status: 'OPEN' }],
    contasMeta: { total: 1, page: 1, totalPages: 1, limit: 20 },
    fetchCategorias: vi.fn(), fetchContas: vi.fn(),
    contasTotals: { totalCents: 14773000, openCents: 4500500, overdueCents: 100, dueTodayCents: 0 },
    updateConta: vi.fn().mockResolvedValue({ success: true, data: {} }),
    deleteConta: vi.fn().mockResolvedValue({ success: true }),
  }
})
afterEach(() => {
  wrapper?.unmount()
  vi.restoreAllMocks()
})

async function render() {
  mocks.success.mockClear(); mocks.error.mockClear()
  wrapper = shallowMount(Contas, {
    props: { tipo: 'RECEIVABLE' },
    global: {
      directives: { 'auto-animate': {} },
      stubs: {
        AppConfirmDialog: { name: 'AppConfirmDialog', props: ['modelValue', 'title', 'description'], template: '<div><slot /></div>' },
        AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' },
      },
    },
  })
  await flushPromises()
  return wrapper.findAll('button.delete')
}

it.each([
  ['aberta', { status: 'OPEN', paidAmountCents: 0 }],
  ['cancelada', { status: 'CANCELED', paidAmountCents: 0 }],
  ['sem saldo pago informado', { paidAmountCents: undefined }],
])('permite excluir conta %s no desktop e celular', async (_, conta) => {
  Object.assign(mocks.store.contas[0], conta)
  const actions = await render()
  expect(actions).toHaveLength(2)
  actions.forEach(action => expect(action.element.disabled).toBe(false))
})

it.each(['PAID', 'PARTIAL'])('permite excluir conta %s com confirmação do estorno automático', async status => {
  Object.assign(mocks.store.contas[0], { status, paidAmountCents: 5000 })
  const actions = await render()
  actions.forEach(action => {
    expect(action.element.disabled).toBe(false)
    expect(action.text()).toContain('Excluir')
  })
  await actions[0].trigger('click')
  expect(dialog().props('description')).toContain('estornadas automaticamente')
  await confirm()
  expect(mocks.store.deleteConta).toHaveBeenCalledWith('conta', 'ONE')
})

const dialog = () => wrapper.findComponent({ name: 'AppConfirmDialog' })
const confirm = async () => { dialog().vm.$emit('confirm'); await flushPromises() }
const item = (text) => wrapper.findAll('button.dropdown-item').find((button) => button.text() === text)

it('cancelar a confirmação não exclui a conta', async () => {
  const actions = await render()
  await actions[0].trigger('click')
  dialog().vm.$emit('update:modelValue', false)
  await flushPromises()
  expect(dialog().props('modelValue')).toBe(false)
  expect(mocks.store.deleteConta).not.toHaveBeenCalled()
})

it('confirmar exclui e recarrega a listagem', async () => {
  const actions = await render()
  mocks.store.fetchContas.mockClear()
  await actions[0].trigger('click')
  await confirm()
  expect(mocks.success).toHaveBeenCalledWith('Conta excluída.')
  expect(mocks.store.fetchContas).toHaveBeenCalledOnce()
})

it('falha da API informa erro sem anunciar sucesso', async () => {
  mocks.store.deleteConta.mockResolvedValue({ success: false, error: 'Falha ao excluir conta.' })
  const actions = await render()
  await actions[1].trigger('click')
  await confirm()
  expect(mocks.error).toHaveBeenCalledWith('Falha ao excluir conta.')
  expect(mocks.success).not.toHaveBeenCalled()
})

it('bloqueia exclusão durante uma operação financeira', async () => {
  mocks.store.loadingAcao = true
  const actions = await render()
  actions.forEach(action => expect(action.element.disabled).toBe(true))
})

it('conta que se repete oferece excluir também as próximas', async () => {
  const actions = await render()
  await actions[0].trigger('click')
  expect(wrapper.findComponent({ name: 'FormInput' }).exists()).toBe(false)
  mocks.store.contas[0].recurrence = { active: true }
  dialog().vm.$emit('update:modelValue', false)
  await actions[0].trigger('click')
  wrapper.findComponent({ name: 'FormInput' }).vm.$emit('update:modelValue', true)
  mocks.store.deleteConta.mockResolvedValue({ success: true, data: { keptPaidCount: 1 } })
  await confirm()
  expect(mocks.store.deleteConta).toHaveBeenCalledWith('conta', 'FUTURE')
  expect(mocks.success).toHaveBeenCalledWith(expect.stringContaining('1 conta já paga foi mantida'))
})

it('cancela e reabre; com baixa ou cancelada, não oferece Cancelar nem Editar', async () => {
  await render()
  await item('Cancelar').trigger('click')
  await confirm()
  expect(mocks.store.updateConta).toHaveBeenCalledWith('conta', { status: 'CANCELED' })
  wrapper.unmount()
  mocks.store.contas[0] = { ...mocks.store.contas[0], paidAmountCents: 10 }
  await render()
  expect(item('Cancelar')).toBeUndefined()
  wrapper.unmount()
  mocks.store.contas[0] = { ...mocks.store.contas[0], paidAmountCents: 0, status: 'CANCELED' }
  await render()
  expect(item('Editar')).toBeUndefined()
  await item('Reabrir').trigger('click')
  expect(mocks.store.updateConta).toHaveBeenLastCalledWith('conta', { status: 'OPEN' })
})

it('cartões usam o total do filtro, não a soma da página', async () => {
  await render()
  const values = wrapper.findAllComponents({ name: 'FinanceSummaryCard' }).map((card) => card.props('value'))
  expect(values[0]).toMatch(/147\.730,00/)
  expect(values[1]).toMatch(/45\.005,00/)
})

it('erro de campo da API vai para o formulário e o comprovante não refaz a baixa', async () => {
  mocks.store.registrarBaixa = vi.fn().mockResolvedValue({ success: true, data: { settlement: { _id: 'b1' } } })
  mocks.store.enviarComprovante = vi.fn().mockResolvedValue({ success: false, error: 'Sem espaço.' })
  mocks.store.updateConta.mockResolvedValue({ success: false, error: 'x', fields: { amountCents: 'Menor que o já baixado.' } })
  await render()
  await item('Editar').trigger('click')
  const drawer = wrapper.findComponent({ name: 'FinanceiroContaDrawer' })
  drawer.vm.$emit('save', { title: 'A' })
  await flushPromises()
  expect(drawer.props('errors')).toEqual({ amountCents: 'Menor que o já baixado.' })
  expect(mocks.error).not.toHaveBeenCalled()

  await item('Baixar').trigger('click')
  wrapper.findComponent({ name: 'FinanceiroBaixaDrawer' }).vm.$emit('save', { amountCents: 1 }, new File(['x'], 'nota.pdf'))
  await flushPromises()
  expect(mocks.store.registrarBaixa).toHaveBeenCalledOnce()
  expect(mocks.error).toHaveBeenCalledWith(expect.stringMatching(/Recebimento registrado, mas o comprovante não foi anexado/))
})

it('no celular o botão Filtros abre os filtros e mostra quantos estão em uso', async () => {
  await render()
  const bar = wrapper.get('.filtros-bar')
  const toggle = bar.get('.filter-toggle')
  expect(toggle.attributes('aria-expanded')).toBe('false')
  await toggle.trigger('click')
  expect(bar.classes()).toContain('filters-open')
  expect(toggle.attributes('aria-expanded')).toBe('true')
  expect(wrapper.vm.activeFilterCount).toBe(0)
  wrapper.vm.filters.status = 'OPEN'
  await flushPromises()
  expect(wrapper.vm.activeFilterCount).toBe(1)
})
