// API de depuração simulada (mesmos formatos de api-clinic/docs/chat/DEBUG.md) para a prévia.
// Gera rastros novos sozinha, como se mensagens estivessem chegando do Whatszu.
const min = 60 * 1000
const ago = ms => new Date(Date.now() - ms).toISOString()
const wait = (v, ms = 250) => new Promise(r => setTimeout(() => r(v), ms))
const params = new URLSearchParams(window.location.search || window.location.hash.split('?')[1] || '')
const BROKEN = params.get('erro-debug') === '1'
let counter = 0
const id = () => String(++counter).padStart(8, '0') + 'a'.repeat(16)

const people = [
  { id: 'k1', label: 'Maria Souza · …5678' }, { id: 'k2', label: 'João Pedro · …6789' },
  { id: 'k3', label: 'Carla Mendes · …7890' }, { id: 'k4', label: 'Perfil sem nome · …8901' },
  { id: 'k5', label: 'Luciana Prado · …9012' },
]
const contacts = people.map((p, i) => ({
  id: p.id, identity: i === 3 ? 'lid' : 'phone', phoneLast4: p.label.slice(-4),
  displayName: i === 0 ? 'Maria Souza' : null, pushName: p.label.split(' ·')[0].split(' ')[0], savedName: i % 2 === 0 ? p.label.split(' ·')[0] : null,
  savedNameCheckedAt: i % 2 === 0 ? ago(40 * min) : null,
  photo: { stored: i % 3 === 0, checkedAt: ago((i + 1) * 20 * min) }, patientLinked: i % 2 === 0, tags: i % 3, blocked: i === 4,
  createdAt: ago((i + 1) * 90 * min), updatedAt: ago(i * 15 * min),
  conversation: { id: `c${i + 1}`, status: i === 4 ? 'resolved' : 'open', messages: 12 + i * 7, unread: i % 3, assigned: i < 3, lastMessageAt: ago((i + 1) * 11 * min), lastInboundAt: ago((i + 1) * 12 * min) },
}))

const messages = Array.from({ length: 40 }, (_, i) => {
  const inbound = i % 3 !== 1
  const type = ['text', 'text', 'image', 'voice', 'text', 'document'][i % 6]
  const person = people[i % people.length]
  const failed = i === 7
  return {
    id: `m${i + 1}`, conversationId: `c${(i % people.length) + 1}`, contact: person.label, seq: 90 - i,
    direction: inbound ? 'inbound' : 'outbound', source: inbound ? 'contact' : i % 4 === 0 ? 'automation' : i % 5 === 0 ? 'phone' : 'crm',
    type, status: inbound ? 'received' : failed ? 'failed' : ['sent', 'delivered', 'read'][i % 3],
    errorMessage: failed ? 'O WhatsApp não entregou esta mensagem. Confira se o número tem WhatsApp e tente reenviar.' : null,
    attempts: failed ? 3 : 1, externalTail: `K${String(i * 37 + 11).padStart(5, '0')}`.slice(-6), providerTail: inbound ? null : `p${i}${i}x9`.slice(-6),
    hasClientId: !inbound && i % 4 !== 0, isReply: i % 9 === 0, reactions: i % 11 === 0 ? 1 : 0,
    media: ['image', 'voice', 'document'].includes(type) ? {
      status: i === 14 ? 'failed' : i === 2 ? 'pending' : 'stored', mimeType: type === 'image' ? 'image/jpeg' : type === 'voice' ? 'audio/ogg' : 'application/pdf',
      sizeBytes: 48000 + i * 3100, stored: i !== 14 && i !== 2, thumbnail: type === 'image', failureReason: i === 14 ? 'Não foi possível baixar este arquivo do WhatsApp. Peça para a pessoa enviar de novo.' : null,
    } : null,
    sentAt: ago((i + 1) * 6 * min), deliveredAt: !inbound && !failed ? ago((i + 1) * 6 * min - 4000) : null, readAt: !inbound && i % 3 === 2 ? ago((i + 1) * 6 * min - 60000) : null,
    failedAt: failed ? ago((i + 1) * 6 * min - 9000) : null, createdAt: ago((i + 1) * 6 * min),
  }
})

const make = (at, stage, event, outcome, extra = {}) => ({
  id: id(), at, stage, event, outcome, ok: extra.ok !== false, detail: extra.detail || null,
  eventId: extra.eventId === undefined ? `evt_${counter}` : extra.eventId, conversationId: extra.person ? `c${people.indexOf(extra.person) + 1}` : null,
  messageId: extra.messageId || null, contactId: extra.person?.id || null, externalTail: extra.externalTail || null, contact: extra.person?.label || null, meta: extra.meta || null,
})
const traces = []
function addInbound(person, at = Date.now(), { type = 'text', media = false } = {}) {
  const eventId = `evt_${++counter}`
  const tail = `3EB${Math.floor(Math.random() * 9000 + 1000)}`.slice(-6)
  const t = at
  const row = (offset, ...a) => traces.unshift({ ...make(new Date(t + offset).toISOString(), ...a), eventId })
  row(0, 'ingest', 'message.received', 'message_created', { person, externalTail: tail, meta: { type, fromMe: false, hasMedia: media, textLength: 24, seq: 90 + counter, durationMs: 38 + (counter % 40), lagMs: 180 } })
  row(12, 'realtime', 'chat:message.created', 'emitted', { person, eventId: null, meta: { status: 'received', type } })
  row(18, 'realtime', 'chat:conversation.updated', 'emitted', { person, eventId: null, meta: { unread: 1, status: 'open' } })
  if (media) row(900, 'job', 'media', 'stored', { person, eventId: null, meta: { type, sizeBytes: 182000, mime: 'image/jpeg' } })
}
// Histórico inicial.
for (let i = 0; i < 9; i++) addInbound(people[i % people.length], Date.now() - (i + 1) * 3.5 * min, { type: i % 3 === 0 ? 'image' : 'text', media: i % 3 === 0 })
traces.unshift({ ...make(ago(26 * min), 'ingest', 'message.received', 'ignored_group', { person: null, detail: 'Mensagem de grupo: o chat só mostra conversas individuais.', meta: { type: 'text', fromMe: false, textLength: 12 } }) })
traces.unshift({ ...make(ago(18 * min), 'ingest', 'message.received', 'reaction_target_missing', { ok: false, person: people[1], detail: 'A mensagem reagida não está no chat (anterior à sincronização?).', meta: { type: 'reaction', fromMe: false } }) })
traces.unshift({ ...make(ago(14 * min), 'job', 'media', 'failed', { ok: false, person: people[2], eventId: null, detail: 'Não foi possível baixar este arquivo do WhatsApp. Peça para a pessoa enviar de novo.', meta: { type: 'image' } }) })
traces.unshift({ ...make(ago(9 * min), 'job', 'outbound', 'handed_to_provider', { person: people[0], eventId: null, detail: 'Whatszu aceitou a mensagem; os status seguintes chegam pelo webhook.', meta: { type: 'text', attempts: 0 } }) })
traces.unshift({ ...make(ago(8 * min + 40000), 'ingest', 'message.delivered', 'status_updated', { person: people[0], meta: { status: 'delivered', applied: 'delivered', durationMs: 21 } }) })
traces.unshift({ ...make(ago(60 * min), 'connection', 'instance.connected', 'active', { eventId: 'evt_conn', meta: { status: 'ACTIVE' } }) })
traces.sort((a, b) => new Date(b.at) - new Date(a.at))
traces.forEach((row, i) => { row.id = String(100000 - i).padStart(8, '0') + 'b'.repeat(16) })

let nextId = 200000
setInterval(() => {
  if (Math.random() < 0.7) {
    const before = traces.length
    addInbound(people[Math.floor(Math.random() * people.length)], Date.now(), { type: Math.random() < 0.25 ? 'image' : 'text', media: Math.random() < 0.25 })
    for (let i = 0; i < traces.length - before; i++) traces[i].id = String(nextId++).padStart(8, '0') + 'c'.repeat(16)
  }
}, 5000)

const clone = v => JSON.parse(JSON.stringify(v))
const fail = () => new Promise((_, rej) => setTimeout(() => rej({ response: { status: 500, data: { message: 'Não foi possível carregar os dados da depuração agora. Tente de novo em instantes.' } } }), 300))

export const getDebugOverview = () => {
  if (BROKEN) return fail()
  const outcomes = {}
  traces.forEach(t => { const k = `${t.stage}|${t.outcome}|${t.ok}`; outcomes[k] = (outcomes[k] || 0) + 1 })
  return wait({ data: {
    generatedAt: new Date().toISOString(),
    connection: { status: 'ACTIVE', phoneLast4: '4321', instanceTail: 'a1b2c3', connectedAt: ago(60 * min), disconnectedAt: null, lastSyncedAt: ago(2 * min), pausedUntil: null, pauseReason: null },
    environment: { webhookSecretConfigured: true, queueMode: 'deferred', production: false, traceRetentionHours: 72 },
    totals: { contacts: contacts.length, contactsNoSavedName: contacts.filter(c => !c.savedName).length, contactsNoPhoto: contacts.filter(c => !c.photo.stored).length, conversations: contacts.length, messages: 312, failedMessages: 1, unread: 4, media: { pending: 1, stored: 21, failed: 1, skipped: 0 } },
    activity: { lastInboundAt: ago(3 * min), lastOutboundAt: ago(9 * min), lastWebhookAt: traces[0]?.at, lastWebhookEvent: 'message.received', lastTraceAt: traces[0]?.at },
    webhook24h: { received: 148, pending: 0, withError: 1 },
    queue: { mode: 'deferred', counts: null, error: null },
    traces24h: { total: traces.length, errors: traces.filter(t => !t.ok).length, outcomes: Object.entries(outcomes).map(([k, total]) => { const [stage, outcome, ok] = k.split('|'); return { stage, outcome, ok: ok === 'true', total } }).sort((a, b) => b.total - a.total) },
  } })
}

export function getDebugTraces(p = {}) {
  if (BROKEN) return fail()
  let list = traces.filter(t => (!p.stage || t.stage === p.stage) && (p.ok !== 'false' || !t.ok) && (!p.contactId || t.contactId === p.contactId))
  const limit = Number(p.limit) || 50
  if (p.after) return wait({ data: { data: clone(list.filter(t => t.id > p.after)), nextCursor: null } }, 120)
  if (p.before) list = list.filter(t => t.id < p.before)
  const page = list.slice(0, limit)
  return wait({ data: { data: clone(page), nextCursor: list.length > limit ? page[page.length - 1].id : null } })
}

export const getDebugEvent = eventId => wait({ data: {
  eventId, event: 'message.received', receivedAt: ago(2 * min), occurredAt: ago(2 * min), processedAt: ago(2 * min), processingError: null,
  payload: { id: eventId, event: 'message.received', occurredAt: ago(2 * min), data: {
    inboundId: 'ib_9f2c…', instanceId: 'inst-demo', externalId: '3EB0A1B2C3', chatJid: '•••••••••4321@s.whatsapp.net', from: '•••••••••4321@s.whatsapp.net',
    fromMe: false, isGroup: false, pushName: '‹texto de 5 caracteres›', type: 'text', text: '‹texto de 24 caracteres›', media: null,
  } },
} })

export function getDebugContacts(p = {}) {
  if (BROKEN) return fail()
  const q = String(p.search || '').toLowerCase()
  const list = contacts.filter(c => {
    if (q && !`${c.displayName || ''} ${c.savedName || ''} ${c.pushName || ''} ${c.phoneLast4}`.toLowerCase().includes(q)) return false
    if (p.filter === 'no-saved-name') return !c.savedName
    if (p.filter === 'no-photo') return !c.photo.stored
    if (p.filter === 'unlinked') return !c.patientLinked
    if (p.filter === 'blocked') return c.blocked
    return true
  })
  return wait({ data: { data: clone(list), nextCursor: null } })
}

export function getDebugMessages(p = {}) {
  if (BROKEN) return fail()
  const f = p.filter
  const list = messages.filter(m => {
    if (f === 'inbound') return m.direction === 'inbound'
    if (f === 'outbound') return m.direction === 'outbound'
    if (f === 'phone') return m.source === 'phone'
    if (f === 'automation') return m.source === 'automation'
    if (f === 'failed') return m.status === 'failed'
    if (f === 'media-pending') return m.media?.status === 'pending'
    if (f === 'media-failed') return ['failed', 'skipped'].includes(m.media?.status)
    return true
  })
  const start = Number(p.cursor || 0)
  const limit = Number(p.limit) || 50
  const page = list.slice(start, start + limit)
  return wait({ data: { data: clone(page), nextCursor: start + limit < list.length ? String(start + limit) : null } })
}

export const getDebugMessageText = () => wait({ data: { id: 'x', text: 'Oi! Queria saber se tem horário amanhã de manhã para o retorno.' } })
