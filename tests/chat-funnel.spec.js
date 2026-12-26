// Funil: avisos do cartão, busca, quadro (mover, erro, desligado) e bloco no chat. Docs: docs/funil.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { cardAlerts, cardLead, elapsed, funnelFieldErrors, historyText, matchesFilter, matchesSearch, money } from '@/features/funnel/funnel'
import { usePermissionsStore } from '@/stores/permissions'
import * as api from '@/api/funnel'
import FunnelView from '@/views/pages/marketing/pages/FunnelView.vue'
import FunnelContactSection from '@/features/funnel/components/FunnelContactSection.vue'
import FunnelFilter from '@/features/funnel/components/FunnelFilter.vue'
import FunnelLostDrawer from '@/features/funnel/components/FunnelLostDrawer.vue'
import FunnelCardDrawer from '@/features/funnel/components/FunnelCardDrawer.vue'

const { toast, query, replace } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() }, query: {}, replace: vi.fn() }))
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
vi.mock('vue-router', async original => ({ ...await original(), useRoute: () => ({ query }), useRouter: () => ({ replace, push: vi.fn() }) }))
vi.mock('@/api/funnel', () => ({ getBoard: vi.fn(), setFunnelEnabled: vi.fn(), getLostCards: vi.fn(), getContactCard: vi.fn(), getCard: vi.fn(), createCard: vi.fn(), updateCard: vi.fn(), moveCard: vi.fn(), loseCard: vi.fn(), dismissCard: vi.fn() }))

const NOW = new Date('2026-12-24T15:00:00Z').getTime()
const before = minutes => new Date(NOW - minutes * 60000).toISOString()
const card = (extra = {}) => ({ id: 'f1', stage: 'talking', open: true, outcome: null, name: 'José Lima', phone: '5581912345678', phoneFormatted: '(81) 91234-5678', interest: 'Botox', note: null, photoUrl: null, contactId: 'k1', conversationId: 'c1', patientId: null, valueCents: null, estimateCents: null, appointmentAt: null, missedAt: null, budgetRejected: false, waitingSince: null, lostReason: null, lostNote: null, openedAt: before(60), stageChangedAt: before(60), closedAt: null, ...extra })
const board = (cards, enabled = true) => ({ settings: { enabled, startedAt: null }, columns: ['new', 'talking', 'scheduled', 'deciding', 'won'].map(stage => { const list = cards.filter(item => item.stage === stage); return { stage, total: list.length, valueCents: null, cards: list } }) })
const texts = extra => cardAlerts(card(extra), NOW).map(item => `${item.tone}: ${item.text}`)

describe('avisos do cartão', () => {
  it('espera por resposta: chamou agora, amarelo e vermelho', () => {
    expect(texts({ waitingSince: before(1) })).toEqual(['info: Chamou agora'])
    expect(texts({ waitingSince: before(30) })).toEqual(['warning: Sem resposta há 30 min'])
    expect(texts({ waitingSince: before(130) })).toEqual(['danger: Sem resposta há 2 h'])
  })
  it('agenda em horário de Brasília, falta e horário que passou', () => {
    expect(texts({ stage: 'scheduled', appointmentAt: '2026-12-25T17:00:00Z' })).toEqual(['info: Amanhã, 14:00'])
    expect(texts({ stage: 'scheduled', appointmentAt: before(60) })).toEqual(['warning: O horário passou. Veio?'])
    expect(texts({ missedAt: before(60) })).toEqual(['danger: Faltou ou cancelou'])
  })
  it('parado só aparece sem outro aviso, e quem fechou mostra a data', () => {
    expect(texts({ stageChangedAt: before(3 * 1440) })).toEqual(['warning: Parado há 3 dias'])
    expect(texts({ stageChangedAt: before(3 * 1440), waitingSince: before(1) })).toEqual(['info: Chamou agora'])
    expect(texts({ stage: 'won', closedAt: before(60), waitingSince: before(500) })[0]).toContain('success: Fechou em')
  })
  it('destaque: quem espera resposta vem primeiro, e sem aviso mostra o tempo na etapa', () => {
    const lead = extra => cardLead(card(extra), NOW)
    expect(lead({ missedAt: before(60), waitingSince: before(130) })).toEqual({ lead: '2 h', hint: 'sem resposta', tone: 'danger', also: 'Faltou ou cancelou' })
    expect(lead({ stage: 'scheduled', appointmentAt: '2026-12-25T17:00:00Z' })).toEqual({ lead: '14:00', hint: 'amanhã', tone: 'info', also: '' })
    expect(lead({ stage: 'scheduled', appointmentAt: before(60) })).toMatchObject({ lead: '11:00', hint: 'hoje. Veio?', tone: 'warning' })
    expect(lead({ stageChangedAt: before(3 * 1440) })).toMatchObject({ lead: '3 dias', hint: 'parado', tone: 'warning' })
    expect(lead({})).toMatchObject({ lead: '1 h', hint: 'na etapa', tone: '' })
  })
  it('filtros rápidos separam quem precisa de ação', () => {
    const waiting = card({ waitingSince: before(30), stageChangedAt: before(9000) })
    expect(matchesFilter(waiting, 'waiting', NOW)).toBe(true)
    expect(matchesFilter(waiting, 'parked', NOW)).toBe(false)
    expect(matchesFilter(card({ stageChangedAt: before(9000) }), 'parked', NOW)).toBe(true)
    expect(matchesFilter(card({ missedAt: before(30) }), 'rebook', NOW)).toBe(true)
    expect(matchesFilter(card({ stage: 'won', open: false, waitingSince: before(30) }), 'waiting', NOW)).toBe(false)
  })
  it('textos, busca sem acento e erro por campo', () => {
    expect(elapsed(before(1440), NOW)).toBe('1 dia')
    expect(money(120000)).toMatch(/1\.200/)
    expect(matchesSearch(card(), 'jose')).toBe(true)
    expect(matchesSearch(card(), '91234-5678')).toBe(true)
    expect(matchesSearch(card(), 'maria')).toBe(false)
    expect(historyText({ from: 'new', to: 'won', reason: 'moved_by_team', at: '', by: null })).toBe('Movido para Fechou')
    expect(funnelFieldErrors({ response: { data: { error: { details: { fields: [{ field: 'phone', message: 'Confira.' }] } } } } })).toEqual({ phone: 'Confira.' })
  })
})

const wrappers = []
const show = (component, options = {}) => { const w = mount(component, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' }, teleport: true } }, ...options }); wrappers.push(w); return w }
// Arraste com mouse: aperta no cartão, anda e solta em cima da coluna.
async function drag(w, card, column) {
  document.elementFromPoint = () => column.element
  const send = (type, x) => window.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, clientX: x, clientY: 0 }))
  await card.trigger('pointerdown', { button: 0, pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0 })
  send('pointermove', 40)
  await w.vm.$nextTick()
  const hasGhost = w.find('.drag-ghost-card').exists()
  send('pointerup', 40)
  await w.vm.$nextTick()
  return hasGhost
}
const grant = (...permissions) => usePermissionsStore().applyFromServer({ isOwner: false, permissions })

describe('telas do funil', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    window.matchMedia = vi.fn(query => ({ matches: query.includes('hover'), addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  })
  afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.unstubAllGlobals() })

  it('desligado: só quem mexe no funil vê o botão de ligar', async () => {
    grant('funil.view')
    api.getBoard.mockResolvedValue(board([], false))
    const reader = show(FunnelView)
    await flushPromises()
    expect(reader.text()).toContain('Seu funil está desligado')
    expect(reader.text()).not.toContain('Ligar funil')

    grant('funil.view', 'funil.edit')
    const editor = show(FunnelView)
    await flushPromises()
    api.setFunnelEnabled.mockResolvedValue({})
    api.getBoard.mockResolvedValue(board([card()]))
    await editor.findAll('button').find(b => b.text() === 'Ligar funil').trigger('click')
    await flushPromises()
    expect(api.setFunnelEnabled).toHaveBeenCalledWith(true)
    expect(editor.findAll('.kanban-column')).toHaveLength(5)
  })

  it('arrastar muda de coluna na hora; se a API recusar, volta e avisa', async () => {
    grant('funil.view', 'funil.edit')
    api.getBoard.mockResolvedValue(board([card()]))
    const w = show(FunnelView)
    await flushPromises()
    let reject
    api.moveCard.mockReturnValue(new Promise((_, no) => { reject = no }))
    expect(await drag(w, w.find('.funnel-card'), w.findAll('.kanban-column')[3])).toBe(true)
    await w.find('.funnel-card').trigger('click') // o clique de quem soltou não abre o cartão
    expect(replace).not.toHaveBeenCalled()
    expect(w.findAll('.kanban-column')[3].text()).toContain('José Lima')
    expect(api.moveCard).toHaveBeenCalledWith('f1', 'deciding')
    api.getBoard.mockRejectedValue({ response: { status: 503, data: {} } }) // nem a recarga funciona
    reject({ response: { status: 409, data: { message: 'Este cartão mudou.' } } })
    await flushPromises()
    expect(toast.error).toHaveBeenCalledWith('Este cartão mudou.')
    expect(w.findAll('.kanban-column')[1].text()).toContain('José Lima')
  })

  it('só leitura: cartão não arrasta e não há Adicionar', async () => {
    grant('funil.view')
    api.getBoard.mockResolvedValue(board([card()]))
    const w = show(FunnelView)
    await flushPromises()
    expect(w.find('.funnel-card').classes()).not.toContain('is-draggable')
    expect(await drag(w, w.find('.funnel-card'), w.findAll('.kanban-column')[3])).toBe(false)
    expect(api.moveCard).not.toHaveBeenCalled()
    expect(w.text()).not.toContain('Adicionar')
  })

  it('valor só aparece com a permissão de ver valores, no quadro e na lista', async () => {
    api.getBoard.mockResolvedValue(board([card({ valueCents: 120000 })]))
    for (const [permissions, shown] of [[['funil.view'], false], [['funil.view', 'financeiro.valores'], true]]) {
      grant(...permissions)
      const w = show(FunnelView)
      await flushPromises()
      expect(w.text().includes('1.200')).toBe(shown)
      await w.find('[aria-label="Ver em lista"]').trigger('click')
      expect(w.find('.funnel-list').text().includes('1.200')).toBe(shown)
      await w.find('[aria-label="Ver em quadro"]').trigger('click')
    }
  })

  it('busca sem resultado mostra um aviso só, e Ver todos volta', async () => {
    grant('funil.view')
    api.getBoard.mockResolvedValue(board([card()]))
    const w = show(FunnelView)
    await flushPromises()
    await w.find('[aria-label="Buscar no funil"]').trigger('click')
    await w.find('.search input').setValue('zzz')
    expect(w.text()).toContain('Ninguém encontrado')
    await w.findAll('button').find(b => b.text() === 'Ver todos').trigger('click')
    expect(w.findAll('.funnel-card')).toHaveLength(1)
  })

  it('funil sem ninguém: cada coluna explica quem aparece nela', async () => {
    grant('funil.view')
    api.getBoard.mockResolvedValue(board([]))
    const w = show(FunnelView)
    await flushPromises()
    expect(w.findAll('.kanban-column')[1].text()).toContain('Vem para cá quando a clínica responde.')
  })

  it('não fecharam: mostra o motivo e abre o cartão', async () => {
    grant('funil.view')
    api.getLostCards.mockResolvedValue({ items: [card({ outcome: 'lost', lostReason: 'price', valueCents: 5000 })], pagination: { page: 1, pages: 1, total: 1 } })
    const w = show(FunnelLostDrawer)
    await flushPromises()
    expect(w.text()).toContain('Achou caro')
    expect(w.text()).not.toContain('R$')
    await w.find('.funnel-lost__item').trigger('click')
    expect(w.emitted('open')).toEqual([['f1']])
  })

  it('erro ao abrir mostra tentar de novo', async () => {
    grant('funil.view')
    api.getBoard.mockRejectedValue({ response: { status: 500, data: {} } })
    const w = show(FunnelView)
    await flushPromises()
    expect(w.find('[role="alert"]').text()).toContain('Tentar de novo')
  })

  it('cartão: responder vai para a conversa, remarcar abre a agenda, e o filtro separa', async () => {
    grant('funil.view', 'funil.edit', 'chat.read', 'atendimentos.create')
    api.getBoard.mockResolvedValue(board([
      card({ waitingSince: new Date().toISOString() }),
      card({ id: 'f2', name: 'Rita Alves', patientId: 'p2', missedAt: new Date().toISOString() }),
    ]))
    const w = show(FunnelView, { global: { stubs: { teleport: true, CreateAppointmentModal: true, RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } })
    await flushPromises()
    const [first, second] = w.findAll('.funnel-card')
    expect(first.text()).toContain('Responder')
    expect(second.text()).toContain('Remarcar')
    await second.findAll('button').find(b => b.text() === 'Remarcar').trigger('click')
    expect(replace).not.toHaveBeenCalled()
    w.findComponent(FunnelFilter).vm.$emit('update:modelValue', 'rebook')
    await flushPromises()
    expect(w.findAll('.funnel-card')).toHaveLength(1)
    expect(w.text()).toContain('Rita Alves')
  })

  it('perdido exige motivo', async () => {
    grant('funil.view', 'funil.edit')
    api.getCard.mockResolvedValue({ ...card(), history: [] })
    const w = show(FunnelCardDrawer, { props: { cardId: 'f1' } })
    await flushPromises()
    await w.findAll('button').find(b => b.text() === 'Não fechou').trigger('click')
    await w.findAll('button').find(b => b.text() === 'Marcar como perdido').trigger('click')
    expect(w.text()).toContain('Escolha o motivo.')
    expect(api.loseCard).not.toHaveBeenCalled()
  })

  it('no chat: some com o funil desligado e oferece colocar quem está fora', async () => {
    grant('funil.view', 'funil.edit')
    api.getContactCard.mockResolvedValue({ enabled: false, notLead: false, card: null })
    const off = show(FunnelContactSection, { props: { contactId: 'k1' } })
    await flushPromises()
    expect(off.find('section').exists()).toBe(false)
    api.getContactCard.mockResolvedValue({ enabled: true, notLead: false, card: null })
    const out = show(FunnelContactSection, { props: { contactId: 'k1' } })
    await flushPromises()
    api.createCard.mockResolvedValue(card())
    await out.findAll('button').find(b => b.text() === 'Colocar no funil').trigger('click')
    expect(api.createCard).toHaveBeenCalledWith({ contactId: 'k1' })
  })
})
