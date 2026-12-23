// @vitest-environment jsdom
// Drawers do financeiro: repetição, categoria, fornecedor e comprovante. docs/financeiro-contas.md
import { beforeEach, expect, it, vi } from 'vitest'
import { h, reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ store: null, error: vi.fn(), success: vi.fn() }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/financeiro', () => ({ useFinanceiroStore: () => mocks.store }))
vi.mock('@/stores/patients', () => ({ usePatientsStore: () => ({ allPatients: [{ _id: 'p1', name: 'Ana' }], fetchAllPatients: vi.fn() }) }))
vi.mock('vue-toastification', () => ({ useToast: () => mocks }))
vi.mock('@/components/global/SideDrawer.vue', () => ({
  default: { emits: ['close'], setup: (_, { slots }) => () => h('div', [slots.header?.({ close() {} }), slots.default?.({ close() {} }), slots.footer?.({ close() {} })]) },
}))
import ContaDrawer from '@/components/financeiro/FinanceiroContaDrawer.vue'
import BaixaDrawer from '@/components/financeiro/FinanceiroBaixaDrawer.vue'
import ResumoDrawer from '@/components/financeiro/FinanceiroResumoDrawer.vue'
import ReceiptPicker from '@/components/financeiro/ReceiptPicker.vue'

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
  mocks.store = reactive({ baixas: [], contaAtual: null, loadingCategorias: false, fetchConta: vi.fn(), updateCategoria: vi.fn().mockResolvedValue({ success: true, data: { _id: 'k1' } }), enviarComprovante: vi.fn().mockResolvedValue({ success: true }), abrirComprovante: vi.fn() })
})

it('editar mantém o profissional, limpa o que foi apagado e pergunta sobre as próximas', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta({ recurrence: { active: true } }), categorias: [] })
  await wrapper.find('input[name="apply-to-next"]').setValue(true)
  await finish(wrapper)
  const [payload] = wrapper.emitted('save')[0]
  expect(payload).toMatchObject({ scope: 'FUTURE', notes: null, party: { type: 'PROFESSIONAL', userId: 'u1' } })
  expect(payload).not.toHaveProperty('source')
  expect((await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta(), categorias: [] })).find('input[name="apply-to-next"]').exists()).toBe(false)
})

it('conta a receber não mostra o campo de fornecedor', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'RECEIVABLE', categorias: [] })
  expect(wrapper.find('input[placeholder="Nome do fornecedor"]').exists()).toBe(false)
})

it('erro da API aparece no campo e some ao editar', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta(), categorias: [] })
  await wrapper.setProps({ errors: { amountCents: 'Menor que o já baixado.' } })
  expect(wrapper.text()).toContain('Menor que o já baixado.')
  await wrapper.find('input[type="number"]').setValue('200')
  expect(wrapper.text()).not.toContain('Menor que o já baixado.')
})

it('renomeia a categoria sem criar outra', async () => {
  const wrapper = await render(ContaDrawer, { tipo: 'PAYABLE', conta: conta(), categorias: [{ _id: 'k1', name: 'Limpesa' }] })
  const select = wrapper.findAllComponents({ name: 'StyledSelect' })[0]
  await select.find('button, [role="combobox"], .select-trigger').trigger('click')
  await flushPromises()
  const rename = document.querySelector('[aria-label="Renomear Limpesa"]') || wrapper.find('[aria-label="Renomear Limpesa"]').element
  rename.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  await flushPromises()
  const input = document.querySelector('.category-footer-input') || wrapper.find('.category-footer-input').element
  expect(input.value).toBe('Limpesa')
  input.value = 'Limpeza'
  input.dispatchEvent(new Event('input'))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  await flushPromises()
  expect(mocks.store.updateCategoria).toHaveBeenCalledWith('k1', { name: 'Limpeza' })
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

it('detalhes abrem o comprovante pela URL temporária e estorno não recebe anexo', async () => {
  Object.assign(mocks.store, { contaAtual: conta(), baixas: [{ _id: 'b1', type: 'PAYMENT', amountCents: 1, method: 'PIX', attachments: [{ name: 'nota.pdf' }] }, { _id: 'b2', type: 'REVERSAL', amountCents: 1, method: 'PIX' }] })
  mocks.store.abrirComprovante.mockResolvedValue({ success: true, data: { signedUrl: 'https://arquivos.test/x' } })
  const tab = { location: {}, close: vi.fn() }
  vi.spyOn(window, 'open').mockReturnValue(tab)
  const wrapper = await render(ResumoDrawer, { contaId: 'c1', tipo: 'PAYABLE' })
  expect(wrapper.findAllComponents(ReceiptPicker)).toHaveLength(1)
  await wrapper.find('.timeline-link').trigger('click')
  await flushPromises()
  expect(tab.location.href).toBe('https://arquivos.test/x')
})
