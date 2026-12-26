// Filtro por profissional em Contas e Caixa. O da visão geral está em financeiro-visao-geral.spec.js.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import { answer, doctor, fakeRouter, openScreen, owner, prepareBrowser } from './helpers/finance-screen.js'

const api = vi.hoisted(() => ({ getContas: vi.fn(), getConta: vi.fn(), getCaixa: vi.fn(), getResumo: vi.fn() }))
const mocks = vi.hoisted(() => ({ clinic: null, router: null, employees: null }))
vi.mock('@/api/financeiro', () => api)
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/employees', () => ({ useEmployeesStore: () => mocks.employees }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => mocks.clinic }))
vi.mock('@/stores/financeiro', () => ({ useFinanceiroStore: () => ({ fetchCategorias: vi.fn() }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({}) }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.router.route, useRouter: () => mocks.router }))
import Contas from '@/views/pages/financeiro/FinanceiroContasView.vue'
import Caixa from '@/views/pages/financeiro/FinanceiroCaixaView.vue'

let wrapper
beforeEach(() => {
  prepareBrowser()
  mocks.clinic = reactive({ currentClinic: { owner, staff: [owner, doctor, { _id: 'admin', role: 'admin' }] } })
  mocks.employees = reactive({ formerProfessionals: [], fetchFormerProfessionals: vi.fn().mockResolvedValue({ success: true }) })
  api.getContas.mockImplementation(async () => answer({ contas: [], totals: {}, pagination: { pages: 1 } }))
  api.getCaixa.mockImplementation(async () => answer({ movimentos: [], pagination: { total: 0 } }))
  api.getResumo.mockImplementation(async () => answer({ cash: { balanceCents: 0, daily: [] } }))
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

const SCREENS = [['receber', Contas, { tipo: 'RECEIVABLE' }, 'financeiro-a-receber', api.getContas], ['pagar', Contas, { tipo: 'PAYABLE' }, 'financeiro-a-pagar', api.getContas], ['caixa', Caixa, {}, 'financeiro-caixa', api.getCaixa]]
async function open(component, props, name, query) {
  mocks.router = fakeRouter(name, query)
  wrapper = await openScreen(component, props)
  await wrapper.find('.trigger').trigger('click')
}
const names = () => wrapper.findAll('.professionals button').map(item => item.text())
const choose = async name => { await wrapper.findAll('.professionals button').find(item => item.text() === name).trigger('click'); await flushPromises() }

it.each(SCREENS)('mostra profissionais sem repetir o proprietário em %s e some com um só', async (_, component, props, name) => {
  await open(component, props, name)
  expect(names()).toEqual(['Todos', 'Dra. Ana', 'Dr. Bruno'])
  mocks.clinic.currentClinic.staff = [owner, { _id: 'admin', role: 'admin' }]
  await flushPromises()
  expect(wrapper.find('.professionals').exists()).toBe(false)
})

it('quem já saiu entra no filtro sem repetir a equipe atual', async () => {
  mocks.employees.formerProfessionals = [{ _id: 'doctor', name: 'Dr. Bruno', photoUrl: null, isFormer: false }, { _id: 'old', name: 'Dra. Carla', photoUrl: null, isFormer: true }]
  await open(Caixa, {}, 'financeiro-caixa')
  expect(names().filter(name => name.startsWith('Dr. Bruno'))).toHaveLength(1)
  expect(names().some(name => name.startsWith('Dra. Carla'))).toBe(true)
})

it.each(SCREENS)('escolher vale para %s, fica no endereço com o resto e sai em Todos', async (_, component, props, name, request) => {
  const dates = name === 'financeiro-caixa' ? { startDate: '2026-01-01', endDate: '2026-01-31' } : { dueStart: '2026-01-01', dueEnd: '2026-01-31', status: 'PAID', search: 'Consulta' }
  await open(component, props, name, dates)
  await choose('Dr. Bruno')
  expect(mocks.router.route.query).toEqual({ ...dates, professionalId: 'doctor' })
  expect(request.mock.lastCall[0]).toMatchObject({ professionalId: 'doctor' })
  await wrapper.find('.trigger').trigger('click')
  await choose('Todos')
  expect(mocks.router.route.query).toEqual(dates)
  expect(request.mock.lastCall[0]).not.toHaveProperty('professionalId')
})

it('restaura o profissional do endereço', async () => {
  await open(Caixa, {}, 'financeiro-caixa', { professionalId: 'owner', startDate: '2026-01-01', endDate: '2026-01-31' })
  expect(wrapper.find('.professionals [aria-pressed="true"]').text()).toBe('Dra. Ana')
  expect(api.getCaixa.mock.calls[0][0]).toMatchObject({ professionalId: 'owner', page: 1 })
})
