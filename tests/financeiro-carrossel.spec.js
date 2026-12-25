// Arrastar os cartões do resumo financeiro no celular troca de cartão, sem erro (Sentry AGENDA-FRONTEND-D8).
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { shallowMount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
import Resumo from '@/views/pages/financeiro/FinanceiroResumoView.vue'

vi.mock('@/stores/employees', () => ({ useEmployeesStore: () => ({ formerProfessionals: [], fetchFormerProfessionals: async () => ({ success: true }) }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => reactive({ currentClinic: { owner: { _id: 'o', name: 'Dra. Ana', role: 'owner' }, staff: [] } }) }))
vi.mock('@/stores/financeiro', () => ({
  useFinanceiroStore: () => ({
    contas: [], movimentosCaixa: [], lucratividadeProcedimentos: [], contasMeta: { total: 0 }, caixaMeta: { total: 0 },
    fetchCategorias: vi.fn(), fetchContas: vi.fn(), fetchCaixa: vi.fn(), fetchResumo: vi.fn(), fetchLucratividadeProcedimentos: vi.fn(),
  }),
}))
vi.mock('@/stores/finance', () => ({
  useFinanceStore: () => ({
    revenueSummary: {}, kpi: {}, comparison: {}, revenueByProcedure: [], topClients: [], topProcedures: [], dailyRevenue: [], previousDailyRevenue: [],
    topClientsPaginated: { data: [] }, topProceduresPaginated: { data: [] },
    fetchDashboardData: vi.fn(), fetchTopClients: vi.fn(), fetchTopProcedures: vi.fn(),
  }),
}))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({}) }))

let wrapper
const errorHandler = vi.fn()
beforeEach(async () => {
  wrapper = shallowMount(Resumo, { global: { directives: { 'auto-animate': {} }, config: { errorHandler } } })
  await flushPromises()
})
afterEach(() => wrapper.unmount())

const active = (shell) => shell.findAll('.carousel-card').findIndex((card) => card.classes('is-active'))
// O jsdom não monta pointerId nem clientX no evento de ponteiro.
const point = (shell, type, clientX) => {
  const event = Object.assign(new Event(type, { bubbles: true }), { pointerId: 1, clientX, pointerType: 'touch' })
  shell.element.dispatchEvent(event)
  return flushPromises()
}

it.each([0, 1])('arrastar o carrossel %i avança e volta um cartão', async (position) => {
  const shell = wrapper.findAll('.mobile-carousel')[position]
  expect(active(shell)).toBe(0)
  await point(shell, 'pointerdown', 200)
  await point(shell, 'pointermove', 140)
  expect(active(shell)).toBe(1)
  await point(shell, 'pointerup', 140)
  await point(shell, 'pointerdown', 140)
  await point(shell, 'pointermove', 200)
  expect(active(shell)).toBe(0)
  expect(errorHandler).not.toHaveBeenCalled()
})
