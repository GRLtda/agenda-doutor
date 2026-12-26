// @vitest-environment jsdom
// Comportamento das janelas de agenda e paciente que o envio à API não mostra. Documentação: docs/sidebar-etapas.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, shallowMount } from '@vue/test-utils'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {}, interceptors: { request: { use() {} }, response: { use() {} } } }))
vi.mock('@/api/index', () => ({ default: client, isGlobalOffline: { value: false } }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useRoute: () => ({ path: '/', params: {}, query: {}, fullPath: '/' }), onBeforeRouteLeave: vi.fn(), createRouter: () => ({}), createWebHistory: () => ({}) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }))

import { permissionsMock } from './helpers/permissions-mock.js'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'
import { usePatientsStore } from '@/stores/patients'
import { useProceduresStore } from '@/stores/procedures'
import AppDateField from '@/components/global/AppDateField.vue'
import AddProcedureModal from '@/components/modals/AddProcedureModal.vue'
import CheckoutModal from '@/components/modals/CheckoutModal.vue'
import ImportBudgetModal from '@/components/modals/ImportBudgetModal.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import ConflictDrawer from '@/components/pages/calendario/ScheduleBlockConflictResolutionDrawer.vue'
import AppointmentsView from '@/views/pages/atendimentos/AppointmentsView.vue'
import CalendarView from '@/views/pages/calendario.vue'
import AttendanceView from '@/views/pages/atendimentos/InProgressAppointmentView.vue'
import { describeConsentApplyError } from '@/utils/attendanceErrors'

const person = { _id: 'p1', name: 'Paulo Alves', phone: '81900001001' }
const answer = data => Promise.resolve({ headers: {}, data: { success: true, data } })
const patientsPage = (...patients) => answer({ patients, pagination: { total: patients.length, page: 1, pages: 1, limit: 100 } })
let patients
let wrapper
let pinia
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  permissionsMock.reset()
  pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = { _id: 'me', name: 'Ana', role: 'owner', clinic: { config: {} } }
  useClinicStore().currentClinic = { _id: 'cl1', plan: 'premium', staff: [{ _id: 'u3', name: 'Dr. Carlos', role: 'medico' }], workingHours: [], allowAppointmentsOutsideWorkingHours: true }
  patients = () => patientsPage(person)
  client.get.mockImplementation((url, options) => {
    if (url === '/v2/units') return Promise.resolve({ data: { units: [], defaultUnitId: null } })
    if (url === '/v2/patients') return patients(options.params)
    if (url === '/v2/patients/p1') return answer({ patient: person })
    if (url.includes('/appointments/a5')) return answer({ appointment: { _id: 'a5', patient: person, doctor: { _id: 'u3' } } })
    return answer({ conflict: false, appointments: [], pagination: { page: 1, pages: 1, total: 0 } })
  })
})
afterEach(() => { wrapper?.unmount(); wrapper = null; delete Element.prototype.scrollIntoView })

const real = ['PatientPanel', 'SummaryRows', 'MoneyLines', 'ChoiceList', 'AppButton', 'AppSearchInput', 'SwitchRow', 'AppDateField', 'FormInput', 'PopoverRoot', 'PopoverAnchor', 'DiscountMode']
const directives = Object.fromEntries(['auto-animate', 'can', 'phone-mask', 'cpf-mask', 'cnpj-mask', 'cep-mask', 'click-outside', 'tooltip'].map(name => [name, {}]))
async function open(view, props = {}, extra = {}) {
  wrapper = shallowMount(view, { props, global: { plugins: [pinia], directives, stubs: { StepDrawer: { name: 'StepDrawer', props: ['steps', 'finishLabel'], template: '<div><slot /></div>' }, ...Object.fromEntries(real.map(name => [name, false])), ...extra } } })
  await flushPromises()
  return wrapper.vm.$.setupState
}
const button = text => wrapper.findAll('button').find(item => item.text().trim() === text)

describe('nome do paciente ao remarcar e agendar retorno', () => {
  it.each([
    ['remarcar só com o id', { _id: 'a5', patient: 'p1', _mode: 'rebook' }],
    ['retorno só com o id', { patient: 'p1', _mode: 'reschedule' }],
    ['retorno com o paciente inteiro', { patient: person, _mode: 'reschedule' }],
  ])('%s', async (_, initialData) => {
    const state = await open(CreateAppointmentModal, { initialData })
    const drawer = wrapper.getComponent({ name: 'StepDrawer' })
    expect(drawer.props('steps')[0].description).toBe('Paulo Alves')
    expect(drawer.props('finishLabel')).toBe(initialData._mode === 'rebook' ? 'Confirmar remarcação' : 'Confirmar retorno')
    state.currentStep = 3
    await flushPromises()
    expect(wrapper.text()).toContain('Paulo Alves')
  })

  it.each([['calendário', CalendarView, 'initialAppointmentData'], ['atendimentos', AppointmentsView, 'modalInitialData']])('a tela %s manda o paciente com nome', async (_, view, target) => {
    const state = await open(view)
    const appointment = { _id: 'a5', patient: person, startTime: '2027-01-05T13:00:00Z', endTime: '2027-01-05T13:30:00Z' }
    state.handleReschedule(appointment)
    expect(state[target].patient.name).toBe('Paulo Alves')
    state.handleReturn({ originalEvent: appointment })
    expect(state[target]).toMatchObject({ _mode: 'reschedule', patient: { _id: 'p1', name: 'Paulo Alves' } })
  })

  it('o atendimento também', async () => {
    const state = await open(AttendanceView)
    state.patient = person
    state.openReturnAppointmentModal(0)
    expect(state.returnAppointmentInitialData.patient).toMatchObject(person)
  })
})

describe('lista de pacientes do novo agendamento', () => {
  it('não usa a lista nem os filtros da tela Pacientes', async () => {
    const store = usePatientsStore()
    await store.fetchAllPatients(1, 10, { professional: 'u3' })
    store.allPatients = []
    client.get.mockClear()
    await open(CreateAppointmentModal)
    expect(client.get.mock.calls.find(([url]) => url === '/v2/patients')[1].params).toEqual({ page: 1, limit: 100 })
    expect(wrapper.text()).toContain('Paulo Alves')
    expect(store.allPatients).toEqual([])
  })

  it('falhou sem nada digitado: mostra o motivo e tenta de novo', async () => {
    patients = () => Promise.reject(new Error('Network Error'))
    await open(CreateAppointmentModal)
    expect(wrapper.text()).not.toContain('Nenhum paciente')
    patients = () => patientsPage(person)
    await button('Tentar de novo').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Paulo Alves')
  })

  it('só diz que não há pacientes quando a clínica não tem nenhum', async () => {
    patients = params => (params.search ? patientsPage() : patientsPage(person))
    const state = await open(CreateAppointmentModal)
    state.searchPeople('zzz')
    await vi.waitFor(() => expect(client.get.mock.calls.some(([, options]) => options?.params?.search === 'zzz')).toBe(true))
    wrapper.unmount()
    patients = () => patientsPage()
    await open(CreateAppointmentModal)
    expect(wrapper.text()).toContain('Nenhum paciente cadastrado ainda.')
    wrapper.unmount()
    permissionsMock.deny(['pacientes.view'])
    await open(CreateAppointmentModal)
    expect(wrapper.text()).not.toContain('Nenhum paciente cadastrado')
  })
})

describe('campo de um dia', () => {
  const field = (modelValue = '') => {
    wrapper = mount(AppDateField, { attachTo: document.body, props: { label: 'Vencimento', modelValue, 'onUpdate:modelValue': value => wrapper.setProps({ modelValue: value }) } })
    return wrapper.get('input')
  }
  const last = () => wrapper.emitted('update:modelValue')?.at(-1)[0]

  it('aceita digitar com ou sem barra', async () => {
    const input = field()
    await input.setValue('3101')
    expect(input.element.value).toBe('31/01/')
    await input.setValue('31012027')
    expect(input.element.value).toBe('31/01/2027')
    expect(last()).toBe('2027-01-31')
    await input.setValue('')
    expect(last()).toBe('')
  })

  it('data que não existe não sai do campo e avisa ao sair', async () => {
    const input = field('2027-01-31')
    expect(input.element.value).toBe('31/01/2027')
    await input.setValue('31/02/2027')
    expect(last()).toBe('')
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    await input.trigger('blur')
    expect(wrapper.get('[role=alert]').text()).toContain('Use uma data que exista')
    expect(input.element.value).toBe('31/02/2027') // o que a pessoa digitou continua lá
  })

  it('escolhe no mês e passar pelo campo sem escrever não muda nada', async () => {
    const input = field('2027-01-31')
    await input.trigger('focus')
    await input.trigger('blur')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    const day = [...document.querySelectorAll('.day')].find(item => item.textContent.trim() === '15')
    day.click()
    await flushPromises()
    expect(last()).toBe('2027-01-15')
    expect(input.element.value).toBe('15/01/2027')
  })
})

describe('dinheiro', () => {
  const checkout = { procedures: [{ _id: 'd1', procedureId: 'pr1', name: 'Toxina', originalValue: 300, finalValue: 300 }], patientId: 'p1', appointmentId: 'a5', patientName: 'Paulo', appointmentDate: 'hoje', appointmentTime: '14:00' }
  it.each([
    ['2027-01-31', ['2027-01-31', '2027-02-28', '2027-03-31']],
    ['2028-01-30', ['2028-01-30', '2028-02-29', '2028-03-30']],
    ['2026-12-15', ['2026-12-15', '2027-01-15', '2027-02-15']],
  ])('parcelas a partir de %s usam o último dia do mês curto', async (dueDate, expected) => {
    const state = await open(CheckoutModal, checkout)
    Object.assign(state, { dueDate, useInstallments: true, installmentCount: 3 })
    expect(state.generatedInstallments.map(part => part.dueDate)).toEqual(expected)
  })

  it('"Usar" leva até o pagamento', async () => {
    const seen = []
    Element.prototype.scrollIntoView = function () { seen.push(this.textContent) }
    const state = await open(CheckoutModal, { ...checkout, agreedPayments: [{ method: 'PIX', amountCents: 10000 }] })
    state.activeStep = 2
    await flushPromises()
    await button('Usar').trigger('click')
    await flushPromises()
    expect(seen).toHaveLength(1)
    expect(seen[0]).toContain('Receber agora')
  })

  it('importar mostra o desconto no total e a soma fecha', async () => {
    client.get.mockImplementation(() => answer({ budgets: [{ _id: 'or1', name: 'Facial', status: 'SENT', totalFinal: 900, procedures: [{ _id: 'l1', name: 'Toxina', quantity: 1, finalValue: 600 }, { _id: 'l2', name: 'Peeling', quantity: 1, finalValue: 400 }] }], pagination: { page: 1, pages: 1 } }))
    await open(ImportBudgetModal, { patientId: 'p1', appointmentId: 'a5', initialBudgetId: 'or1' })
    expect(wrapper.text()).toMatch(/Desconto no total−R\$\s100,00/)
    permissionsMock.deny(['financeiro.valores'])
    wrapper.unmount()
    await open(ImportBudgetModal, { patientId: 'p1', appointmentId: 'a5', initialBudgetId: 'or1' })
    expect(wrapper.text()).not.toContain('Desconto no total')
  })

  it('desconto maior que o valor: um aviso só, sem conta negativa', async () => {
    useProceduresStore().procedures = [{ _id: 'pr2', name: 'Limpeza', pricingType: 'FIXED', baseValue: 280 }]
    const state = await open(AddProcedureModal)
    state.pick({ _id: 'pr2' })
    await flushPromises()
    state.currentStep = 2
    state.discountInput = '500'
    expect(state.validateStep(2)).toBe(false)
    await flushPromises()
    expect(wrapper.text().split('O desconto não pode ser maior que o valor.')).toHaveLength(2)
    expect(wrapper.text()).not.toContain('−')
    expect(wrapper.text()).not.toContain('Valor final')
  })
})

it('erro de endereço rola até a mensagem', async () => {
  const seen = []
  Element.prototype.scrollIntoView = function () { seen.push(this.textContent) }
  client.get.mockImplementation(url => (url === '/v2/units' ? Promise.resolve({ data: { units: [{ _id: 'un1', name: 'Boa Viagem', address: {} }, { _id: 'un2', name: 'Casa Forte', address: {} }], defaultUnitId: null } }) : answer({ patient: person })))
  const state = await open(CreateAppointmentModal, { initialData: { patient: person, _mode: 'reschedule' } })
  state.appointmentData.unitId = ''
  await flushPromises()
  expect(state.validateStep()).toBe(false)
  await flushPromises()
  expect(seen.at(-1)).toBe('Selecione um endereço.')
})

it('conflito: sem data não salva; com data o botão diz o que faz', async () => {
  const state = await open(ConflictDrawer, { blockId: 'b1', initialConflicts: [{ appointmentId: 'a5', patientName: 'Paulo', startTime: '2026-12-30T17:00:00Z', endTime: '2026-12-30T17:30:00Z' }] })
  state.setAction('a5', 'reschedule')
  await flushPromises()
  expect(button('Salvar novo horário').element.disabled).toBe(false)
  state.setDay('a5', '')
  await flushPromises()
  expect(button('Salvar novo horário').element.disabled).toBe(true)
  state.setDay('a5', '2027-01-05')
  expect(state.formByAppointment.a5.date).toEqual(new Date(2027, 0, 5))
})

it('falha ao aplicar termo fala em paciente sem supor gênero', () => {
  expect(describeConsentApplyError(new Error('Network Error')).message).toContain('enviado ao paciente')
})
