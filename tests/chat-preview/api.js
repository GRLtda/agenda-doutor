// API do chat simulada em memória para a prévia (mesmos formatos de api-clinic/docs/chat/ROTAS.md).
import { emit } from './realtime.js'

// Depuração (rota /marketing/chat/depuracao): API simulada à parte.
export * from './api-debug.js'

const params = new URLSearchParams(window.location.search || window.location.hash.split('?')[1] || '')
const ROLE = params.get('papel') || 'gerente'
const WA = params.get('wa') !== 'off'
const FAIL = params.get('erro') === '1'
const EMPTY = params.get('vazio') === '1'
const TEAM = params.get('equipe') === '1' // modo equipe: responsável, assumir, transferir
const ME = { id: 'me', name: 'Ana Souza' }
const BIA = { id: 'u2', name: 'Bia Lima' }
const min = 60 * 1000
const ago = ms => new Date(Date.now() - ms).toISOString()
const svg = (color, label) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${color}"/><text x="200" y="160" font-size="28" text-anchor="middle" fill="#fff" font-family="sans-serif">${label}</text></svg>`)}`
const wait = (v, ms = 300) => new Promise(r => setTimeout(() => r(v), ms))
const fail = (status, code, message, fields) => new Promise((_, rej) => setTimeout(() => rej({ response: { status, data: { code, message, fields } } }), 300))
const clone = v => JSON.parse(JSON.stringify(v))

const tags = [
  { id: 't1', name: 'Lead', colorKey: 'blue', contactsCount: 4 },
  { id: 't2', name: 'VIP', colorKey: 'purple', contactsCount: 2 },
  { id: 't3', name: 'Retorno', colorKey: 'green', contactsCount: 3 },
  { id: 't4', name: 'Pós-procedimento', colorKey: 'orange', contactsCount: 1 },
]
const quickReplies = [
  { id: 'q1', shortcut: 'endereco', title: 'Endereço', text: 'Estamos na Rua das Flores, 120 – sala 4, Centro. Tem estacionamento conveniado ao lado. 😊' },
  { id: 'q2', shortcut: 'horario', title: 'Horário', text: 'Atendemos de segunda a sexta, das 8h às 19h, e aos sábados das 8h às 13h.' },
  { id: 'q3', shortcut: 'preparo', title: 'Preparo do botox', text: 'Evite álcool e anti-inflamatórios 24h antes e venha sem maquiagem na região.' },
]
const names = ['Maria Souza', 'João Pedro', 'Carla Mendes', 'Rafael Gomes', 'Luciana Prado', 'Pedro Henrique', 'Juliana Costa', 'Bruno Alves', 'Fernanda Lima', 'Gustavo Rocha', 'Patrícia Nunes', 'Thiago Martins', 'Camila Freitas', 'Diego Ramos']
const contacts = {}
const conversations = []
const messages = {}
let seq = 1000

names.forEach((name, i) => {
  const id = `c${i + 1}`
  const contact = {
    id: `k${i + 1}`, name: i === 3 ? null : name, pushName: name.split(' ')[0], phone: `55119${String(12345678 + i * 1111).slice(0, 8)}`,
    phoneFormatted: `(11) 9${String(1234 + i * 11).padStart(4, '0')}-${String(5678 + i * 7).slice(0, 4)}`,
    photoUrl: i % 4 === 1 ? svg('#6366f1', name[0]) : null,
    patient: i % 3 === 0 ? { id: `p${i + 1}`, name } : null,
    tags: [[tags[0], tags[1], tags[2]], [tags[2]], [], [tags[3]], [tags[0]]][i % 5].map(({ id, name, colorKey }) => ({ id, name, colorKey })),
    blocked: false,
  }
  contacts[contact.id] = contact
  const assigned = i < 5 ? ME : i < 8 ? null : BIA
  conversations.push({
    id, status: i === 12 ? 'resolved' : i === 13 ? 'pending' : 'open', pinned: i === 0 || i === 6, muted: i === 4,
    unreadCount: [3, 0, 1, 0, 0, 2, 0, 5, 0, 0, 0, 0, 0, 0][i], assignedTo: assigned, contact, lastMessageAt: ago((i + 1) * 37 * min),
    lastMessage: null,
  })
  messages[id] = []
})

function addMessage(cid, m) {
  const msg = { id: `m${++seq}`, conversationId: cid, seq, reactions: [], replyTo: null, media: null, errorMessage: null, clientMessageId: null, sentBy: null, ...m }
  messages[cid].push(msg)
  return msg
}
// Conversa rica (c1): todos os tipos.
const base = 2 * 24 * 60 * min
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: 'Oi! Queria saber o valor do botox 😊', status: 'received', sentAt: ago(base) })
addMessage('c1', { direction: 'outbound', source: 'crm', type: 'text', text: 'Olá, Maria! O valor é R$ 1.200 por região. Veja os detalhes em www.exemplo.com.br/botox', status: 'read', sentAt: ago(base - 4 * min), sentBy: ME })
addMessage('c1', { direction: 'outbound', source: 'automation', type: 'text', text: 'Olá, *Maria*! Seu atendimento no *Instituto Exemplo* foi _remarcado_ para:\n\n*Data:* 24/12\n*Hora:* 14h\n\nResponda ~2~ 1 para confirmar.', status: 'delivered', sentAt: ago(26 * 60 * min) })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: '1', status: 'received', sentAt: ago(25 * 60 * min), reactions: [{ emoji: '👍', direction: 'outbound', at: ago(25 * 60 * min) }] })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'image', viewOnce: true, text: null, status: 'received', sentAt: ago(24 * 60 * min) })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'unsupported', text: null, status: 'received', sentAt: ago(23.9 * 60 * min), waiting: true })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'sticker', text: null, status: 'received', sentAt: ago(23.85 * 60 * min), media: { status: 'remote', mimeType: 'image/webp', sizeBytes: 477000 } })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'image', text: null, status: 'received', sentAt: ago(23.8 * 60 * min), media: { previewUrl: svg('#c4b5fd', ''), status: 'remote', mimeType: 'image/jpeg', sizeBytes: 183223 } })
const photo = addMessage('c1', { direction: 'inbound', source: 'contact', type: 'image', text: 'Essa é a região que quero tratar', status: 'received', sentAt: ago(90 * min), media: { status: 'stored', mimeType: 'image/jpeg', sizeBytes: 183223, width: 400, height: 300, fileName: 'foto.jpg', thumbnailUrl: svg('#0ea5e9', 'Foto da paciente') } })
addMessage('c1', { direction: 'outbound', source: 'phone', type: 'text', text: 'Perfeito, vou mostrar para a doutora.', status: 'read', sentAt: ago(85 * min), replyTo: { id: photo.id, type: 'image', preview: 'Essa é a região que quero tratar', direction: 'inbound' } })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'voice', text: '', status: 'received', sentAt: ago(60 * min), media: { status: 'stored', mimeType: 'audio/ogg', sizeBytes: 22000, durationSec: 12 } })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'sticker', text: '', status: 'received', sentAt: ago(58 * min), media: { status: 'stored', mimeType: 'image/webp', sizeBytes: 20000, width: 120, height: 120, thumbnailUrl: svg('#f59e0b', '🙂') } })
addMessage('c1', { direction: 'outbound', source: 'crm', type: 'document', text: '', status: 'delivered', sentAt: ago(40 * min), sentBy: ME, media: { status: 'stored', mimeType: 'application/pdf', sizeBytes: 482000, fileName: 'orcamento-botox.pdf' } })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'video', text: '', status: 'received', sentAt: ago(30 * min), media: { status: 'stored', mimeType: 'video/mp4', sizeBytes: 2400000, durationSec: 34, width: 300, height: 400, thumbnailUrl: svg('#10b981', 'Vídeo') } })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'image', text: '', status: 'received', sentAt: ago(20 * min), media: { status: 'pending', mimeType: 'image/jpeg', width: 400, height: 300 } })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'image', text: '', status: 'received', sentAt: ago(18 * min), media: { status: 'failed', failureReason: 'O arquivo expirou no WhatsApp antes de ser baixado. Peça para o contato enviar de novo.' } })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'location', text: 'https://maps.google.com/?q=-23.55,-46.63', status: 'received', sentAt: ago(15 * min) })
addMessage('c1', { direction: 'outbound', source: 'crm', type: 'text', text: 'Pode vir amanhã às 14h, te espero!', status: 'failed', errorMessage: 'O WhatsApp da clínica estava desconectado na hora do envio.', sentAt: ago(10 * min), sentBy: ME })
addMessage('c1', { direction: 'outbound', source: 'crm', type: 'image', text: 'Campanha de verão ☀️', status: 'read', sentAt: ago(8 * min), sentBy: ME, media: { status: 'stored', mimeType: 'image/jpeg', width: 400, height: 300, thumbnailUrl: svg('#0057ff', 'Campanha de verão') } })
addMessage('c1', { direction: 'outbound', source: 'crm', type: 'interactive', text: 'Quer aproveitar? Toque em uma opção.', status: 'read', sentAt: ago(8 * min - 1000), sentBy: ME, interactive: { kind: 'buttons', title: 'Botox com 20% off', footer: 'Válido até sexta', options: [{ label: 'Quero agendar', kind: 'reply' }, { label: 'Ver valores', kind: 'reply' }, { label: 'Agora não', kind: 'reply' }] } })
addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: 'Combinado, obrigada!', status: 'received', sentAt: ago(37 * min - 36 * min) })
// ?hostil=1: conteúdo que costuma quebrar layout (texto sem espaços, URL enorme, HTML, nome longo, RTL).
if (params.get('hostil') === '1') {
  const long = 'A'.repeat(300)
  addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: long, status: 'received', sentAt: ago(9 * min) })
  addMessage('c1', { direction: 'outbound', source: 'crm', type: 'text', text: `https://exemplo.com.br/${'caminho-muito-longo/'.repeat(20)}?utm=${'x'.repeat(200)}`, status: 'sent', sentAt: ago(8 * min), sentBy: ME })
  addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script> **negrito** {{ 7*7 }}', status: 'received', sentAt: ago(7 * min) })
  addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: 'مرحبا هذه رسالة من اليمين إلى اليسار ' + 'שלום עולם'.repeat(10), status: 'received', sentAt: ago(6 * min) })
  addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: '😀'.repeat(150), status: 'received', sentAt: ago(5 * min) })
  addMessage('c1', { direction: 'outbound', source: 'crm', type: 'document', text: '', status: 'sent', sentAt: ago(4 * min), sentBy: ME, media: { status: 'stored', mimeType: 'application/pdf', sizeBytes: 482000, fileName: `${'relatorio-final-'.repeat(12)}.pdf` } })
  addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: null, status: 'received', sentAt: ago(3 * min) })
  addMessage('c1', { direction: 'inbound', source: 'contact', type: 'unsupported', text: '', status: 'received', sentAt: ago(2 * min) })
  addMessage('c1', { direction: 'inbound', source: 'contact', type: 'text', text: 'linha 1\n\n\n\nlinha 5\n' + 'palavra '.repeat(80), status: 'received', sentAt: 'data-invalida' })
  Object.assign(contacts.k1, { name: 'Maria de Fátima Albuquerque Cavalcanti de Souza e Silva Junior Neto ' + 'Sobrenome'.repeat(8), pushName: 'x'.repeat(100) })
}
// Demais: histórico curto, com muitas na c2 para testar a rolagem para cima.
conversations.slice(1).forEach((c, i) => {
  const count = c.id === 'c2' ? 95 : 3 + (i % 4)
  for (let k = count; k > 0; k--) {
    const out = k % 2 === 0
    addMessage(c.id, { direction: out ? 'outbound' : 'inbound', source: out ? 'crm' : 'contact', type: 'text', text: out ? `Resposta da clínica nº ${k}` : `Mensagem do contato nº ${k}`, status: out ? 'read' : 'received', sentAt: ago((i + 1) * 37 * min + k * 13 * min), sentBy: out ? (c.assignedTo || ME) : null })
  }
})
function refreshLast(c) {
  const last = messages[c.id][messages[c.id].length - 1]
  if (!last) return
  c.lastMessage = { preview: last.type === 'text' ? last.text : (last.text || ''), type: last.type, direction: last.direction, status: last.status, at: last.sentAt }
  c.lastMessageAt = last.sentAt
}
conversations.forEach(refreshLast)
const notes = { k1: [{ id: 'n1', text: 'Prefere horários à tarde. Alergia a dipirona.', author: BIA, createdAt: ago(3 * 24 * 60 * min) }] }

function summary() {
  const list = EMPTY ? [] : conversations
  return {
    unreadConversations: list.filter(c => c.unreadCount).length,
    unreadMessages: list.reduce((s, c) => s + c.unreadCount, 0),
    mine: list.filter(c => c.assignedTo?.id === 'me' && ['open', 'pending'].includes(c.status)).length,
    mineUnread: 0,
    unassigned: list.filter(c => !c.assignedTo && ['open', 'pending'].includes(c.status)).length,
    whatsapp: { connected: WA, status: WA ? 'connected' : 'disconnected' },
    teamMode: TEAM,
    permissions: ROLE === 'recepcionista'
      ? ['chat.read', 'chat.send', 'chat.assign', 'chat.media_download']
      : ['chat.read', 'chat.send', 'chat.assign', 'chat.media_download', 'chat.transfer', 'chat.tags_manage', 'chat.quick_replies_manage', ...(ROLE === 'dono' ? ['chat.debug'] : [])],
  }
}
const sorted = list => [...list].sort((a, b) => (b.pinned - a.pinned) || (new Date(b.lastMessageAt) - new Date(a.lastMessageAt)))
const byId = id => conversations.find(c => c.id === id)
const updated = c => { refreshLast(c); emit('chat:conversation.updated', { conversation: clone(c) }) }

export const getChatSummary = () => wait({ data: summary() }, 150)
export function listConversations(p = {}) {
  if (EMPTY) return wait({ data: { data: [], nextCursor: null } })
  let list = conversations.filter(c => {
    const st = p.status || 'active'
    if (st === 'active' && !['open', 'pending'].includes(c.status)) return false
    if (!['active', 'all'].includes(st) && c.status !== st) return false
    if (p.unread && !c.unreadCount) return false
    if (p.assigned === 'me' && c.assignedTo?.id !== 'me') return false
    if (p.assigned === 'unassigned' && c.assignedTo) return false
    if (p.tagId && !c.contact.tags.some(t => t.id === p.tagId)) return false
    if (p.search) {
      const q = p.search.toLowerCase()
      const digits = q.replace(/\D/g, '')
      if (!((c.contact.name || c.contact.pushName || '').toLowerCase().includes(q) || (digits && c.contact.phone.includes(digits)))) return false
    }
    return true
  })
  list = sorted(list)
  const start = Number(p.cursor || 0)
  const limit = p.limit || 30
  return wait({ data: { data: clone(list.slice(start, start + limit)), nextCursor: start + limit < list.length ? String(start + limit) : null } })
}
export const getConversation = id => (byId(id) ? wait({ data: clone(byId(id)) }) : fail(404, 'CHAT_NOT_FOUND', 'Esta conversa não existe mais.'))
export function listMessages(id, p = {}) {
  const all = messages[id] || []
  const end = p.before ? all.findIndex(m => String(m.seq) === String(p.before)) : all.length
  const start = Math.max(0, end - (p.limit || 40))
  return wait({ data: { data: clone(all.slice(start, end)), nextBefore: start > 0 ? String(all[start].seq) : null } }, 400)
}
let olderPages = 0
export function requestOlderMessages(id) {
  if (++olderPages > 2) return wait({ data: { requested: false } })
  const first = new Date(messages[id][0].sentAt).getTime()
  setTimeout(() => {
    for (let i = 1; i <= 12; i++) {
      const out = i % 2 === 0
      const m = { id: `m${++seq}`, conversationId: id, seq, reactions: [], replyTo: null, media: null, direction: out ? 'outbound' : 'inbound', source: out ? 'phone' : 'contact', type: 'text', text: out ? `Resposta do médico pelo celular (${olderPages}.${i})` : `Mensagem antiga do paciente (${olderPages}.${i})`, status: out ? 'read' : 'received', sentAt: new Date(first - i * 60 * min).toISOString() }
      messages[id].unshift(m)
      emit('chat:message.created', { conversationId: id, message: clone(m) })
    }
  }, 900)
  return wait({ data: { requested: true } })
}
export function markConversationRead(id) { const c = byId(id); if (c) { c.unreadCount = 0 } return wait({ data: {} }) }

function progress(cid, msg) {
  ;['sent', 'delivered', 'read'].forEach((status, i) => setTimeout(() => {
    msg.status = status
    emit('chat:message.updated', { conversationId: cid, message: clone(msg) })
    if (i === 0) updated(byId(cid))
  }, 900 * (i + 1)))
}
export function sendTextMessage(id, { text, clientMessageId, replyToId }) {
  if (FAIL) return fail(409, 'CHAT_WHATSAPP_DISCONNECTED', 'O WhatsApp da clínica está desconectado. Conecte de novo em Marketing → Conexão.')
  const c = byId(id)
  if (TEAM && c.assignedTo && c.assignedTo.id !== 'me') return fail(409, 'CHAT_ASSIGNED_TO_OTHER', `Esta conversa está com ${c.assignedTo.name}. Peça a transferência para responder.`)
  const reply = replyToId ? messages[id].find(m => m.id === replyToId) : null
  const msg = addMessage(id, { direction: 'outbound', source: 'crm', type: 'text', text, status: 'queued', sentAt: new Date().toISOString(), sentBy: ME, clientMessageId, replyTo: reply ? { id: reply.id, type: reply.type, preview: reply.text, direction: reply.direction } : null })
  if (TEAM && !c.assignedTo) c.assignedTo = ME
  c.status = 'open'
  updated(c)
  progress(id, msg)
  return wait({ data: clone(msg) }, 250)
}
export function sendInteractiveMessage(id, payload) {
  if (FAIL) return fail(409, 'CHAT_WHATSAPP_DISCONNECTED', 'O WhatsApp da clínica está desconectado. Conecte de novo em Marketing → Conexão.')
  const c = byId(id)
  const interactive = {
    kind: payload.kind, title: payload.title, footer: payload.footer || null, buttonText: payload.buttonText || null,
    options: payload.options.map(o => ({ label: o.label, description: o.description || null, kind: o.kind || 'reply', url: o.url || null, phone: o.phone || null, action: o.action?.type || 'none' })),
  }
  const msg = addMessage(id, { direction: 'outbound', source: 'crm', type: 'interactive', text: payload.body, interactive, status: 'queued', sentAt: new Date().toISOString(), sentBy: ME, clientMessageId: payload.clientMessageId })
  if (TEAM && !c.assignedTo) c.assignedTo = ME
  updated(c)
  progress(id, msg)
  return wait({ data: clone(msg) }, 250)
}
export const getConversationAppointments = () => wait({ data: { patientLinked: true, data: [{ id: 'a'.repeat(24), startTime: new Date(Date.now() + 2 * 86400000).toISOString(), status: 'Agendado' }] } })
export function sendMediaMessage(id, form, onProgress) {
  if (FAIL) return fail(413, 'CHAT_MEDIA_TOO_LARGE', 'O arquivo passa de 16 MB. Envie um arquivo menor.')
  const file = form.get('file')
  const kind = form.get('kind')
  const type = kind === 'voice' ? 'voice' : kind === 'sticker' ? 'sticker' : file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'audio' : 'document'
  onProgress?.({ loaded: 1, total: 2 })
  const msg = addMessage(id, { direction: 'outbound', source: 'crm', type, text: form.get('caption') || '', status: 'queued', sentAt: new Date().toISOString(), sentBy: ME, clientMessageId: form.get('clientMessageId'), media: { status: 'pending', mimeType: file.type, sizeBytes: file.size, durationSec: Number(form.get('durationSec')) || null, fileName: file.name } })
  setTimeout(() => {
    msg.media = { ...msg.media, status: 'stored', thumbnailUrl: ['image', 'sticker', 'video'].includes(type) ? svg('#3b82f6', 'Enviado') : null }
    emit('chat:message.updated', { conversationId: id, message: clone(msg) })
  }, 1200)
  progress(id, msg)
  return wait({ data: clone(msg) }, 500)
}
export const retryMessage = () => fail(409, 'CHAT_RETRY_NOT_ALLOWED', 'Esta mensagem já está sendo reenviada.')
export function getMessageMediaUrl(id) {
  const msg = Object.values(messages).flat().find(m => m.id === id)
  if (!msg) return fail(404, 'CHAT_NOT_FOUND', 'Arquivo não encontrado.')
  if (msg.media?.status === 'remote') {
    const update = media => { msg.media = { ...msg.media, ...media }; emit('chat:message.updated', { conversationId: msg.conversationId, message: clone(msg) }) }
    setTimeout(() => update({ status: 'pending' }), 200)
    setTimeout(() => update({ status: 'stored', thumbnailUrl: svg('#8b5cf6', msg.type === 'sticker' ? '😺' : 'Foto antiga') }), 2500)
    return fail(409, 'CHAT_MEDIA_LOADING', 'Buscando o arquivo no WhatsApp.')
  }
  if (msg.type === 'voice' || msg.type === 'audio') return wait({ data: { url: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=', expiresAt: new Date(Date.now() + 5 * min).toISOString(), mimeType: 'audio/wav' } })
  if (msg.type === 'document') return wait({ data: { url: 'data:application/pdf;base64,JVBERi0xLjAK', expiresAt: new Date(Date.now() + 5 * min).toISOString(), mimeType: 'application/pdf' } })
  return wait({ data: { url: msg.media?.thumbnailUrl || svg('#64748b', 'Original'), expiresAt: new Date(Date.now() + 5 * min).toISOString(), mimeType: 'image/svg+xml' } })
}

function action(id, fn) { const c = byId(id); fn(c); updated(c); return wait({ data: clone(c) }) }
export const assumeConversation = id => action(id, c => { c.assignedTo = ME })
export const releaseConversation = id => action(id, c => { c.assignedTo = null })
export const resolveConversation = id => action(id, c => { c.status = 'resolved' })
export const reopenConversation = id => action(id, c => { c.status = 'open' })
export const transferConversation = (id, userId) => action(id, c => { c.assignedTo = userId === 'me' ? ME : userId === 'u2' ? BIA : { id: userId, name: userId === 'u3' ? 'Dr. Carlos Mendes' : 'Dra. Paula Reis' } })
export const updateConversation = (id, patch) => action(id, c => Object.assign(c, patch))
export function createConversation(payload) {
  if (payload.phone && payload.phone.replace(/\D/g, '').length < 12) return fail(400, 'CHAT_INVALID_PHONE', 'Este celular não parece válido. Confira o DDD e o número.', { phone: 'Este celular não parece válido. Confira o DDD e o número.' })
  const id = `c${conversations.length + 1}`
  const contact = { id: `k${id}`, name: payload.name || 'Novo contato', pushName: null, phone: payload.phone || '5511912345678', phoneFormatted: '(11) 91234-5678', photoUrl: null, patient: null, tags: [], blocked: false }
  contacts[contact.id] = contact
  const c = { id, status: 'open', pinned: false, muted: false, unreadCount: 0, assignedTo: ME, contact, lastMessageAt: new Date().toISOString(), lastMessage: null }
  conversations.push(c)
  messages[id] = []
  return wait({ data: clone(c) })
}

export function getContact(id) {
  const c = contacts[id]
  const conv = conversations.find(x => x.contact.id === id)
  return wait({ data: { ...clone(c), notesCount: (notes[id] || []).length, mediaCount: (messages[conv?.id] || []).filter(m => m.media).length, patientSummary: c.patient ? { id: c.patient.id, name: c.patient.name, birthDate: '1990-05-10', nextAppointment: { id: 'a1', startTime: new Date(Date.now() + 24 * 60 * min).toISOString(), status: 'Agendado' }, lastAppointment: { id: 'a0', startTime: ago(40 * 24 * 60 * min), status: 'Realizado' }, appointmentsCount: 6 } : null } })
}
function touchContact(id, fn) {
  const c = contacts[id]
  fn(c)
  conversations.filter(x => x.contact.id === id).forEach(x => { x.contact = c })
  return wait({ data: clone(c) })
}
export const updateContact = (id, patch) => touchContact(id, c => { if (patch.displayName) c.name = patch.displayName; if ('blocked' in patch) c.blocked = patch.blocked })
export const linkContactPatient = (id, patientId) => touchContact(id, c => { c.patient = { id: patientId, name: 'Maria Souza' } })
export const unlinkContactPatient = id => touchContact(id, c => { c.patient = null })
export const setContactTags = (id, tagIds) => touchContact(id, c => { c.tags = tags.filter(t => tagIds.includes(t.id)).map(({ id, name, colorKey }) => ({ id, name, colorKey })) })
export const listContactNotes = id => wait({ data: { data: clone(notes[id] || []) } })
export function createContactNote(id, text) { const n = { id: `n${Date.now()}`, text, author: ME, createdAt: new Date().toISOString() }; (notes[id] ||= []).unshift(n); return wait({ data: n }) }
export function deleteContactNote(id, noteId) { notes[id] = (notes[id] || []).filter(n => n.id !== noteId); return wait({ data: null }) }
export const listTags = () => wait({ data: { data: clone(tags) } })
export function createTag(t) { if (tags.some(x => x.name.toLowerCase() === t.name.toLowerCase())) return fail(400, 'CHAT_VALIDATION_FAILED', 'Já existe uma tag com esse nome.', { name: 'Já existe uma tag com esse nome.' }); const tag = { id: `t${Date.now()}`, contactsCount: 0, ...t }; tags.push(tag); return wait({ data: tag }) }
export function updateTag(id, t) { Object.assign(tags.find(x => x.id === id), t); return wait({ data: {} }) }
export function deleteTag(id) { tags.splice(tags.findIndex(x => x.id === id), 1); return wait({ data: null }) }
export const listQuickReplies = () => wait({ data: { data: clone(quickReplies) } })
export function createQuickReply(r) { const q = { id: `q${Date.now()}`, ...r }; quickReplies.push(q); return wait({ data: q }) }
export function updateQuickReply(id, r) { Object.assign(quickReplies.find(x => x.id === id), r); return wait({ data: {} }) }
export function deleteQuickReply(id) { quickReplies.splice(quickReplies.findIndex(x => x.id === id), 1); return wait({ data: null }) }

// Eventos espontâneos: Bia digitando na c1 e mensagem nova na c2 depois de alguns segundos.
if (!EMPTY) {
  setTimeout(() => emit('chat:typing', { conversationId: 'c1', user: BIA }), 4000)
  setTimeout(() => {
    const c = byId('c2')
    const msg = addMessage('c2', { direction: 'inbound', source: 'contact', type: 'text', text: 'Oi, ainda tem horário para sábado?', status: 'received', sentAt: new Date().toISOString() })
    c.unreadCount += 1
    emit('chat:message.created', { conversationId: 'c2', message: clone(msg) })
    updated(c)
  }, 9000)
}
