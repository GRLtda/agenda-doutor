// Visão geral do Financeiro: saldo, comparação, o que resolver, procedimentos, permissões e relatório.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { reactive } from 'vue'

const api = vi.hoisted(() => ({ getResumo: vi.fn(), getAnalise: vi.fn(), getLucratividadeProcedimentos: vi.fn(), getContas: vi.fn() }))
const push = vi.hoisted(() => vi.fn())
const clinic = vi.hoisted(() => ({ current: null }))
vi.mock('@/api/financeiro', () => api)
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/employees', () => ({ useEmployeesStore: () => ({ formerProfessionals: [], fetchFormerProfessionals: async () => ({ success: true }) }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => clinic.current }))
const replace = vi.hoisted(() => vi.fn())
const route = vi.hoisted(() => ({ current: null }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push, replace }), useRoute: () => route.current }))
import { permissionsMock } from './helpers/permissions-mock.js'
import Overview from '@/views/pages/financeiro/FinanceiroResumoView.vue'

const answer = data => ({ data: { data: structuredClone(data) } })
const summary = {
  receivable: { openCents: 754200 }, payable: { openCents: 145780 },
  cash: {
    receivedCents: 500000, paidCents: 200000, reversalsCents: 50000, balanceCents: 250000,
    daily: [{ date: '2026-12-02', inCents: 410000, outCents: 0 }, { date: '2026-12-10', inCents: 40000, outCents: 200000 }],
    byMethod: [{ method: 'PIX', inCents: 450000, outCents: 0 }, { method: 'BOLETO', inCents: 0, outCents: 200000 }],
  },
  revenueByCategory: [{ _id: 'k1', amountCents: 300000, category: { name: 'Injetáveis' } }, { _id: null, amountCents: 100000 }],
  expenseByCategory: Array.from({ length: 8 }, (_, i) => ({ _id: `d${i}`, amountCents: 80000 - i * 1000, category: { name: `Despesa ${i}` } })),
}
const profit = { procedimentos: [{ _id: { procedureId: 'a', name: 'Toxina' }, revenueCents: 200000, costCents: 60000, grossProfitCents: 140000, marginPercent: 70, quantity: 2 }] }
const analysis = { revenueByProcedure: [{ _id: 'Toxina', totalRevenue: 2000, count: 2 }, { _id: 'Avaliação', totalRevenue: 150, count: 1 }], topClients: [{ _id: 'p1', name: 'Carla Nunes', totalRevenue: 1500 }], kpi: { appointmentsCount: 3, averageTicket: 700 } }
const ahead = { RECEIVABLE: { openCents: 754200 }, PAYABLE: { openCents: 145780 } }
const totals = { RECEIVABLE: { openCents: 772200, overdueCents: 354000 }, PAYABLE: { openCents: 0, overdueCents: 0 } }
const money = text => text.replace(/\s/g, ' ')

let wrapper
async function open() {
  wrapper = mount(Overview, { attachTo: document.body, global: { stubs: { RouterLink: RouterLinkStub, PopoverPortal: { template: '<div><slot /></div>' } }, directives: { 'auto-animate': {} } } })
  await flushPromises()
}
const text = () => money(wrapper.text())
const button = (name, root = wrapper) => root.findAll('button').find(item => item.text().trim() === name || item.attributes('aria-label') === name)

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 26, 10), toFake: ['Date'] })
  window.matchMedia = query => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  permissionsMock.reset()
  route.current = reactive({ name: 'financeiro-resumo', query: {} })
  replace.mockImplementation(({ query }) => { route.current.query = query })
  const owner = { _id: 'owner', name: 'Dra. Ana', role: 'owner' }
  clinic.current = reactive({ currentClinic: { name: 'Clínica Aurora', owner, staff: [owner, { _id: 'doctor', name: 'Dr. Bruno', role: 'medico' }] } })
  api.getResumo.mockImplementation(async ({ startDate }) => answer(startDate === '2026-12-01' ? summary : { ...summary, cash: { ...summary.cash, balanceCents: 100000 } }))
  api.getAnalise.mockImplementation(async () => answer(analysis))
  api.getLucratividadeProcedimentos.mockImplementation(async () => answer(profit))
  api.getContas.mockImplementation(async ({ type, dueStart }) => answer({ contas: [], totals: (dueStart === '2026-12-01' ? ahead : totals)[type], pagination: { total: 0 } }))
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers(); vi.restoreAllMocks() })

describe('dinheiro do período', () => {
  it('compara dezembro em andamento com a mesma parte de novembro', async () => {
    await open()
    expect(api.getResumo.mock.calls).toEqual([[{ startDate: '2026-12-01', endDate: '2026-12-31' }], [{ startDate: '2026-11-01', endDate: '2026-11-26' }]])
    expect(text()).toContain('R$ 1.500 a mais que em novembro até o dia 26')
    // Entrou e saiu já sem os estornos: a conta fecha com o saldo.
    expect(money(wrapper.find('.figures').text())).toMatch(/Entrou ?R\$ 4\.500 ?Saiu ?R\$ 2\.000 ?Ainda vai entrar ?R\$ 7\.542 ?e R\$ 1\.457,80 a pagar/)
    expect(text()).toContain('Melhor dia: 2 de dezembro, R$ 4.100')
  })

  it('sem movimento antes, não compara; sem os dias na resposta, fica de pé sem o gráfico', async () => {
    const { daily, ...cash } = summary.cash
    api.getResumo.mockImplementation(async ({ startDate }) => answer(startDate === '2026-12-01' ? { ...summary, cash } : { ...summary, cash: { receivedCents: 0, paidCents: 0, reversalsCents: 0, balanceCents: 0 } }))
    await open()
    expect(text()).not.toContain('a mais que')
    expect(wrapper.find('.chart-card').exists()).toBe(false)
    expect(money(wrapper.find('.figures').text())).toContain('R$ 5.000')
  })

  it('a falha mostra o motivo e tentar de novo recupera', async () => {
    api.getResumo.mockRejectedValueOnce({ response: { status: 400, data: { error: { message: 'Escolha um período menor.' } } } })
    await open()
    expect(text()).toContain('Escolha um período menor.')
    await button('Tentar de novo').trigger('click')
    await flushPromises()
    expect(text()).toContain('Saldo do período')
  })

  it('a resposta de um período que já saiu da tela é descartada', async () => {
    await open()
    let late
    api.getResumo.mockImplementationOnce(() => new Promise(done => { late = done }))
    await button('Período anterior').trigger('click')
    api.getResumo.mockImplementation(async () => answer({ ...summary, cash: { ...summary.cash, balanceCents: 777700 } }))
    await button('Período anterior').trigger('click')
    await flushPromises()
    late(answer({ ...summary, cash: { ...summary.cash, balanceCents: 111100 } }))
    await flushPromises()
    expect(text()).toContain('Outubro')
    expect(money(wrapper.find('.balance').text())).toContain('7.777')
  })
})

it('para resolver: só o que tem valor, cada um levando às contas do mesmo filtro', async () => {
  await open()
  const rows = wrapper.findAllComponents(RouterLinkStub).filter(link => link.props('to').name?.startsWith('financeiro-a-'))
  expect(rows.map(row => money(row.text()))).toEqual(['Recebimentos vencidosR$ 3.540', 'Para receber em 7 diasR$ 4.182'])
  expect(rows[0].props('to')).toEqual({ name: 'financeiro-a-receber', query: { status: 'OVERDUE', dueStart: '2021-12-26', dueEnd: '2026-12-25' } })
  expect(rows[1].props('to').query).toEqual({ status: 'OPEN', dueStart: '2026-12-26', dueEnd: '2027-01-02' })
})

it('junta as categorias depois da quinta em Outras e só mostra formas que receberam', async () => {
  await open()
  const panels = Object.fromEntries(wrapper.findAll('.panel').map(panel => [panel.find('h2').text(), panel]))
  expect(panels['Para onde foi'].findAll('li')).toHaveLength(6)
  expect(money(panels['Para onde foi'].findAll('li')[5].text())).toMatch(/^Outras.*R\$ 2\.220$/)
  expect(panels['De onde veio'].text()).toContain('Sem categoria')
  expect(panels['Como pagaram'].findAll('li')).toHaveLength(1)
})

describe('procedimentos', () => {
  it('uma linha por nome, com custo e sobra ao abrir', async () => {
    await open()
    const rows = wrapper.findAll('.procedures > li')
    expect(rows.map(row => row.find('b').text())).toEqual(['Toxina', 'Avaliação'])
    expect(rows[1].text()).toContain('sem custo')
    await rows[0].find('button').trigger('click')
    expect(money(rows[0].text())).toMatch(/Média por vezR\$ 1\.000.*CustouR\$ 600.*SobrouR\$ 1\.400/)
  })

  it('a falha aparece só nessa parte e o resto continua', async () => {
    api.getAnalise.mockRejectedValue(new Error('rede'))
    await open()
    expect(text()).toContain('Os números não carregaram.')
    expect(money(wrapper.find('.balance').text())).toContain('2.500')
    expect(wrapper.find('.procedures').exists()).toBe(false)
  })

  it('quem não vê valores não pede os custos', async () => {
    permissionsMock.deny(['financeiro.valores', 'pacientes.view'])
    await open()
    expect(api.getLucratividadeProcedimentos).not.toHaveBeenCalled()
    expect(wrapper.findAll('.procedures > li')).toHaveLength(2)
    await wrapper.find('.procedures button').trigger('click')
    expect(wrapper.find('.procedures').text()).not.toMatch(/custo|Custou|Sobrou|sobra/)
    await button('Relatório').trigger('click')
    await flushPromises()
    expect(document.querySelector('.finance-report').textContent).not.toMatch(/Custou|Sobrou/)
    expect(wrapper.findAllComponents(RouterLinkStub).some(link => link.props('to').name === 'detalhes-paciente')).toBe(false)
  })
})

it('o profissional vale para todas as consultas e sai pela etiqueta', async () => {
  await open()
  await wrapper.find('.trigger').trigger('click')
  expect(wrapper.findAll('.professionals button').map(item => item.text())).toEqual(['Todos', 'Dra. Ana', 'Dr. Bruno'])
  await button('Dr. Bruno').trigger('click')
  await flushPromises()
  for (const request of Object.values(api)) expect(request.mock.lastCall[0]).toMatchObject({ professionalId: 'doctor' })
  await button('Tirar o filtro Dr. Bruno').trigger('click')
  await flushPromises()
  for (const request of Object.values(api)) expect(request.mock.lastCall[0]).not.toHaveProperty('professionalId')
})

it('com um profissional só, a escolha não aparece', async () => {
  clinic.current.currentClinic.staff = []
  await open()
  await wrapper.find('.trigger').trigger('click')
  expect(wrapper.find('.professionals').exists()).toBe(false)
})

it('o relatório traz a clínica, o período e as contas em aberto, e fecha com Esc', async () => {
  await open()
  api.getContas.mockImplementation(async ({ type }) => answer({ totals: totals[type], pagination: { total: 2 }, contas: type === 'RECEIVABLE' ? [{ _id: 'c1', title: 'Peeling', status: 'OPEN', remainingAmountCents: 32000, dueDate: '2026-12-20T15:00:00Z', party: { name: 'Samuel' } }, { _id: 'c2', title: 'Já paga', status: 'PAID', remainingAmountCents: 0 }] : [] }))
  await button('Relatório').trigger('click')
  await flushPromises()
  const report = money(document.querySelector('.finance-report').textContent)
  for (const part of ['Clínica Aurora', 'Dezembro', '01/12/2026 a 31/12/2026', 'Peeling', 'Samuel', 'R$ 320']) expect(report).toContain(part)
  expect(report).not.toContain('Já paga')
  expect(document.title).toBe('Relatório financeiro - Dezembro')
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await flushPromises()
  expect(document.querySelector('.finance-report')).toBe(null)
  expect(document.body.classList.contains('is-printing-report')).toBe(false)
})

describe('acertos da revisão', () => {
  const account = (id, extra = {}) => ({ _id: id, title: id, status: 'OPEN', amountCents: 10000, remainingAmountCents: 10000, dueDate: '2026-12-20T15:00:00Z', party: { name: 'Samuel' }, ...extra })
  const report = () => money(document.querySelector('.finance-report').textContent)

  it('relatório busca só as abertas, em todas as páginas e sem repetir a parcial vencida', async () => {
    await open()
    api.getContas.mockClear()
    api.getContas.mockImplementation(async ({ type, status, page }) => {
      const found = { 'OVERDUE1': [account('vencida-1'), account('parcial', { status: 'PARTIAL' })], 'OVERDUE2': [account('vencida-2')], 'OPEN1': [account('aberta')], 'PARTIAL1': [account('parcial', { status: 'PARTIAL' })] }
      return answer({ contas: type === 'RECEIVABLE' ? found[`${status}${page}`] : [], totals: {}, pagination: { total: 0, pages: type === 'RECEIVABLE' && status === 'OVERDUE' ? 2 : 1 } })
    })
    await button('Relatório').trigger('click')
    await flushPromises()
    for (const [{ status }] of api.getContas.mock.calls) expect(['OVERDUE', 'OPEN', 'PARTIAL']).toContain(status)
    for (const id of ['vencida-1', 'vencida-2', 'aberta', 'parcial']) expect(report().split(id)).toHaveLength(2)
    expect(report()).toContain('R$ 7.542')
    // A pagar veio sem linhas, mas há valor: nunca dizer que não há nada.
    expect(report()).toContain('R$ 1.457,80 em aberto no período.')
    expect(report()).not.toContain('Nada em aberto')
  })

  it('o que ainda vai entrar usa o vencimento das contas do período', async () => {
    await open()
    expect(api.getContas).toHaveBeenCalledWith({ type: 'RECEIVABLE', dueStart: '2026-12-01', dueEnd: '2026-12-31', limit: 1 })
    expect(api.getContas).toHaveBeenCalledWith({ type: 'PAYABLE', dueStart: '2026-12-01', dueEnd: '2026-12-31', limit: 1 })
  })

  it('venda parcelada conta uma vez só', async () => {
    api.getLucratividadeProcedimentos.mockImplementation(async () => answer({ procedimentos: [{ ...profit.procedimentos[0], quantity: 10 }] }))
    api.getAnalise.mockImplementation(async () => answer({ ...analysis, revenueByProcedure: [{ _id: 'Toxina', totalRevenue: 2000, count: 1 }] }))
    await open()
    expect(wrapper.find('.procedures > li').text()).toContain('1 vez')
  })

  it('enquanto o novo período carrega, título e Ver caixa continuam no que está na tela', async () => {
    await open()
    let answerLate
    api.getResumo.mockImplementationOnce(() => new Promise(done => { answerLate = done }))
    const link = () => wrapper.findAllComponents(RouterLinkStub).find(item => item.text().trim() === 'Ver caixa').props('to').query
    await button('Período anterior').trigger('click')
    await flushPromises()
    expect(link().startDate).toBe('2026-12-01')
    expect(wrapper.findComponent({ name: 'CashFlowChart' }).props('period')[0].getMonth()).toBe(11)
    answerLate(answer(summary))
    await flushPromises()
    expect(link().startDate).toBe('2026-11-01')
  })

  it('período e profissional ficam no endereço e voltam dele', async () => {
    route.current.query = { startDate: '2026-10-01', endDate: '2026-12-31', professionalId: 'doctor' }
    await open()
    expect(api.getResumo.mock.calls[0][0]).toEqual({ startDate: '2026-10-01', endDate: '2026-12-31', professionalId: 'doctor' })
    expect(text()).toContain('as despesas da clínica não entram')
    expect(text()).toContain('Melhor semana: 30 de nov a 6 de dez')
    await button('Período anterior').trigger('click')
    await flushPromises()
    expect(route.current.query).toEqual({ startDate: '2026-07-01', endDate: '2026-09-30', professionalId: 'doctor' })
  })
})
