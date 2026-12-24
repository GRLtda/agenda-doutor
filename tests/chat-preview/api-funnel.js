// Funil em memória para a prévia. Pessoas inventadas.
const ago = hours => new Date(Date.now() - hours * 3600e3).toISOString()
const ORDER = ['new', 'talking', 'scheduled', 'deciding', 'won']
let enabled = new URLSearchParams(location.search).get('funil') !== 'off'
let seq = 0
const make = (name, stage, extra = {}) => ({
  id: `f${++seq}`, stage, open: stage !== 'won', outcome: stage === 'won' ? 'won' : null, source: 'whatsapp', name, photoUrl: null,
  phone: '5581900000000', phoneFormatted: '(81) 90000-0000', contactId: null, conversationId: 'c1', patientId: null, interest: null, note: null,
  valueCents: null, estimateCents: null, appointmentAt: null, missedAt: null, budgetRejected: false, waitingSince: null, lostReason: null, lostNote: null,
  openedAt: ago(100), stageChangedAt: ago(5), closedAt: stage === 'won' ? ago(30) : null,
  history: [{ from: null, to: 'new', reason: 'contact_arrived', at: ago(100), by: null }, { from: 'new', to: stage, reason: 'moved_by_team', at: ago(5), by: 'Ana Souza' }], ...extra,
})
const cards = [
  make('Juliana Prado', 'new', { interest: 'Botox', waitingSince: ago(0.02) }),
  make('Marcos Vinícius Albuquerque de Oliveira', 'new', { waitingSince: ago(2.2) }),
  make('Renata Lima', 'talking', { interest: 'Preenchimento labial', valueCents: 120000, estimateCents: 120000, waitingSince: ago(0.5) }),
  make('Paulo Sérgio', 'talking', { interest: 'Avaliação', missedAt: ago(20), patientId: 'p1' }),
  make('Beatriz Campos', 'talking', { interest: 'Limpeza de pele', stageChangedAt: ago(75) }),
  make('Carla Nunes', 'scheduled', { interest: 'Avaliação', patientId: 'p2', appointmentAt: ago(-24) }),
  make('Tiago Reis', 'scheduled', { interest: 'Botox', patientId: 'p3', appointmentAt: ago(3), valueCents: 90000, estimateCents: 90000 }),
  make('Fernanda Rocha', 'deciding', { interest: 'Harmonização', valueCents: 480000, patientId: 'p4', stageChangedAt: ago(90) }),
  make('Luciana Melo', 'won', { interest: 'Botox', valueCents: 110000, patientId: 'p5' }),
]
const find = id => cards.find(card => card.id === id)
const changed = card => { setTimeout(() => window.dispatchEvent(new Event('funil:changed')), 50); return card }
const wait = value => new Promise(done => setTimeout(() => done(structuredClone(value)), 120))
export const getBoard = () => wait({
  settings: { enabled, startedAt: enabled ? ago(200) : null },
  columns: ORDER.map(stage => {
    const list = cards.filter(card => card.stage === stage && (card.open || card.outcome === 'won'))
    return { stage, total: list.length, valueCents: list.reduce((sum, card) => sum + (card.valueCents || 0), 0) || null, cards: list }
  }),
})
export const setFunnelEnabled = value => { enabled = value; return wait({ settings: { enabled } }) }
export const getLostCards = () => { const items = cards.filter(card => card.outcome === 'lost'); return wait({ items, pagination: { page: 1, pages: 1, total: items.length } }) }
export const getContactCard = () => wait({ enabled, notLead: false, card: find('f3') })
export const getCard = id => wait(find(id))
export const createCard = input => { const card = make(input.name || 'Paciente', 'new', { interest: input.interest, valueCents: input.valueCents ?? null, estimateCents: input.valueCents ?? null }); cards.unshift(card); return wait(changed(card)) }
export const updateCard = (id, input) => wait(changed(Object.assign(find(id), input, 'valueCents' in input ? { estimateCents: input.valueCents } : {})))
export const moveCard = (id, stage) => wait(changed(Object.assign(find(id), { stage, open: stage !== 'won', outcome: stage === 'won' ? 'won' : null, stageChangedAt: ago(0), closedAt: stage === 'won' ? ago(0) : null })))
export const loseCard = (id, reason, note) => wait(changed(Object.assign(find(id), { open: false, outcome: 'lost', lostReason: reason, lostNote: note || null, closedAt: ago(0) })))
export const dismissCard = id => wait(changed(Object.assign(find(id), { open: false, outcome: 'dismissed' })))
