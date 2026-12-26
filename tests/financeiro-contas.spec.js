// Contas a receber e a pagar: números, lista por vencimento, conta aberta, ações e permissões. Regras: docs/financeiro-contas.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { answer, doctor, fakeRouter, money, openScreen, owner, prepareBrowser } from './helpers/finance-screen.js'

const api = vi.hoisted(() => ({ getContas: vi.fn(), getConta: vi.fn() }))
const mocks = vi.hoisted(() => ({ store: null, router: null, success: vi.fn(), error: vi.fn() }))
vi.mock('@/api/financeiro', () => api)
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/financeiro', () => ({ useFinanceiroStore: () => mocks.store }))
vi.mock('@/stores/employees', () => ({ useEmployeesStore: () => ({ formerProfessionals: [], fetchFormerProfessionals: async () => ({ success: true }) }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: { owner, staff: [doctor] } }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => mocks }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.router.route, useRouter: () => mocks.router }))
import { permissionsMock } from './helpers/permissions-mock.js'
import Contas from '@/views/pages/financeiro/FinanceiroContasView.vue'

const account = (id, extra = {}) => ({ _id: id, type: 'RECEIVABLE', title: `Título ${id}`, party: { type: 'PATIENT', name: `Pessoa ${id}` }, status: 'OPEN', amountCents: 10000, paidAmountCents: 0, remainingAmountCents: 10000, dueDate: '2026-12-20T15:00:00Z', ...extra })
const totals = { totalCents: 14773000, openCents: 4500500, overdueCents: 100000, dueTodayCents: 50000 }
let accounts
let settlements
let wrapper

/** A API de mentira separa como a de verdade: situação, vencimento e página. */
function list({ status, dueStart, dueEnd, sort, page = 1, limit = 20 }) {
  const day = item => item.dueDate.slice(0, 10)
  const owes = item => item.remainingAmountCents > 0 && item.status !== 'CANCELED'
  const found = accounts.filter(item => day(item) >= dueStart && day(item) <= dueEnd && (!status || (status === 'OVERDUE' ? owes(item) && day(item) < '2026-12-26' : item.status === status)))
    .sort((a, b) => day(a).localeCompare(day(b)) * (sort === '-dueDate' ? -1 : 1))
  return answer({ contas: found.slice((page - 1) * limit, page * limit), totals, pagination: { page, total: found.length, pages: Math.ceil(found.length / limit) } })
}

beforeEach(() => {
  prepareBrowser()
  permissionsMock.reset()
  mocks.router = fakeRouter('financeiro-a-receber')
  accounts = [account('c1')]
  settlements = []
  api.getContas.mockImplementation(async params => list(params))
  api.getConta.mockImplementation(async id => answer({ conta: accounts.find(({ _id }) => _id === id), baixas: settlements }))
  const ok = (data = {}) => vi.fn().mockResolvedValue({ success: true, data })
  mocks.store = { loadingAcao: false, categoriasReceita: [], categoriasDespesa: [], fetchCategorias: vi.fn(), createConta: ok(), updateConta: ok(), deleteConta: ok(), registrarBaixa: ok({ settlement: { _id: 'b1' } }), enviarComprovante: ok(), abrirComprovante: ok({ signedUrl: 'https://arquivos.test/x' }), estornarBaixa: ok() }
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers(); vi.restoreAllMocks() })

const open = async (tipo = 'RECEIVABLE') => { wrapper = await openScreen(Contas, { tipo }) }
const button = name => wrapper.findAll('button').find(item => item.text().trim() === name)
const click = async name => { await button(name).trigger('click'); await flushPromises() }
const dialog = () => wrapper.findAllComponents({ name: 'AppConfirmDialog' }).find(item => item.props('modelValue'))
const confirm = async () => { dialog().vm.$emit('confirm'); await flushPromises() }
const rows = () => wrapper.findAll('.split-row strong').map(item => item.text())
const groups = () => wrapper.findAll('.finance-list h3').map(item => item.text())

describe('números e lista', () => {
  it('os números vêm do período inteiro, não da página, e as partes fecham com o total', async () => {
    await open()
    expect(money(wrapper.find('.overview').text())).toMatch(/147\.730.*1\.000 ?Vencidas.*500 ?Vence hoje.*43\.505 ?A vencer.*102\.725 ?Recebido/)
  })

  it('o que falta vem primeiro: vencidas, hoje, esta semana, meses e, no fim, o que já passou', async () => {
    const paid = { status: 'PAID', paidAmountCents: 10000, remainingAmountCents: 0 }
    accounts = [account('paga', { ...paid, dueDate: '2026-12-10T15:00:00Z' }), account('hoje-paga', { ...paid, dueDate: '2026-12-26T15:00:00Z' }), account('hoje', { dueDate: '2026-12-26T15:00:00Z' }), account('domingo', { dueDate: '2026-12-27T15:00:00Z' }), account('fim', { dueDate: '2026-12-30T15:00:00Z' }), account('vencida')]
    await open()
    expect(groups()).toEqual(['Vencidas', 'Hoje', 'Esta semana', 'Até o fim do mês', 'Dezembro'])
    expect(rows()).toEqual(['vencida', 'hoje', 'hoje-paga', 'domingo', 'fim', 'paga'].map(id => `Pessoa ${id}`))
  })

  it('traz todas as páginas da situação, sem repetir', async () => {
    accounts = Array.from({ length: 45 }, (_, i) => account(`n${i}`))
    await open()
    expect(rows()).toHaveLength(30)
    wrapper.findComponent({ name: 'FinanceList' }).vm.$emit('more')
    await flushPromises()
    expect(new Set(rows()).size).toBe(45)
  })

  it('clicar no número filtra e guarda no endereço; clicar de novo volta', async () => {
    accounts.push(account('parcial-futura', { status: 'PARTIAL', paidAmountCents: 4000, remainingAmountCents: 6000, dueDate: '2026-12-29T15:00:00Z' }))
    await open()
    const next = () => wrapper.findAll('.overview .groups button')[2]
    await next().trigger('click')
    await flushPromises()
    expect(mocks.router.route.query).toEqual({ dueStart: '2026-12-01', dueEnd: '2026-12-31', status: 'NEXT' })
    expect(rows()).toEqual(['Pessoa parcial-futura'])
    await next().trigger('click')
    await flushPromises()
    expect(rows()).toHaveLength(2)
  })

  it('abre com o filtro do link da visão geral e sai dele por Limpar', async () => {
    mocks.router = fakeRouter('financeiro-a-receber', { status: 'OVERDUE', dueStart: '2021-12-26', dueEnd: '2026-12-25', professionalId: 'doctor' })
    await open()
    for (const [params] of api.getContas.mock.calls) expect(params).toMatchObject({ type: 'RECEIVABLE', dueStart: '2021-12-26', dueEnd: '2026-12-25', professionalId: 'doctor' })
    expect(wrapper.find('.finance-list h2').text()).toBe('Vencidas')
    await click('Limpar')
    expect(mocks.router.route.query).toEqual({ dueStart: '2021-12-26', dueEnd: '2026-12-25' })
  })

  it('canceladas e pagas em parte ficam no filtro', async () => {
    accounts.push(account('fora', { status: 'CANCELED' }))
    await open()
    await wrapper.find('.trigger').trigger('click')
    await click('Canceladas')
    expect(rows()).toEqual(['Pessoa fora'])
  })

  it('em Recebido, a paga em parte e vencida vem depois das recebidas, em grupo próprio e em verde', async () => {
    accounts = [account('parte', { status: 'PARTIAL', paidAmountCents: 4000, remainingAmountCents: 6000 }), account('paga', { status: 'PAID', paidAmountCents: 10000, remainingAmountCents: 0 })]
    mocks.router = fakeRouter('financeiro-a-receber', { status: 'PAID' })
    await open()
    expect(groups()).toEqual(['Dezembro', 'Pagas em parte'])
    const amount = wrapper.findAll('.split-row .amount')[1]
    expect(money(amount.text())).toBe('R$ 40de R$ 100')
    expect(amount.classes()).toEqual(expect.arrayContaining(['is-paid', 'is-partly']))
  })

  it.each([
    [{ dueStart: '2026-12-10' }, '2026-12-10', '2026-12-31'],
    [{ dueEnd: '2026-12-10' }, '2026-12-01', '2026-12-10'],
    [{ dueStart: '2027-02-10' }, '2027-02-10', '2027-02-28'],
    [{ dueEnd: '2026-10-10' }, '2026-10-01', '2026-10-10'],
  ])('link com uma data só completa a outra: %o', async (query, dueStart, dueEnd) => {
    mocks.router = fakeRouter('financeiro-a-receber', query)
    await open()
    expect(mocks.router.route.query).toEqual({ dueStart, dueEnd })
  })

  it('lista vazia, busca sem resultado e falha com outra tentativa', async () => {
    accounts = []
    await open()
    expect(wrapper.text()).toContain('Nenhuma conta em dezembro')
    wrapper.unmount()
    mocks.router = fakeRouter('financeiro-a-receber', { search: 'xyz' })
    await open()
    expect(wrapper.text()).toContain('Nada com “xyz”')
    expect(api.getContas.mock.lastCall[0].search).toBe('xyz')
    wrapper.unmount()
    accounts = [account('c1')]
    api.getContas.mockRejectedValueOnce({ response: { status: 400, data: { error: { message: 'Período grande demais.' } } } })
    await open()
    expect(wrapper.text()).toContain('Período grande demais.')
    await click('Tentar de novo')
    expect(rows()).toEqual(['Pessoa c1'])
  })

  it('resposta de um filtro que já mudou é descartada', async () => {
    await open()
    let late
    api.getContas.mockImplementationOnce(() => new Promise(done => { late = done }))
    await wrapper.find('[aria-label="Período anterior"]').trigger('click')
    await wrapper.find('[aria-label="Próximo período"]').trigger('click')
    await flushPromises()
    late(answer({ contas: [account('velha')], totals, pagination: { pages: 1 } }))
    await flushPromises()
    expect(rows()).toEqual(['Pessoa c1'])
  })

  it('trocar entre receber e pagar busca o outro tipo', async () => {
    await open()
    mocks.router.route.name = 'financeiro-a-pagar'
    mocks.router.route.query = {}
    await wrapper.setProps({ tipo: 'PAYABLE' })
    await flushPromises()
    expect(api.getContas.mock.lastCall[0].type).toBe('PAYABLE')
    expect(wrapper.find('h1').text()).toBe('Contas a pagar')
  })
})

describe('conta aberta', () => {
  it('o link do caixa abre a conta mesmo fora da lista', async () => {
    mocks.router = fakeRouter('financeiro-a-receber', { conta: 'c9' })
    api.getConta.mockImplementation(async id => answer({ conta: account(id), baixas: [] }))
    await open()
    expect(api.getConta).toHaveBeenCalledWith('c9')
    expect(wrapper.find('.detail h2').text()).toBe('Título c9')
  })

  it('parcial e vencida mostra as duas coisas', async () => {
    Object.assign(accounts[0], { status: 'PARTIAL', paidAmountCents: 4000, remainingAmountCents: 6000 })
    await open()
    expect(money(wrapper.find('.hero').text())).toMatch(/Falta receber.*60.*Venceu há 6 dias.*R\$ 40 de R\$ 100 já recebidos/)
  })

  it.each([['OPEN', 0], ['CANCELED', 0], ['OPEN', undefined], ['PAID', 10000], ['PARTIAL', 5000]])('permite excluir conta %s (pago: %s), avisando do estorno automático', async (status, paidAmountCents) => {
    Object.assign(accounts[0], { status, paidAmountCents, remainingAmountCents: status === 'PAID' ? 0 : 10000 - (paidAmountCents || 0) })
    await open()
    await click('Excluir')
    expect(dialog().props('description')).toContain('estornado automaticamente')
    await confirm()
    expect(mocks.store.deleteConta).toHaveBeenCalledWith('c1', 'ONE')
  })

  it('desistir da confirmação não exclui', async () => {
    await open()
    await click('Excluir')
    dialog().vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(dialog()).toBeUndefined()
    expect(mocks.store.deleteConta).not.toHaveBeenCalled()
  })

  it('confirmar exclui e atualiza a lista e os números', async () => {
    await open()
    api.getContas.mockClear()
    await click('Excluir')
    accounts = []
    await confirm()
    expect(mocks.success).toHaveBeenCalledWith('Conta excluída.')
    expect(api.getContas.mock.calls.some(([params]) => params.limit === 1)).toBe(true)
    expect(rows()).toEqual([])
  })

  it('a falha mostra o motivo e a conta continua', async () => {
    mocks.store.deleteConta.mockResolvedValue({ success: false, error: 'Falha ao excluir conta.' })
    await open()
    await click('Excluir')
    await confirm()
    expect(mocks.error).toHaveBeenCalledWith('Falha ao excluir conta.')
    expect(mocks.success).not.toHaveBeenCalled()
    expect(rows()).toEqual(['Pessoa c1'])
  })

  it('bloqueia a exclusão durante outra operação', async () => {
    mocks.store.loadingAcao = true
    await open()
    expect(button('Excluir').element.disabled).toBe(true)
  })

  it('conta que se repete oferece excluir também as próximas', async () => {
    await open()
    await click('Excluir')
    expect(wrapper.findComponent({ name: 'FormInput' }).exists()).toBe(false)
    wrapper.unmount()
    accounts[0].recurrence = { active: true }
    await open()
    await click('Excluir')
    wrapper.findComponent({ name: 'FormInput' }).vm.$emit('update:modelValue', true)
    mocks.store.deleteConta.mockResolvedValue({ success: true, data: { keptPaidCount: 1 } })
    await confirm()
    expect(mocks.store.deleteConta).toHaveBeenCalledWith('c1', 'FUTURE')
    expect(mocks.success).toHaveBeenCalledWith(expect.stringContaining('1 conta já paga foi mantida'))
  })

  it('cancela e reabre; com baixa não oferece cancelar e cancelada não oferece editar nem receber', async () => {
    await open()
    await click('Cancelar conta')
    await confirm()
    expect(mocks.store.updateConta).toHaveBeenCalledWith('c1', { status: 'CANCELED' })
    wrapper.unmount()
    Object.assign(accounts[0], { paidAmountCents: 10, remainingAmountCents: 9990, status: 'PARTIAL' })
    await open()
    expect(button('Cancelar conta')).toBeUndefined()
    expect(button('Editar')).toBeDefined()
    wrapper.unmount()
    accounts[0] = account('c1', { status: 'CANCELED' })
    await open()
    expect([button('Editar'), button('Registrar recebimento')]).toEqual([undefined, undefined])
    await click('Reabrir')
    expect(mocks.store.updateConta).toHaveBeenLastCalledWith('c1', { status: 'OPEN' })
  })
})

describe('formulários', () => {
  it('erro de campo da API volta para o formulário', async () => {
    mocks.store.updateConta.mockResolvedValue({ success: false, error: 'x', fields: { amountCents: 'Menor que o já baixado.' } })
    await open()
    await click('Editar')
    const form = wrapper.findComponent({ name: 'FinanceiroContaDrawer' })
    form.vm.$emit('save', { title: 'A' })
    await flushPromises()
    expect(form.props('errors')).toEqual({ amountCents: 'Menor que o já baixado.' })
    expect(mocks.error).not.toHaveBeenCalled()
  })

  it('o mesmo formulário reenviado usa a mesma chave, e a conta criada fica aberta', async () => {
    mocks.store.createConta.mockResolvedValueOnce({ success: false, error: 'Caiu.' }).mockImplementationOnce(async () => { accounts.push(account('nova')); return { success: true, data: { _id: 'nova' } } })
    await open()
    await click('Nova conta')
    const form = wrapper.findComponent({ name: 'FinanceiroContaDrawer' })
    form.vm.$emit('save', { title: 'A' })
    await flushPromises()
    expect(form.props('error')).toBe('Caiu.')
    form.vm.$emit('save', { title: 'A' })
    await flushPromises()
    const [first, second] = mocks.store.createConta.mock.calls
    expect(first[1]).toBe(second[1])
    expect(wrapper.find('.detail h2').text()).toBe('Título nova')
  })

  it('registra o recebimento uma vez só, mesmo se o comprovante falhar', async () => {
    mocks.store.enviarComprovante.mockResolvedValue({ success: false, error: 'Sem espaço.' })
    await open()
    await click('Registrar recebimento')
    wrapper.findComponent({ name: 'FinanceiroBaixaDrawer' }).vm.$emit('save', { amountCents: 1 }, new File(['x'], 'nota.pdf'))
    await flushPromises()
    expect(mocks.store.registrarBaixa).toHaveBeenCalledOnce()
    expect(mocks.error).toHaveBeenCalledWith(expect.stringMatching(/Recebimento registrado, mas o comprovante não foi anexado/))
  })
})

describe('baixas da conta', () => {
  const paid = { _id: 'b1', type: 'RECEIPT', amountCents: 5000, method: 'PIX', settledAt: '2026-12-20T15:00:00Z', attachments: [{ name: 'nota.pdf' }] }
  it('estorna depois de confirmar; a já estornada não oferece de novo', async () => {
    settlements = [paid]
    await open()
    await click('Estornar')
    expect(mocks.store.estornarBaixa).not.toHaveBeenCalled()
    settlements = [paid, { _id: 'b2', type: 'REVERSAL', reversalOf: 'b1', amountCents: 5000, method: 'PIX', settledAt: '2026-12-26T15:00:00Z' }]
    await confirm()
    expect(mocks.store.estornarBaixa).toHaveBeenCalledWith('b1', expect.any(Object))
    expect(money(wrapper.find('.settlements').text())).toMatch(/Estorno.*− R\$ 50.*estornado/)
    expect(button('Estornar')).toBeUndefined()
  })

  it('abre o comprovante pela URL temporária, e o estorno não recebe anexo', async () => {
    settlements = [paid, { _id: 'b2', type: 'REVERSAL', amountCents: 1, method: 'PIX' }]
    const tab = { location: {}, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(tab)
    await open()
    expect(wrapper.findAllComponents({ name: 'ReceiptPicker' })).toHaveLength(1)
    await click('Ver comprovante')
    expect(tab.location.href).toBe('https://arquivos.test/x')
  })

  it('anexa o comprovante depois da baixa', async () => {
    settlements = [{ ...paid, attachments: [] }]
    await open()
    const file = new File(['x'], 'nota.pdf', { type: 'application/pdf' })
    wrapper.findComponent({ name: 'ReceiptPicker' }).vm.$emit('select', file)
    await flushPromises()
    expect(mocks.store.enviarComprovante).toHaveBeenCalledWith('b1', file)
  })
})

it('cada ação só aparece com a permissão dela', async () => {
  settlements = [{ _id: 'b1', type: 'RECEIPT', amountCents: 5000, method: 'PIX' }]
  const actions = { 'financeiro.create': ['Nova conta'], 'financeiro.edit': ['Editar', 'Cancelar conta'], 'financeiro.baixar': ['Registrar recebimento', 'Anexar comprovante'], 'financeiro.estornar': ['Estornar'], 'financeiro.delete': ['Excluir'] }
  for (const [permission, names] of Object.entries(actions)) {
    permissionsMock.reset()
    permissionsMock.deny([permission])
    await open()
    for (const [key, list] of Object.entries(actions)) for (const name of list) expect([name, Boolean(button(name))]).toEqual([name, key !== permission])
    expect(names.length).toBeGreaterThan(0)
    wrapper.unmount()
  }
})
