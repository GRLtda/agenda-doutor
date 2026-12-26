// O que cada janela de agenda e paciente manda para a API. Mexer no visual não pode mudar nada daqui.
// Os retratos foram tirados antes do redesenho das janelas (26/12/2026). Documentação: docs/sidebar-etapas.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, shallowMount } from '@vue/test-utils'

const { client, writes, answers, broken } = vi.hoisted(() => {
  process.env.TZ = 'America/Recife'
  const writes = []
  const answers = new Map() // trecho do endereço -> dado devolvido
  const broken = { on: false } // liga a falha das gravações
  const reply = url => {
    const data = [...answers].find(([part]) => url.includes(part))?.[1] ?? {}
    return Promise.resolve({ headers: {}, data: { success: true, data, ...(url === '/v2/units' && data) } }) // endereços vêm sem envelope
  }
  const write = method => (url, data) => { writes.push(data === undefined ? [method, url] : [method, url, JSON.parse(JSON.stringify(data))]); return broken.on ? Promise.reject({ response: { status: 500, data: { error: { code: 'INTERNAL', message: 'Falhou.' } } } }) : reply(url) }
  return { writes, answers, broken, client: { get: vi.fn(reply), post: write('post'), put: write('put'), patch: write('patch'), delete: url => write('delete')(url), defaults: {}, interceptors: { request: { use() {} }, response: { use() {} } } } }
})
vi.mock('@/api/index', () => ({ default: client, isGlobalOffline: { value: false } }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ path: '/', query: {}, fullPath: '/' }), createRouter: () => ({}), createWebHistory: () => ({}) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }))

import { permissionsMock } from './helpers/permissions-mock.js'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'
import { useCrmStore } from '@/stores/crm'
import { useProceduresStore } from '@/stores/procedures'
import AssignAnamnesisModal from '@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'
import AssignConsentTermModal from '@/components/pages/pacientes/modals/AssignConsentTermModal.vue'
import AnamnesisAnswersModal from '@/components/pages/dashboard/AnamnesisAnswersModal.vue'
import AppointmentDetailsModal from '@/components/pages/dashboard/AppointmentDetailsModal.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import AddProcedureModal from '@/components/modals/AddProcedureModal.vue'
import BudgetModal from '@/components/modals/BudgetModal.vue'
import CheckoutModal from '@/components/modals/CheckoutModal.vue'
import ImportBudgetModal from '@/components/modals/ImportBudgetModal.vue'
import ScheduleBlockModal from '@/components/pages/calendario/ScheduleBlockModal.vue'
import ConflictDrawer from '@/components/pages/calendario/ScheduleBlockConflictResolutionDrawer.vue'

let pinia
let wrapper
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:07:00Z') })
  writes.length = 0
  answers.clear()
  broken.on = false
  permissionsMock.reset()
  pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = { _id: 'me', name: 'Ana Souza', role: 'owner', clinic: { config: {} } }
  useClinicStore().currentClinic = { _id: 'cl1', plan: 'premium', staff: [{ _id: 'u3', name: 'Dr. Carlos', role: 'medico' }, { _id: 'u4', name: 'Dra. Paula', role: 'medico' }], owner: { _id: 'me' }, workingHours: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'].map(day => ({ day, isOpen: true, startTime: '08:00', endTime: '18:00' })) }
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

async function open(view, props = {}) {
  wrapper = shallowMount(view, { props, global: { plugins: [pinia], directives: { autoAnimate: {}, can: {} }, stubs: { StepDrawer: { template: '<div><slot /></div>' } } } })
  await flushPromises()
  return wrapper.vm.$.setupState
}
// O horário é conferido meio segundo depois da escolha. Espera a conferência acabar, e não um tempo fixo, que falhava em máquina ocupada.
async function checked(state, calls) {
  await vi.waitFor(() => expect(conflictCalls().length).toBeGreaterThan(calls), { timeout: 4000 })
  await vi.waitFor(() => expect(state.isCheckingConflict).toBe(false), { timeout: 4000 })
}
const conflictCalls = () => client.get.mock.calls.filter(([url]) => url.includes('check-conflict'))
const person = { _id: 'p1', name: 'Paulo Alves', phone: '81900001001' }

describe('Anamnese e termo', () => {
  it.each([['com WhatsApp ligado', 'connected'], ['sem WhatsApp', 'disconnected']])('aplica a anamnese %s', async (_, status) => {
    answers.set('anamnesis-templates', { templates: [{ _id: 't1', name: 'Facial' }] })
    answers.set('/anamneses/patient/', { anamnesis: { _id: 'n1', patientAccessToken: 'abc' } })
    const crm = useCrmStore()
    crm.getInitialStatus = async () => { crm.status = status }
    const state = await open(AssignAnamnesisModal, { patientId: 'p1' })
    await state.handleGenerateLink()
    expect(writes).toEqual([]) // sem modelo não sai nada
    state.selectedTemplateId = 't1'
    await state.handleGenerateLink()
    expect(writes).toMatchSnapshot()
  })

  it.each([['na ficha', undefined, 'link'], ['no atendimento', 'a5', 'device']])('aplica o termo %s', async (_, appointmentId, channel) => {
    answers.set('/options', { patient: person, procedureNames: [], templates: [{ _id: 'mt1', name: 'Toxina' }, { _id: 'mt2', name: 'Imagem' }] })
    const state = await open(AssignConsentTermModal, { patientId: 'p1', appointmentId })
    await state.submit()
    expect(writes).toEqual([])
    state.selectedId = 'mt2'
    state.pickChannel({ id: channel })
    await state.submit()
    expect(writes).toMatchSnapshot()
  })

  it('salva só as respostas preenchidas', async () => {
    const state = await open(AnamnesisAnswersModal, { isOpen: true, isEditing: true, anamnesis: { _id: 'n1', patient: person, answers: [{ qId: 'q1', questionTitle: 'Alergia?', answer: true }], template: { _id: 't1', name: 'Facial', questions: [{ qId: 'q1', title: 'Alergia?', questionType: 'yes_no' }, { qId: 'q2', title: 'Remédio?', questionType: 'text' }] } } })
    await state.handleSave()
    expect(writes).toMatchSnapshot()
  })
})

describe('Agendamento', () => {
  const units = { units: [{ _id: 'un1', name: 'Boa Viagem', address: {} }, { _id: 'un2', name: 'Casa Forte', address: {} }], defaultUnitId: 'un1' }
  const saved = { _id: 'a5', patient: person, doctor: { _id: 'u3' }, unitId: 'un2', notes: 'Testa', status: 'Agendado', startTime: '2026-12-29T17:00:00Z', endTime: '2026-12-29T17:30:00Z', sendReminder: true, reminderEnabled: { oneDayBefore: false, twoHoursBefore: true } }
  beforeEach(() => { answers.set('/units', units); answers.set('check-conflict', { conflict: false }); answers.set('/appointments/a5', { appointment: saved }) })

  it('cria um agendamento', async () => {
    const state = await open(CreateAppointmentModal)
    expect(state.validateStep()).toBe(false)
    Object.assign(state.appointmentData, { patient: 'p1', doctor: 'u4', type: 'Primeira Consulta', notes: ' Avaliar olheiras ' })
    expect(state.validateStep()).toBe(true)
    state.currentStep = 2
    state.appointmentData.date = new Date(2026, 11, 30, 9, 7)
    await flushPromises()
    state.appointmentData.startTime = '14:00'
    await flushPromises()
    const calls = conflictCalls().length
    state.appointmentData.endTime = '14:45'
    await checked(state, calls)
    expect(conflictCalls().at(-1)).toMatchSnapshot()
    state.currentStep = 3
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
  })

  it.each(['rebook', 'reschedule'])('modo %s', async (_mode) => {
    const state = await open(CreateAppointmentModal, { initialData: { ...saved, _mode, date: '2027-01-13T12:00:00Z' } })
    expect(state.currentStep).toBe(2)
    state.appointmentData.date = new Date(2027, 0, 14)
    await flushPromises()
    const calls = conflictCalls().length
    state.appointmentData.startTime = '10:15'
    await checked(state, calls)
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
  })

  it.each([
    ['remarcar', { ...saved, patient: 'p1', _mode: 'rebook' }],
    ['retorno', { patient: 'p1', doctor: 'u3', _mode: 'reschedule', date: '2027-01-13T12:00:00Z' }],
    ['retorno com o paciente inteiro', { patient: person, doctor: 'u3', _mode: 'reschedule', date: '2027-01-13T12:00:00Z' }],
  ])('%s: manda só o id do paciente, e tenta de novo depois da falha', async (_, initialData) => {
    const state = await open(CreateAppointmentModal, { initialData })
    state.appointmentData.date = new Date(2027, 0, 14)
    await flushPromises()
    const calls = conflictCalls().length
    state.appointmentData.startTime = '10:15'
    await checked(state, calls)
    broken.on = true
    await state.handleSubmit()
    expect(state.formError).toBeTruthy()
    expect(wrapper.emitted('saved')).toBeUndefined()
    broken.on = false
    await state.handleSubmit()
    expect(writes[1]).toEqual(writes[0])
    expect(wrapper.emitted('saved')).toHaveLength(1)
    expect(writes[0]).toMatchSnapshot()
  })

  it('confirma, cancela com motivo e muda a queixa pelos detalhes', async () => {
    const state = await open(AppointmentDetailsModal, { event: { start: saved.startTime, end: saved.endTime, originalEvent: { ...saved, timeline: [] } } })
    await state.primaryAction.run()
    await state.handleCancelConfirm(' Paciente desistiu ')
    await state.handleCancelConfirm('')
    state.startReasonEdit()
    state.reasonDraft = ' Glabela '
    await state.saveReason()
    await state.confirmDelete()
    expect(writes).toMatchSnapshot()
  })
})

describe('Procedimentos e dinheiro', () => {
  const catalog = [{ _id: 'pr1', name: 'Toxina', category: 'Injetáveis', pricingType: 'UNIT', baseValue: 28, pricePerUnit: 28 }, { _id: 'pr2', name: 'Limpeza', pricingType: 'FIXED', baseValue: 280 }]
  beforeEach(() => { useProceduresStore().procedures = catalog })

  it.each([['em reais', 'brl', '50,00'], ['em porcentagem', 'pct', '10']])('adiciona procedimento com desconto %s', async (_, mode, discount) => {
    answers.set('fefo', { sugestao: { itens: [], itensSemLote: [] } })
    const state = await open(AddProcedureModal, { appointmentId: 'a5' })
    state.pick(state.procedures[0])
    await flushPromises()
    state.setQuantity(20)
    state.setMode(mode)
    state.discountInput = discount
    await flushPromises()
    state.stockState = 'ready'
    state.suggestion = { itens: [{ produtoId: 'e1', nomeProduto: 'Botox 100U', quantidadeSugerida: 20, saldoSuficiente: true, unidadeMedida: 'U', lotesSugeridos: [{ id: 'l1', numeroLote: 'A12', dataValidade: '2027-05-01', saldoAtual: 80, quantidadeSugeridaNesteLote: 20 }] }], itensSemLote: [] }
    state.submit()
    const [[payload]] = wrapper.emitted('save')
    expect({ ...payload, clientRequestId: typeof payload.clientRequestId }).toMatchSnapshot()
  })

  it('cria orçamento com desconto e pagamento', async () => {
    const state = await open(BudgetModal, { patientId: 'p1' })
    state.budgetName = ' Facial '
    state.openItem()
    state.chooseProcedure('pr1')
    Object.assign(state.item, { quantity: 40, discount: 10 })
    state.saveItem()
    state.openItem()
    state.chooseProcedure('custom')
    Object.assign(state.item, { name: 'Kit pós', unitPrice: 90, discountMode: 'fixed', discount: 15 })
    state.saveItem()
    state.toggleDiscountMode('total')
    state.globalDiscount = 10
    await flushPromises()
    state.payments = [{ method: 'PIX', amountCents: Math.round(state.totalFinal * 100) }]
    await flushPromises()
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
  })

  const agreed = { _id: 'or1', name: 'Facial', status: 'SENT', validUntil: '2027-02-10T00:00:00Z', observations: 'Trazer exames', globalDiscountPercentage: 10, procedures: [{ _id: 'l1', procedureId: 'pr1', name: 'Toxina', quantity: 40, unitType: 'UNIT', originalValue: 1120, finalValue: 1008, discountPercentage: 10, discountValue: 0 }], paymentMethods: [{ method: 'PIX', amountCents: 30720, isDownPayment: true, dueDate: '2027-01-05T00:00:00Z' }, { method: 'CARTAO_CREDITO', installments: 6, amountCents: 60000, isDownPayment: false, description: ' No dia ' }] }
  it('edita orçamento com desconto geral em %, entrada e parcelas; a falha não perde nada', async () => {
    const state = await open(BudgetModal, { patientId: 'p1', budget: agreed })
    broken.on = true
    await state.handleSubmit()
    expect(state.submitError).toBeTruthy()
    expect(wrapper.emitted('saved')).toBeUndefined()
    broken.on = false
    await state.handleSubmit()
    expect(writes[1]).toEqual(writes[0])
    expect(writes[0]).toMatchSnapshot()
  })

  it('sem ver valores, orçamento, procedimento e finalizar mandam o de sempre', async () => {
    permissionsMock.deny(['financeiro.valores'])
    let state = await open(BudgetModal, { patientId: 'p1', budget: { ...agreed, paymentMethods: undefined } })
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
    wrapper.unmount()
    state = await open(AddProcedureModal)
    state.pick(state.procedures[1])
    await flushPromises()
    state.setQuantity(2)
    state.submit()
    const [[payload]] = wrapper.emitted('save')
    expect({ ...payload, clientRequestId: typeof payload.clientRequestId }).toMatchSnapshot()
    wrapper.unmount()
    state = await open(CheckoutModal, checkout)
    state.fillRemainingAmount()
    state.confirmPayment()
    await flushPromises()
    state.handleSubmit()
    expect(wrapper.emitted('confirm')).toMatchSnapshot()
  })

  it('importa o orçamento escolhido', async () => {
    answers.set('/budgets/patient/', { budgets: [{ _id: 'or1', name: 'Facial', status: 'SENT', procedures: [], totalFinal: 100, validUntil: '2020-01-01' }], pagination: { page: 1, pages: 1 } })
    const state = await open(ImportBudgetModal, { patientId: 'p1', appointmentId: 'a5' })
    await state.handleImport()
    expect(writes).toEqual([])
    state.selectBudget('or1')
    await flushPromises()
    state.confirmExpired = true
    await state.handleImport()
    expect(writes).toMatchSnapshot()
  })

  const done = [{ _id: 'd1', procedureId: 'pr1', name: 'Toxina', originalValue: 1200, finalValue: 1000.1, totalCostCents: 30000 }, { _id: 'd2', procedureId: 'pr2', name: 'Limpeza', originalValue: 280, finalValue: 280 }]
  const checkout = { procedures: done, patientId: 'p1', appointmentId: 'a5', patientName: 'Paulo', appointmentDate: '28/12/2026', appointmentTime: '14:00' }
  it.each([
    ['tudo recebido', state => { state.fillRemainingAmount(); state.confirmPayment() }],
    ['nada recebido', state => { state.paidNow = false }],
    ['parte no cartão e resto parcelado', state => { Object.assign(state.currentPayment, { method: 'CARTAO_CREDITO', amount: 500, installments: 3 }); state.confirmPayment(); state.useInstallments = true; state.installmentCount = 3; state.dueDate = '2027-01-31'; state.returnInDays = 15 }],
    ['custo mudado à mão', state => { state.updateCostAdjustment(done[0], 0, 'procedureCostValue', 210.55); state.updateCostAdjustment(done[0], 0, 'costOverrideReason', 'Sobra'); state.fillHalfRemainingAmount(); state.confirmPayment() }],
  ])('finaliza com %s', async (_, prepare) => {
    const state = await open(CheckoutModal, checkout)
    prepare(state)
    await flushPromises()
    state.handleSubmit()
    expect(wrapper.emitted('confirm')).toMatchSnapshot()
  })
})

describe('Bloqueio de agenda', () => {
  it.each([['um profissional', 'u3', false], ['todos, o dia inteiro', '__ALL_DOCTORS__', true]])('cria para %s', async (_, doctor, isAllDay) => {
    const state = await open(ScheduleBlockModal, { initialData: { date: '2026-12-30T17:00:00Z' } })
    await state.handleSubmit()
    expect(writes).toEqual([])
    Object.assign(state.form, { doctor, isAllDay, title: ' Curso ', type: 'compromisso', notes: ' Recife ' })
    await flushPromises()
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
  })

  it('edita e avisa a tela quando há conflito', async () => {
    const initialData = { _id: 'b1', title: 'Férias', type: 'ferias', doctor: { _id: 'u3' }, startAt: '2027-01-04T11:00:00Z', endAt: '2027-01-08T21:00:00Z' }
    const state = await open(ScheduleBlockModal, { initialData })
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
    answers.set('schedule-blocks', { conflictSummary: { conflicts: [{ appointmentId: 'a5' }] } })
    await state.handleSubmit()
    expect(wrapper.emitted('resolve-before-save')).toMatchSnapshot()
  })

  it('exclui, e a falha deixa a janela aberta', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const state = await open(ScheduleBlockModal, { initialData: { _id: 'b1', title: 'Férias', type: 'ferias', doctor: { _id: 'u3' }, startAt: '2027-01-04T11:00:00Z', endAt: '2027-01-08T21:00:00Z' } })
    broken.on = true
    await state.handleDelete()
    expect(state.submitError).toBeTruthy()
    expect(wrapper.emitted('close')).toBeUndefined()
    broken.on = false
    await state.handleDelete()
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(writes).toMatchSnapshot()
  })

  it.each([['reschedule'], ['status_done'], ['status_no_show'], ['status_cancelled']])('resolve conflito: %s', async (action) => {
    const state = await open(ConflictDrawer, { blockId: 'b1', initialConflicts: [{ appointmentId: 'a5', patientName: 'Paulo', startTime: '2026-12-30T17:00:00Z', endTime: '2026-12-30T17:30:00Z' }] })
    const [conflict] = state.conflicts
    await state.applyResolution(conflict)
    expect(writes).toEqual([])
    state.setAction('a5', action)
    Object.assign(state.formByAppointment.a5, { date: new Date(2027, 0, 5), cancellationReason: ' Médico em curso ' })
    await state.applyResolution(conflict)
    expect(writes).toMatchSnapshot()
  })
})
