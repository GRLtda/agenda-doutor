// Formatação e regras puras do chat do WhatsApp (sem Vue). Ver docs/chat-whatsapp.md.
import { isCanceledApiError } from '@/utils/apiErrors'

export const TAG_COLORS = ['blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink', 'gray']
export const TAG_COLOR_NAMES = {
  blue: 'Azul', green: 'Verde', yellow: 'Amarelo', orange: 'Laranja',
  red: 'Vermelho', purple: 'Roxo', pink: 'Rosa', gray: 'Cinza',
}

/** Estilo do chip de tag: só tokens do Design System (--ds-tag-<cor>-bg/-text). */
export function tagStyle(colorKey) {
  const key = TAG_COLORS.includes(colorKey) ? colorKey : 'gray'
  return { background: `var(--ds-tag-${key}-bg)`, color: `var(--ds-tag-${key}-text)` }
}

const NETWORK_MESSAGE = 'Não conseguimos falar com o servidor. Confira a internet e tente de novo.'

/** Mensagem pronta para o usuário: a da API quando existe, senão o fallback (nunca termos técnicos). */
export function chatErrorMessage(error, fallback) {
  if (isCanceledApiError(error)) return ''
  const data = error?.response?.data
  if (data?.message && typeof data.message === 'string') return data.message
  if (!error?.response) return NETWORK_MESSAGE
  if (error.response.status === 429) return 'Muitas ações em pouco tempo. Espere alguns segundos e tente de novo.'
  return fallback
}

export function chatErrorCode(error) {
  return error?.response?.data?.code || ''
}

/** Erros por campo (`fields`) da API: { campo: mensagem }. */
export function chatFieldErrors(error) {
  const fields = error?.response?.data?.fields
  return fields && typeof fields === 'object' ? fields : {}
}

export function newClientMessageId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

const pad = n => String(n).padStart(2, '0')
const DAY = 86400000
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** O chat mostra sempre o horário de Brasília, mesmo com o aparelho em outro fuso. */
export const CHAT_TIME_ZONE = 'America/Sao_Paulo'
const zoned = new Intl.DateTimeFormat('en-US', {
  timeZone: CHAT_TIME_ZONE, hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
})

/** Partes da data em Brasília (`month` de 0 a 11; `days` conta dias corridos). Nulo se a data não vale. */
export function chatDateParts(value) {
  const d = new Date(value)
  if (value === null || value === undefined || value === '' || Number.isNaN(d.getTime())) return null
  const p = {}
  for (const { type, value: text } of zoned.formatToParts(d)) if (type !== 'literal') p[type] = Number(text)
  const month = p.month - 1
  const midnight = Date.UTC(p.year, month, p.day)
  return { year: p.year, month, day: p.day, hour: p.hour % 24, minute: p.minute, second: p.second, weekday: new Date(midnight).getUTCDay(), days: midnight / DAY }
}

export function timeHM(iso) {
  const p = chatDateParts(iso)
  return p ? `${pad(p.hour)}:${pad(p.minute)}` : ''
}

/** Hora relativa da lista: 10:42 · Ontem · Seg · 12/11 · 12/11/25. */
export function relativeTime(iso, now = new Date()) {
  const p = chatDateParts(iso)
  if (!p) return ''
  const today = chatDateParts(now)
  const diff = today.days - p.days
  if (diff <= 0) return timeHM(iso)
  if (diff === 1) return 'Ontem'
  if (diff < 7) return WEEKDAYS[p.weekday]
  const short = `${pad(p.day)}/${pad(p.month + 1)}`
  return p.year === today.year ? short : `${short}/${String(p.year).slice(2)}`
}

/** Separador de dia das mensagens: Hoje · Ontem · 12 de dezembro (· de 2025). */
export function dayLabel(iso, now = new Date()) {
  const p = chatDateParts(iso)
  if (!p) return ''
  const today = chatDateParts(now)
  const diff = today.days - p.days
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Ontem'
  const label = `${p.day} de ${MONTHS[p.month]}`
  return p.year === today.year ? label : `${label} de ${p.year}`
}

export const dayKey = iso => {
  const p = chatDateParts(iso)
  return p ? `${p.year}-${p.month}-${p.day}` : ''
}

/** 24 de dez às 09:30 */
export function shortDateTime(iso) {
  const p = chatDateParts(iso)
  return p ? `${pad(p.day)} de ${MONTHS[p.month].slice(0, 3)} às ${timeHM(iso)}` : ''
}

/** 24 de dez de 2026 */
export function shortDate(iso) {
  const p = chatDateParts(iso)
  return p ? `${pad(p.day)} de ${MONTHS[p.month].slice(0, 3)} de ${p.year}` : ''
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0))
  return `${Math.floor(s / 60)}:${pad(s % 60)}`
}

export function fileSize(bytes) {
  const b = Number(bytes) || 0
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`
  return `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

export function initials(name) {
  const parts = String(name || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (/^\d/.test(parts[0])) return '#'
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function contactName(contact) {
  if (!contact) return 'Contato do WhatsApp'
  return contact.name || contact.pushName || contact.phoneFormatted || 'Contato do WhatsApp'
}

/** Situação do contato, com a cor das iniciais (mesma ideia da lista de Pacientes). */
export function contactSituation(contact) {
  if (contact?.blocked) return { label: 'Bloqueado', color: 'var(--ds-red-500)' }
  return contact?.patient ? { label: 'Paciente', color: 'var(--ds-emerald-500)' } : { label: 'Não é paciente', color: 'var(--ds-violet-500)' }
}

/** Ícone (nome) e texto da prévia da última mensagem. */
const PREVIEW = {
  image: ['image', 'Foto'],
  video: ['video', 'Vídeo'],
  audio: ['mic', 'Áudio'],
  voice: ['mic', 'Áudio'],
  sticker: ['sticker', 'Figurinha'],
  document: ['file', 'Documento'],
  location: ['map-pin', 'Localização'],
  contact: ['user', 'Contato'],
  unsupported: ['', 'Mensagem para ver no celular'],
}
export function previewInfo(lastMessage) {
  if (!lastMessage) return { icon: '', text: 'Sem mensagens ainda' }
  const [icon, label] = PREVIEW[lastMessage.type] || ['', '']
  const text = plainText((lastMessage.preview || '').trim())
  return { icon, text: text || label || 'Mensagem' }
}

/** Status de envio: ícone + texto para leitor de tela (nunca só cor). */
const STATUS = {
  queued: { icon: 'clock', label: 'Na fila' },
  sent: { icon: 'check', label: 'Enviada' },
  delivered: { icon: 'check-check', label: 'Entregue' },
  read: { icon: 'check-check', label: 'Lida' },
  failed: { icon: 'alert', label: 'Não enviada' },
}
export const statusInfo = status => STATUS[status] || null

/** Rótulo de origem de mensagens enviadas: nome da equipe, "Pelo celular" ou "Automática". */
export function sourceLabel(message) {
  if (!message || message.direction !== 'outbound') return ''
  if (message.source === 'phone') return 'Pelo celular'
  if (message.source === 'automation') return 'Automática'
  if (message.source === 'system') return 'Sistema'
  return message.sentBy?.name?.split(' ')[0] || ''
}

/** Divide o texto em trechos e links clicáveis, sem HTML (seguro para renderizar). */
const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)\]'"])/gi
export function linkify(text) {
  const value = String(text || '')
  const out = []
  let last = 0
  for (const match of value.matchAll(URL_RE)) {
    if (match.index > last) out.push({ type: 'text', value: value.slice(last, match.index) })
    const raw = match[0]
    out.push({ type: 'link', value: raw, href: raw.startsWith('http') ? raw : `https://${raw}` })
    last = match.index + raw.length
  }
  if (last < value.length) out.push({ type: 'text', value: value.slice(last) })
  return out
}

// Marcas do WhatsApp: *negrito* _itálico_ ~riscado~ `código` e ```bloco```. Só valem coladas no texto e
// soltas de letras do lado de fora: 2*3*4 e nome_do_arquivo ficam como estão.
// Sem lookbehind na expressão: iPhone com iOS anterior ao 16.4 não abre o arquivo se tiver.
const MARKS = { '*': 'bold', _: 'italic', '~': 'strike' }
const MARK_RE = /```([\s\S]+?)```|`([^`\n]+)`|(^|[^\p{L}\p{N}/=&])([*_~])(?=\S)([^\n]*?\S)\4(?![\p{L}\p{N}])/u

/** Texto do WhatsApp em trechos: { type, value, href?, bold?, italic?, strike?, code? }. Sem HTML. */
export function formatText(text, marks = {}) {
  const value = String(text || '')
  const match = MARK_RE.exec(value)
  if (!match) return linkify(value).map(part => ({ ...part, ...marks }))
  const code = match[1] ?? match[2]
  return [
    ...formatText(value.slice(0, match.index) + (match[3] || ''), marks),
    ...(code !== undefined ? [{ type: 'text', value: code, ...marks, code: true }] : formatText(match[5], { ...marks, [MARKS[match[4]]]: true })),
    ...formatText(value.slice(match.index + match[0].length), marks),
  ]
}

/** O mesmo texto sem as marcas, para prévias e avisos. */
export const plainText = text => formatText(text).map(part => part.value).join('')

/** Tipo da mensagem a partir do arquivo escolhido. */
export function kindFromFile(file) {
  const mime = file?.type || ''
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  return 'document'
}

export const MEDIA_LIMITS = { any: 16 * 1024 * 1024, image: 10 * 1024 * 1024, sticker: 500 * 1024 }
const BLOCKED_EXT = /\.(exe|bat|cmd|com|msi|scr|js|vbs|ps1|sh|jar|apk|dll)$/i

/** Validação local do anexo, antes de enviar. Devolve a mensagem de erro do próprio anexo ou ''. */
export function validateAttachment(file) {
  if (!file) return 'Escolha um arquivo.'
  if (!file.size) return 'O arquivo está vazio.'
  if (BLOCKED_EXT.test(file.name || '')) return 'Esse tipo de arquivo não pode ser enviado pelo WhatsApp.'
  const kind = kindFromFile(file)
  if (kind === 'image' && file.size > MEDIA_LIMITS.image) return `Imagem de ${fileSize(file.size)}. O limite é 10 MB.`
  if (file.size > MEDIA_LIMITS.any) return `Arquivo de ${fileSize(file.size)}. O limite é 16 MB.`
  return ''
}

/** Ordem da lista: fixadas primeiro, depois a mais recente. */
export function compareConversations(a, b) {
  if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1
  const ta = new Date(a.lastMessageAt || a.updatedAt || 0).getTime()
  const tb = new Date(b.lastMessageAt || b.updatedAt || 0).getTime()
  if (tb !== ta) return tb - ta
  return String(b.id).localeCompare(String(a.id))
}

/** A conversa entra na lista atual? (usado nos eventos em tempo real). */
export function matchesFilters(conversation, filters, meId, { teamMode = true } = {}) {
  if (!conversation) return false
  const status = filters.status || 'active'
  // Sem o modo equipe ninguém finaliza: só as arquivadas saem da lista principal (igual à API).
  const active = teamMode ? ['open', 'pending'] : ['open', 'pending', 'resolved']
  if (status === 'active' && !active.includes(conversation.status)) return false
  if (filters.unread && !conversation.unreadCount) return false
  if (!['active', 'all'].includes(status) && conversation.status !== status) return false
  const assignee = conversation.assignedTo?.id || null
  if (filters.assigned === 'me' && assignee !== meId) return false
  if (filters.assigned === 'unassigned' && assignee) return false
  if (filters.tagId && !(conversation.contact?.tags || []).some(t => t.id === filters.tagId)) return false
  return true
}

/** Duração de um arquivo de áudio/vídeo local (segundos), para prévia. */
export function readMediaDuration(url, kind = 'audio') {
  return new Promise(resolve => {
    const el = document.createElement(kind === 'video' ? 'video' : 'audio')
    el.preload = 'metadata'
    el.onloadedmetadata = () => resolve(Number.isFinite(el.duration) ? el.duration : 0)
    el.onerror = () => resolve(0)
    el.src = url
  })
}

/** Maiúscula na primeira letra e depois de . ! ? ou quebra de linha (como o teclado do celular). */
export function capitalizeSentences(value) {
  return String(value ?? '').replace(/(^\s*|[.!?…]\s+|\n\s*)(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase())
}
