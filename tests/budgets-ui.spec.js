// @vitest-environment jsdom
// Orçamento: valor por forma, aprovação, importação e o que some sem "Ver valores". docs/orcamentos.md
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }))
vi.mock('@/api/index', () => ({ default: http }))
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
vi.mock('@/stores/crm', () => ({ useCrmStore: () => ({ status: 'connected', getInitialStatus: vi.fn() }) }))
vi.mock('@/stores/procedures', () => ({ useProceduresStore: () => ({ procedures: [{ _id: 'p1', name: 'Toxina', baseValue: 1000, pricingType: 'FIXED' }], fetchProcedures: vi.fn() }) }))
vi.mock('@/components/global/SideDrawer.vue', () => ({
  default: { emits: ['close'], setup: (_, { slots, emit }) => () => h('div', [slots.header?.({ close: () => emit('close') }), slots.default?.({ close: () => emit('close') }), slots.footer?.({ close: () => emit('close') })]) },
}))

import BudgetModal from '@/components/modals/BudgetModal.vue'
import CheckoutModal from '@/components/modals/CheckoutModal.vue'
import ImportBudgetModal from '@/components/modals/ImportBudgetModal.vue'
import BudgetPayments from '@/components/pages/orcamentos/BudgetPayments.vue'
import PatientBudgetsTab from '@/components/pages/pacientes/PatientBudgetsTab.vue'
import { usePermissionsStore } from '@/stores/permissions'
import { agreedPayments, formatDay, isBudgetExpired, paymentDifference, paymentPayload } from '@/utils/budgets'

const directives = Object.fromEntries(['phone-mask', 'cpf-mask', 'cnpj-mask', 'cep-mask'].map((name) => [name, {}]))
const ALL = ['orcamentos.view', 'orcamentos.edit', 'orcamentos.delete', 'financeiro.valores', 'marketing.enviar', 'atendimentos.view']
let pinia
function allow(keys = ALL) {
  pinia = createPinia()
  setActivePinia(pinia)
  usePermissionsStore().applyFromServer({ permissionsVersion: 't', permissions: keys, permissionScopes: Object.fromEntries(keys.map((key) => [key, 'all'])), isOwner: false })
}
const open = async (component, props) => {
  const wrapper = mount(component, { props, global: { plugins: [pinia], directives, stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, AppDropdownActions: true } } })
  await flushPromises()
  return wrapper
}
const button = (wrapper, text) => wrapper.findAll('button').find((item) => item.text().trim() === text || item.attributes('aria-label') === text)
const budget = (extra = {}) => ({
  _id: 'b1', name: 'Tratamento', status: 'SENT', createdAt: '2026-12-01T12:00:00Z', totalOriginal: 1000, totalFinal: 1000, totalDiscount: 0,
  procedures: [{ _id: 'l1', procedureId: 'p1', name: 'Toxina', quantity: 1, unitType: 'FIXED', originalValue: 1000, finalValue: 1000 }], paymentMethods: [], ...extra,
})
const listOf = (...budgets) => http.get.mockResolvedValue({ data: { data: { budgets, pagination: { pages: 1 } } } })
const saved = (value) => ({ data: { data: { budget: value } } })

beforeEach(() => { vi.clearAllMocks(); allow(); vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('regras', () => {
  it('soma, envio, datas e combinado', () => {
    expect(paymentDifference([{ method: 'PIX' }], 100)).toBeNull()
    expect(paymentDifference([{ amountCents: 30000 }, { amountCents: 60000 }], 100000)).toBe(10000)
    expect(paymentPayload({ method: 'PIX', installments: 5, amountCents: 100 })).toEqual({ method: 'PIX', installments: 1, amountCents: 100, isDownPayment: false })
    expect(formatDay('2027-01-10T00:00:00.000Z')).toBe('10/01/2027')
    const now = new Date(2027, 0, 10, 22)
    expect(isBudgetExpired({ status: 'SENT', validUntil: '2027-01-10T00:00:00.000Z' }, now)).toBe(false)
    expect(isBudgetExpired({ status: 'SENT', validUntil: '2027-01-09T00:00:00.000Z' }, now)).toBe(true)
    expect(agreedPayments([budget({ importedToAppointment: { _id: 'a1' }, paymentMethods: [{ method: 'PIX' }] }), budget()], 'a1')).toEqual([{ method: 'PIX' }])
  })
})

describe('valor por forma de pagamento', () => {
  it('a forma nova vem com o que falta e a tela mostra o saldo', async () => {
    const wrapper = await open(BudgetPayments, { modelValue: [{ method: 'PIX', amountCents: 30000 }], total: 1000 })
    expect(wrapper.text()).toMatch(/Falta distribuir R\$\s700,00/)
    await button(wrapper, 'Adicionar').trigger('click')
    expect(wrapper.emitted('update:modelValue')[0][0][1].amountCents).toBe(70000)
  })

  it('não salva enquanto a soma não bate; depois envia os valores', async () => {
    const wrapper = await open(BudgetModal, { patientId: 'x', budget: budget({ paymentMethods: [{ method: 'PIX', amountCents: 30000 }] }) })
    const vm = wrapper.findComponent({ name: 'StepDrawer' })
    vm.vm.$emit('finish')
    await flushPromises()
    expect(http.put).not.toHaveBeenCalled()
    expect(wrapper.text()).toMatch(/Falta distribuir R\$\s700,00 entre as formas/)
    wrapper.findComponent(BudgetPayments).vm.$emit('update:modelValue', [{ method: 'PIX', amountCents: 30000 }, { method: 'CARTAO_CREDITO', installments: 3, amountCents: 70000 }])
    http.put.mockResolvedValue(saved(budget()))
    vm.vm.$emit('finish')
    await flushPromises()
    expect(http.put.mock.calls[0][1].paymentMethods.map((payment) => payment.amountCents)).toEqual([30000, 70000])
  })

  it('erro da API volta para a etapa e o campo', async () => {
    const wrapper = await open(BudgetModal, { patientId: 'x', budget: budget() })
    http.put.mockRejectedValue({ response: { status: 400, data: { error: { code: 'VALIDATION_ERROR', message: 'Confira.', details: { fields: [{ field: 'validUntil', message: 'Data de validade inválida.' }] } } } } })
    wrapper.findComponent({ name: 'StepDrawer' }).vm.$emit('finish')
    await flushPromises()
    expect(wrapper.find('.error-message').text()).toBe('Data de validade inválida.')
  })

  it('sem "Ver valores" não mostra nem envia valores', async () => {
    allow(['orcamentos.view', 'orcamentos.edit'])
    const wrapper = await open(BudgetModal, { patientId: 'x', budget: budget({ paymentMethods: undefined }) })
    expect(wrapper.findComponent(BudgetPayments).exists()).toBe(false)
    http.put.mockResolvedValue(saved(budget()))
    wrapper.findComponent({ name: 'StepDrawer' }).vm.$emit('finish')
    await flushPromises()
    const payload = http.put.mock.calls[0][1]
    expect(payload).not.toHaveProperty('paymentMethods')
    expect(payload).not.toHaveProperty('globalDiscountValue')
    expect(payload.procedures[0]).toEqual({ _id: 'l1', procedureId: 'p1', name: 'Toxina', quantity: 1, unitType: 'FIXED' })
  })

  it('inclui item fora do catálogo', async () => {
    const wrapper = await open(BudgetModal, { patientId: 'x' })
    await button(wrapper, 'Adicionar').trigger('click')
    wrapper.findAllComponents({ name: 'StyledSelect' })[0].vm.$emit('update:modelValue', 'custom')
    await flushPromises()
    await button(wrapper, 'Adicionar item').trigger('click')
    expect(wrapper.text()).toContain('Dê um nome ao item.')
  })
})

describe('lista do paciente', () => {
  const row = (wrapper, name) => wrapper.findAll('.split-row').find((item) => item.text().includes(name))

  it('registra a resposta do paciente e mostra o vencido', async () => {
    listOf(budget(), budget({ _id: 'b2', name: 'Antigo', validUntil: '2020-01-01' }))
    const wrapper = await open(PatientBudgetsTab, { patientId: 'x' })
    expect(row(wrapper, 'Antigo').text()).toContain('Vencido')
    await button(wrapper, 'Não fechou').trigger('click')
    await wrapper.find('textarea').setValue('Achou caro')
    http.put.mockRejectedValueOnce(new Error('sem rede')).mockResolvedValue(saved(budget({ status: 'REJECTED', rejectionReason: 'Achou caro' })))
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('textarea').element.value).toBe('Achou caro')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(http.put).toHaveBeenLastCalledWith('/v2/budgets/b1', { status: 'REJECTED', rejectionReason: 'Achou caro' })
    expect(wrapper.text()).toContain('Motivo: Achou caro')

    await row(wrapper, 'Antigo').trigger('click')
    expect(button(wrapper, 'Aprovou')).toBeUndefined()
    expect(button(wrapper, 'Mudar validade')).toBeDefined()
  })

  it('aprova', async () => {
    listOf(budget())
    const wrapper = await open(PatientBudgetsTab, { patientId: 'x' })
    http.put.mockResolvedValue(saved(budget({ status: 'APPROVED', decidedAt: '2026-12-02T12:00:00Z' })))
    await button(wrapper, 'Aprovou').trigger('click')
    await flushPromises()
    expect(http.put).toHaveBeenCalledWith('/v2/budgets/b1', { status: 'APPROVED' })
    expect(wrapper.text()).toContain('O paciente aprovou em 02/12/2026')
  })

  it('só com ver: abre o importado, sem ações, sem valores e sem PDF', async () => {
    allow(['orcamentos.view', 'atendimentos.view'])
    listOf(budget({ status: 'IMPORTED', importedToAppointment: { _id: 'a1' }, totalFinal: undefined }))
    const wrapper = await open(PatientBudgetsTab, { patientId: 'x' })
    for (const label of ['Novo', 'Enviar', 'PDF', 'Aprovou', 'Não fechou']) expect(button(wrapper, label)).toBeUndefined()
    expect(wrapper.findComponent({ name: 'AppDropdownActions' }).exists()).toBe(false)
    expect(wrapper.find('a[href="/atendimentos/a1/patient/x"]').exists()).toBe(true)
    expect(wrapper.text()).not.toMatch(/R\$/)
  })

  it('pergunta antes de enviar e avisa quando foi só o texto', async () => {
    listOf(budget())
    const wrapper = await open(PatientBudgetsTab, { patientId: 'x', patientName: 'Ana Souza' })
    http.post.mockResolvedValue({ data: { data: { message: 'Foi só em texto.', format: 'text' } } })
    await button(wrapper, 'Enviar').trigger('click')
    await flushPromises()
    expect(http.post).not.toHaveBeenCalled()
    const [question] = wrapper.emitted('ask')[0]
    expect(question.description).toContain('Ana')
    await question.run()
    expect(toast.info).toHaveBeenCalledWith('Foi só em texto.')
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('atendimento', () => {
  it('não lista rejeitado e pede confirmação do vencido', async () => {
    listOf(budget({ validUntil: '2020-01-01' }), budget({ _id: 'b2', name: 'Recusado', status: 'REJECTED' }))
    const wrapper = await open(ImportBudgetModal, { patientId: 'x', appointmentId: 'a1', initialBudgetId: 'b1' })
    expect(wrapper.text()).not.toContain('Recusado')
    const drawer = wrapper.findComponent({ name: 'StepDrawer' })
    expect(drawer.props('finishDisabled')).toBe(true)
    await wrapper.find('input[name="confirm-expired"]').setValue(true)
    expect(drawer.props('finishDisabled')).toBe(false)
    http.post.mockResolvedValue({ data: { data: { proceduresAdded: 1 } } })
    drawer.vm.$emit('finish')
    await flushPromises()
    expect(http.post).toHaveBeenCalledWith('/v2/budgets/b1/import', { appointmentId: 'a1', confirmExpired: true })
  })

  it('checkout sugere o combinado sem marcar como recebido', async () => {
    const wrapper = await open(CheckoutModal, {
      procedures: [{ _id: '1', name: 'Toxina', finalValue: 1000, originalValue: 1000 }], patientId: 'x', appointmentId: 'a1', patientName: 'Ana', appointmentDate: 'hoje', appointmentTime: '10:00',
      agreedPayments: [{ method: 'CARTAO_CREDITO', installments: 3, amountCents: 70000 }],
    })
    wrapper.findComponent({ name: 'StepDrawer' }).vm.$emit('update:step', 2)
    await flushPromises()
    expect(wrapper.text()).toContain('Combinado no orçamento')
    await button(wrapper, 'Usar').trigger('click')
    expect(wrapper.find('#checkout-amount').element.value).toBe('700,00')
    expect(wrapper.text()).not.toContain('Pagamentos recebidos')
  })
})
