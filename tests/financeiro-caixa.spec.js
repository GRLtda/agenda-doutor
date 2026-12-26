// Caixa: totais do período, dias, lado de cada movimento e o movimento aberto. Regras: docs/financeiro-contas.md
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, RouterLinkStub } from '@vue/test-utils'
import { answer, doctor, fakeRouter, money, openScreen, owner, prepareBrowser } from './helpers/finance-screen.js'

const api = vi.hoisted(() => ({ getCaixa: vi.fn(), getResumo: vi.fn(), getConta: vi.fn() }))
const mocks = vi.hoisted(() => ({ router: null, store: {} }))
vi.mock('@/api/financeiro', () => api)
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/financeiro', () => ({ useFinanceiroStore: () => mocks.store }))
vi.mock('@/stores/employees', () => ({ useEmployeesStore: () => ({ formerProfessionals: [], fetchFormerProfessionals: async () => ({ success: true }) }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: { owner, staff: [doctor] } }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.router.route, useRouter: () => mocks.router }))
import Caixa from '@/views/pages/financeiro/FinanceiroCaixaView.vue'

const movement = (id, type, side, settledAt, amountCents) => ({ _id: id, type, method: 'PIX', amountCents, settledAt, accountId: { _id: `conta-${id}`, title: `Título ${id}`, type: side, party: { name: `Pessoa ${id}` } } })
const movements = [
  movement('a', 'RECEIPT', 'RECEIVABLE', '2026-12-26T12:00:00Z', 90000),
  movement('b', 'REVERSAL', 'RECEIVABLE', '2026-12-26T11:00:00Z', 20000),
  movement('c', 'PAYMENT', 'PAYABLE', '2026-12-25T12:00:00Z', 30000),
  movement('d', 'REVERSAL', 'PAYABLE', '2026-12-25T11:00:00Z', 10000),
]
const cash = { receivedCents: 90000, paidCents: 30000, reversalsCents: 30000, balanceCents: 50000, daily: [{ date: '2026-12-25', inCents: 0, outCents: 20000 }, { date: '2026-12-26', inCents: 70000, outCents: 0 }] }
let wrapper
beforeEach(() => {
  prepareBrowser()
  mocks.router = fakeRouter('financeiro-caixa')
  api.getCaixa.mockImplementation(async ({ page, limit }) => answer({ movimentos: movements.slice((page - 1) * limit, page * limit), pagination: { page, total: movements.length } }))
  api.getResumo.mockImplementation(async () => answer({ cash }))
  api.getConta.mockImplementation(async id => answer({ conta: { _id: id, type: 'RECEIVABLE', status: 'PAID', amountCents: 90000, paidAmountCents: 90000, remainingAmountCents: 0, dueDate: '2026-11-10T15:00:00Z' }, baixas: [] }))
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers(); vi.restoreAllMocks() })
const open = async () => { wrapper = await openScreen(Caixa) }

it('os totais são do período inteiro, sem os estornos, e cada dia mostra o seu', async () => {
  await open()
  expect(money(wrapper.find('.overview').text())).toMatch(/já sem R\$ 300 de estornos ?R\$ 500 ?Entrou ?R\$ 700 ?Saiu ?R\$ 200/)
  expect(wrapper.findAll('.finance-list h3').map(item => money(item.text()))).toEqual(['Hoje, 26 de dez+ R$ 700', 'Ontem, 25 de dez− R$ 200'])
})

it('entrada em verde, saída em vermelho; o estorno vai para o lado contrário da conta', async () => {
  await open()
  expect(wrapper.findAll('.split-row .amount').map(item => [money(item.text()), item.classes('is-in')])).toEqual([['+ R$ 900', true], ['− R$ 200', false], ['− R$ 300', false], ['+ R$ 100', true]])
})

it('o movimento aberto leva à conta dele, no mês em que ela vence', async () => {
  await open()
  const link = wrapper.findAllComponents(RouterLinkStub).find(item => item.text().includes('Ver conta'))
  expect(link.props('to')).toEqual({ name: 'financeiro-a-receber', query: { dueStart: '2026-11-01', dueEnd: '2026-11-30', conta: 'conta-a' } })
})

it('movimento de conta excluída continua no caixa, sem link', async () => {
  api.getCaixa.mockImplementation(async () => answer({ movimentos: [{ ...movements[0], accountId: null }], pagination: { total: 1 } }))
  await open()
  expect(wrapper.find('.split-row').text()).toContain('Conta excluída')
  expect(wrapper.text()).toContain('não está mais disponível')
  expect(api.getConta).not.toHaveBeenCalled()
})

it('abre com as datas do endereço e traz o resto ao descer', async () => {
  mocks.router = fakeRouter('financeiro-caixa', { startDate: '2026-12-12', endDate: '2026-12-12', professionalId: 'doctor' })
  const many = Array.from({ length: 55 }, (_, i) => movement(`m${i}`, 'RECEIPT', 'RECEIVABLE', '2026-12-12T12:00:00Z', 100))
  api.getCaixa.mockImplementation(async ({ page, limit }) => answer({ movimentos: many.slice((page - 1) * limit, page * limit), pagination: { total: 55 } }))
  await open()
  expect(api.getCaixa.mock.calls[0][0]).toMatchObject({ startDate: '2026-12-12', endDate: '2026-12-12', professionalId: 'doctor' })
  wrapper.findComponent({ name: 'FinanceList' }).vm.$emit('more')
  await flushPromises()
  expect(wrapper.findAll('.split-row')).toHaveLength(55)
})

it('vazio e falha têm texto próprio, e tentar de novo recupera', async () => {
  api.getCaixa.mockImplementationOnce(async () => answer({ movimentos: [], pagination: { total: 0 } }))
  await open()
  expect(wrapper.text()).toContain('Nenhum movimento em dezembro')
  wrapper.unmount()
  api.getCaixa.mockRejectedValueOnce(new Error('rede'))
  await open()
  expect(wrapper.text()).toContain('Não carregou')
  await wrapper.findAll('button').find(item => item.text() === 'Tentar de novo').trigger('click')
  await flushPromises()
  expect(wrapper.findAll('.split-row')).toHaveLength(4)
})

it('estorno de conta excluída usa o lado que a API informa; sem ele, fica cinza e sem sinal', async () => {
  const gone = (id, accountType) => ({ ...movements[1], _id: id, accountId: null, ...(accountType && { accountType }) })
  api.getCaixa.mockImplementation(async () => answer({ movimentos: [gone('x', 'PAYABLE'), gone('y', 'RECEIVABLE'), gone('z')], pagination: { total: 3 } }))
  await open()
  expect(wrapper.findAll('.split-row .amount').map(item => [money(item.text()), item.classes('is-in'), item.classes('is-out')])).toEqual([['+ R$ 200', true, false], ['− R$ 200', false, true], ['R$ 200', false, false]])
  expect(wrapper.find('.hero').text()).toContain('Estorno de um pagamento')
  await wrapper.findAll('.split-row')[2].trigger('click')
  expect(wrapper.find('.hero strong').classes()).toEqual(['is-unknown'])
  expect(money(wrapper.find('.hero').text())).toBe('EstornoR$ 200')
})

it('a cor do total do dia segue o sinal quando só houve estorno', async () => {
  api.getResumo.mockImplementation(async () => answer({ cash: { ...cash, daily: [{ date: '2026-12-26', inCents: -20000, outCents: 0 }, { date: '2026-12-25', inCents: 0, outCents: -10000 }] } }))
  await open()
  expect(wrapper.findAll('.day em').map(item => [money(item.text()), item.classes()[0]])).toEqual([['− R$ 200', 'is-out'], ['+ R$ 100', 'is-in']])
})

it('com datas soltas, o vazio fala do período; filtro em uso marca o botão', async () => {
  mocks.router = fakeRouter('financeiro-caixa', { startDate: '2026-12-10', endDate: '2026-12-18', professionalId: 'doctor' })
  api.getCaixa.mockImplementation(async () => answer({ movimentos: [], pagination: { total: 0 } }))
  await open()
  expect(wrapper.text()).toContain('Nenhum movimento neste período')
  expect(wrapper.find('.trigger .mark').exists()).toBe(true)
  expect(wrapper.find('.trigger').attributes('aria-label')).toMatch(/^Período e filtros: .*, com filtro$/)
})
