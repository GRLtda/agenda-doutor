// @vitest-environment jsdom
// Drawers do financeiro: repetição, categoria, fornecedor e comprovante. docs/financeiro-contas.md
import { beforeEach, expect, it, vi } from 'vitest'
import { h, reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ store: null, error: vi.fn(), success: vi.fn() }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/financeiro', () => ({ useFinanceiroStore: () => mocks.store }))
vi.mock('@/stores/patients', () => ({ usePatientsStore: () => ({ allPatients: [{ _id: 'p1', name: 'Ana' }], fetchAllPatients: vi.fn() }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => mocks }))
vi.mock('@/components/global/SideDrawer.vue', () => ({
  default: { emits: ['close'], setup: (_, { slots }) => () => h('div', [slots.header?.({ close() {} }), slots.default?.({ close() {} }), slots.footer?.({ close() {} })]) },
}))
import ContaDrawer from '@/components/financeiro/FinanceiroContaDrawer.vue'
import BaixaDrawer from '@/components/financeiro/FinanceiroBaixaDrawer.vue'

const conta = (extra = {}) => ({ _id: 'c1', title: 'Aluguel', type: 'PAYABLE', amountCents: 10000, remainingAmountCents: 10000, status: 'OPEN', dueDate: '2030-01-10T15:00:00.000Z', categoryId: { _id: 'k1', name: 'Limpesa' }, party: { type: 'PROFESSIONAL', userId: 'u1', name: 'Dra. Ana' }, ...extra })
const render = async (component, props) => { const wrapper = mount(component, { props }); await flushPromises(); return wrapper }
const finish = async (wrapper) => { wrapper.findComponent({ name: 'StepDrawer' }).vm.$emit('finish'); await flushPromises() }
const pick = async (wrapper, file) => {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.store = reactive({ loadingCategorias: false, updateCategoria: vi.fn().mockResolvedValue({ success: true, data: { _id: 'k1' } }) })
})

it('editar mantém o profissional, limpa o que foi apagado e pergunta sobre as próximas', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta({ recurrence: { active: true } }), categorias: [] })
  wrapper.findComponent({ name: 'StepDrawer' }).vm.$emit('update:step', 3)
  await flushPromises()
  await wrapper.find('input[aria-label="Mudar também as próximas"]').setValue(true)
  await finish(wrapper)
  const [payload] = wrapper.emitted('save')[0]
  expect(payload).toMatchObject({ scope: 'FUTURE', notes: null, party: { type: 'PROFESSIONAL', userId: 'u1' } })
  expect(payload).not.toHaveProperty('source')
  const single = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta(), categorias: [] })
  single.findComponent({ name: 'StepDrawer' }).vm.$emit('update:step', 3)
  await flushPromises()
  expect(single.text()).toContain('Confira')
  expect(single.text()).not.toContain('próximas')
})

it('conta a receber não mostra o campo de fornecedor', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'RECEIVABLE', categorias: [] })
  expect(wrapper.find('input[placeholder="Nome do fornecedor"]').exists()).toBe(false)
})

it('erro da API aparece no campo e some ao editar', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta(), categorias: [] })
  await wrapper.setProps({ errors: { amountCents: 'Menor que o já baixado.' } })
  expect(wrapper.text()).toContain('Menor que o já baixado.')
  await wrapper.find('.currency-input').setValue('200,00')
  expect(wrapper.text()).not.toContain('Menor que o já baixado.')
})

it('renomeia a categoria sem criar outra', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta(), categorias: [{ _id: 'k1', name: 'Limpesa' }] })
  await wrapper.get('[aria-label="Renomear Limpesa"]').trigger('click')
  const input = wrapper.get('.category-form input')
  expect(input.element.value).toBe('Limpesa')
  await input.setValue('Limpeza')
  await input.trigger('keydown', { key: 'Enter' })
  await flushPromises()
  expect(mocks.store.updateCategoria).toHaveBeenCalledWith('k1', { name: 'Limpeza' })
})

it('excluir categoria pergunta antes e tira a escolha', async () => {
  mocks.store.deleteCategoria = vi.fn().mockResolvedValue({ success: true })
  const wrapper = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta(), categorias: [{ _id: 'k1', name: 'Limpeza' }, { _id: 'k2', name: 'Fixa', isDefault: true }] })
  expect(wrapper.find('[aria-label="Excluir Fixa"]').exists()).toBe(false)
  await wrapper.get('[aria-label="Excluir Limpeza"]').trigger('click')
  expect(mocks.store.deleteCategoria).not.toHaveBeenCalled()
  const dialog = wrapper.findComponent({ name: 'AppConfirmDialog' })
  expect(dialog.props('modelValue')).toBe(true)
  dialog.vm.$emit('confirm')
  await flushPromises()
  expect(mocks.store.deleteCategoria).toHaveBeenCalledWith('k1')
  await finish(wrapper)
  expect(wrapper.emitted('save')[0][0].categoryId).toBe(null)
})

it('baixa: o que passa do saldo volta para o saldo, no campo e no envio', async () => {
  const wrapper = await render(BaixaDrawer, { conta: conta() })
  const field = wrapper.get('.currency-input')
  await field.setValue('R$ 1000,000')
  await flushPromises()
  expect(field.element.value.replace(/\s/g, ' ')).toBe('R$ 100,00')
  await field.setValue('R$ 25,50')
  await finish(wrapper)
  expect(wrapper.emitted('save')[0][0].amountCents).toBe(2550)
})

it('comprovante: confere tipo e segue junto da baixa', async () => {
  const wrapper = await render(BaixaDrawer, { conta: conta() })
  await pick(wrapper, new File(['x'], 'virus.exe', { type: 'application/x-msdownload' }))
  expect(wrapper.text()).toContain('precisa ser PDF')
  const file = new File(['x'], 'nota.pdf', { type: 'application/pdf' })
  await pick(wrapper, file)
  await finish(wrapper)
  expect(wrapper.emitted('save')[0][1]).toBe(file)
})

it('baixa: só diz que quita quando quita; centavos faltando aparecem', async () => {
  const wrapper = await render(BaixaDrawer, { conta: conta({ amountCents: 1000000, remainingAmountCents: 1000000 }) })
  const text = () => wrapper.get('.owed p').text().replace(/\s/g, ' ')
  const bar = () => wrapper.get('.track .after').element.style.width
  expect(text()).toContain('fica quitada')
  expect(bar()).toBe('100%')
  await wrapper.get('.currency-input').setValue('R$ 9.999,99')
  await flushPromises()
  expect(text()).toBe('Com este valor, ainda falta pagar R$ 0,01.')
  expect(bar()).toBe('99%')
})

it('competência: a recusa da API abre a etapa 2 e aparece no campo', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta(), categorias: [] })
  await wrapper.setProps({ errors: { competenceDate: 'Mês já fechado.' } })
  const field = wrapper.findAll('.date-field').find(item => item.text().includes('Competência'))
  expect(field.get('[role=alert]').text()).toBe('Mês já fechado.')
  await field.get('input').setValue('05022030')
  expect(field.find('[role=alert]').exists()).toBe(false)
  await finish(wrapper)
  expect(wrapper.emitted('save')[0][0].competenceDate).toBe('2030-02-05')
})
