// Formatação e regras puras da depuração do chat (sem Vue). Ver docs/chat-whatsapp-debug.md.
// Esta tela é técnica de propósito (dono da clínica / suporte): mostra nomes de eventos e etapas.
import { chatDateParts } from '../chatFormat'

/** Etapas do caminho de uma mensagem. `tone` aponta para o par --ds-tag-<tone>-bg/-text. */
export const STAGES = {
  webhook: { label: 'Webhook', tone: 'gray', hint: 'Evento do Whatszu entrando na fila do chat' },
  ingest: { label: 'Ingestão', tone: 'blue', hint: 'Evento virando contato, conversa e mensagem' },
  job: { label: 'Fila', tone: 'purple', hint: 'Tarefas em segundo plano: mídia, envio, foto do contato' },
  realtime: { label: 'Tempo real', tone: 'green', hint: 'Aviso enviado às telas abertas' },
  connection: { label: 'Conexão', tone: 'orange', hint: 'QR code, conexão e queda do WhatsApp' },
}
export const STAGE_OPTIONS = [{ value: '', label: 'Todas as etapas' }, ...Object.entries(STAGES).map(([value, s]) => ({ value, label: s.label }))]

export const stageInfo = stage => STAGES[stage] || { label: stage || '—', tone: 'gray', hint: '' }

const EVENT_LABELS = {
  'message.received': 'Mensagem recebida',
  'message.queued': 'Mensagem na fila do Whatszu',
  'message.processing': 'Mensagem em processamento',
  'message.sent': 'Mensagem enviada',
  'message.delivered': 'Mensagem entregue',
  'message.read': 'Mensagem lida',
  'message.failed': 'Mensagem não enviada',
  'instance.connected': 'WhatsApp conectado',
  'instance.disconnected': 'WhatsApp desconectado',
  'instance.qrcode': 'QR code gerado',
  'instance.login_error': 'Erro ao entrar no WhatsApp',
  'instance.sending_paused': 'Envio pausado',
  inbound: 'Processar evento recebido',
  outbound: 'Enviar mensagem',
  media: 'Baixar mídia',
  'contact-photo': 'Perfil do contato',
  'chat:message.created': 'Aviso: mensagem nova',
  'chat:message.updated': 'Aviso: mensagem atualizada',
  'chat:conversation.updated': 'Aviso: conversa atualizada',
  'message.history_batch': 'Pacote de mensagens antigas',
}
export const eventLabel = event => EVENT_LABELS[event] || event || '—'

/** Resultado em português, com o tom (ok / aviso / erro) usado na cor do ícone. */
const OUTCOMES = {
  message_created: ['Mensagem gravada', 'ok'],
  duplicate: ['Repetida, nada duplicado', 'neutral'],
  ignored_group: ['Grupo ignorado', 'neutral'],
  ignored_identity: ['Status ou canal ignorado', 'neutral'],
  echo_skipped: ['Eco do CRM ignorado', 'neutral'],
  reaction_applied: ['Reação aplicada', 'ok'],
  reaction_target_missing: ['Reação sem a mensagem alvo', 'warning'],
  reaction_without_target: ['Reação sem a mensagem alvo', 'warning'],
  status_updated: ['Status atualizado', 'ok'],
  status_unchanged: ['Status sem mudança', 'neutral'],
  status_failed: ['Envio falhou', 'error'],
  status_without_id: ['Status sem identificador', 'warning'],
  message_not_found: ['Mensagem não encontrada no chat', 'warning'],
  automation_created: ['Automação registrada', 'ok'],
  ids_linked: ['Identificadores vinculados', 'ok'],
  enqueue_failed: ['Não entrou na fila', 'error'],
  handed_to_provider: ['Entregue ao Whatszu', 'ok'],
  failed: ['Falhou de vez', 'error'],
  retrying: ['Vai tentar de novo', 'warning'],
  stored: ['Mídia guardada', 'ok'],
  skipped: ['Mídia não salva', 'warning'],
  updated: ['Atualizado', 'ok'],
  unchanged: ['Nada mudou', 'neutral'],
  emitted: ['Enviado às telas', 'ok'],
  active: ['Conectado', 'ok'],
  pending: ['Aguardando QR code', 'warning'],
  disconnected: ['Desconectado', 'error'],
}
export function outcomeInfo(outcome, ok = true) {
  const [label, tone] = OUTCOMES[outcome] || [outcome || '—', ok ? 'neutral' : 'error']
  return { label, tone: ok === false && tone !== 'error' && tone !== 'warning' ? 'error' : tone }
}

const pad = (n, size = 2) => String(n).padStart(size, '0')

/** 14:03:22.481: o milésimo ajuda a ver a ordem de eventos quase simultâneos. */
export function clock(iso, withMs = true) {
  const p = chatDateParts(iso)
  if (!p) return ''
  const base = `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`
  return withMs ? `${base}.${pad(new Date(iso).getMilliseconds(), 3)}` : base
}

export function dateTime(iso) {
  const p = chatDateParts(iso)
  if (!p) return '—'
  return `${pad(p.day)}/${pad(p.month + 1)} ${clock(iso, false)}`
}

/** "há 3 min", "há 2 h", "há 5 dias". */
export function ago(iso, now = Date.now()) {
  if (!iso) return 'nunca'
  const diff = Math.max(0, now - new Date(iso).getTime())
  if (Number.isNaN(diff)) return '—'
  const s = Math.round(diff / 1000)
  if (s < 5) return 'agora'
  if (s < 60) return `há ${s} s`
  const m = Math.round(s / 60)
  if (m < 60) return `há ${m} min`
  const h = Math.round(m / 60)
  if (h < 48) return `há ${h} h`
  return `há ${Math.round(h / 24)} dias`
}

export function duration(ms) {
  const value = Number(ms)
  if (!Number.isFinite(value)) return ''
  if (value < 1000) return `${Math.round(value)} ms`
  return `${(value / 1000).toFixed(value < 10000 ? 1 : 0).replace('.', ',').replace(/,0$/, '')} s`
}

const TYPE_LABELS = {
  text: 'texto', image: 'foto', video: 'vídeo', audio: 'áudio', voice: 'voz', sticker: 'figurinha',
  document: 'documento', location: 'localização', contact: 'contato', reaction: 'reação',
  buttons_reply: 'resposta de botão', list_reply: 'resposta de lista', unsupported: 'não suportado',
}
export const typeLabel = type => TYPE_LABELS[type] || type || ''

/** Etiquetas curtas de uma linha da linha do tempo (só o que existe no `meta`). */
export function traceChips(row) {
  const meta = row?.meta || {}
  const chips = []
  if (meta.type) chips.push(typeLabel(meta.type))
  if (meta.fromMe === true) chips.push('do celular da clínica')
  if (meta.source === 'phone') chips.push('celular')
  if (meta.contactCreated) chips.push('contato novo')
  if (meta.hasMedia) chips.push('com mídia')
  if (meta.status) chips.push(`status: ${meta.status}`)
  if (meta.applied) chips.push(`virou: ${meta.applied}`)
  if (meta.seq) chips.push(`nº ${meta.seq}`)
  if (meta.attempt > 1) chips.push(`tentativa ${meta.attempt}`)
  if (meta.sizeBytes) chips.push(`${Math.max(1, Math.round(meta.sizeBytes / 1024))} KB`)
  if (meta.durationMs != null) chips.push(`levou ${duration(meta.durationMs)}`)
  if (meta.lagMs > 2000) chips.push(`chegou ${duration(meta.lagMs)} depois`)
  if (row?.externalTail) chips.push(`id …${row.externalTail}`)
  return chips
}

export const CONNECTION_LABELS = {
  ACTIVE: { label: 'Conectado', tone: 'green' },
  PENDING: { label: 'Aguardando QR code', tone: 'yellow' },
  DISCONNECTED: { label: 'Desconectado', tone: 'red' },
  SUSPENDED: { label: 'Suspenso', tone: 'red' },
  CANCELLED: { label: 'Cancelado', tone: 'gray' },
}

/**
 * Diagnóstico automático da visão geral: transforma números em "o que olhar primeiro".
 * Sempre devolve ao menos um item. Ordem: erros, avisos, informações, tudo certo.
 */
export function diagnose(overview) {
  if (!overview) return []
  const items = []
  const add = (level, title, text) => items.push({ level, title, text })
  const { connection, environment, webhook24h: webhook, queue, totals, traces24h: traces } = overview

  if (!connection) {
    add('error', 'Nenhum WhatsApp conectado', 'Esta clínica não tem conexão ativa. Conecte em Marketing → Conexão para receber e enviar mensagens.')
  } else if (connection.status === 'PENDING') {
    add('warning', 'Aguardando a leitura do QR code', 'O WhatsApp só começa a sincronizar depois que o QR code for lido no celular da clínica.')
  } else if (connection.status !== 'ACTIVE') {
    add('error', 'WhatsApp desconectado', 'Mensagens novas não chegam e as enviadas ficam como não enviadas. Reconecte em Marketing → Conexão.')
  }

  if (environment && !environment.webhookSecretConfigured) {
    add(environment.production ? 'error' : 'info', 'Webhook sem segredo configurado',
      environment.production
        ? 'Em produção o webhook recusa todos os eventos sem WHATSZU_WEBHOOK_SECRET. Nenhuma mensagem chega.'
        : 'WHATSZU_WEBHOOK_SECRET não está definido: em desenvolvimento o webhook aceita eventos sem assinatura.')
  }

  if (webhook) {
    if (webhook.withError > 0) {
      add('error', `${webhook.withError} evento(s) do Whatszu com erro`, 'O servidor recebeu o evento, mas falhou ao processar. Veja a linha do tempo filtrada por falhas.')
    }
    if (webhook.pending > 0) {
      add('warning', `${webhook.pending} evento(s) recebido(s) e ainda sem processar`, 'Pode ser só atraso; se continuar, o processamento está travado.')
    }
    if (connection?.status === 'ACTIVE' && webhook.received === 0) {
      add('warning', 'Nenhum evento do Whatszu nas últimas 24 h',
        'A conexão está ativa, mas nada chegou. Se há conversas acontecendo, o webhook não está alcançando a API (confira a URL pública e o segredo).')
    }
    if (webhook.received > 0 && traces && traces.total === 0) {
      add('warning', 'Eventos chegam, mas o chat não registra nada',
        'Os eventos do Whatszu entram na API, porém nenhum virou rastro do chat. Confira se a instância pertence a esta clínica.')
    }
  }

  if (traces?.errors > 0) {
    add('warning', `${traces.errors} etapa(s) com falha nas últimas 24 h`, 'Abra a linha do tempo e ative "Só falhas" para ver o motivo de cada uma.')
  }
  if (queue?.counts) {
    if (queue.counts.failed > 0) add('warning', `${queue.counts.failed} tarefa(s) falharam na fila`, 'Tarefas de mídia, envio ou foto esgotaram as tentativas.')
    if ((queue.counts.waiting || 0) + (queue.counts.active || 0) > 50) add('warning', 'Fila acumulando', 'Há muitas tarefas esperando: o processamento está mais lento que a chegada.')
  } else if (queue?.mode === 'deferred') {
    add('info', 'Fila local (sem Redis)', 'Em desenvolvimento as tarefas rodam no próprio processo, sem novas tentativas automáticas.')
  }

  if (totals) {
    if (totals.media?.pending > 0) add('info', `${totals.media.pending} mídia(s) ainda sendo baixada(s)`, 'Aparecem como carregando no chat até terminarem.')
    if (totals.media?.failed > 0) add('warning', `${totals.media.failed} mídia(s) não puderam ser baixadas`, 'O WhatsApp não entregou o arquivo (ele pode ter expirado). Veja o motivo na aba Mensagens.')
    if (totals.failedMessages > 0) add('warning', `${totals.failedMessages} mensagem(ns) não enviada(s)`, 'Filtre por "Falhas" na aba Mensagens para ver o motivo.')
    if (totals.contacts > 0 && totals.contactsNoSavedName === totals.contacts) {
      add('info', 'Nenhum contato com nome da agenda do celular', 'A agenda é pedida ao celular 15 s depois de conectar. Se continuar assim, reconecte o WhatsApp.')
    }
  }

  if (!items.length) {
    add('ok', 'Tudo certo por aqui', 'Conexão ativa, eventos sendo processados e nenhuma falha nas últimas 24 horas.')
  }
  const order = { error: 0, warning: 1, info: 2, ok: 3 }
  return items.sort((a, b) => order[a.level] - order[b.level])
}

export const CONTACT_FILTERS = [
  { value: '', label: 'Todos os contatos' },
  { value: 'no-saved-name', label: 'Sem nome da agenda' },
  { value: 'no-photo', label: 'Sem foto' },
  { value: 'unlinked', label: 'Sem paciente vinculado' },
  { value: 'blocked', label: 'Bloqueados' },
]

export const MESSAGE_FILTERS = [
  { value: '', label: 'Todas as mensagens' },
  { value: 'inbound', label: 'Recebidas' },
  { value: 'outbound', label: 'Enviadas' },
  { value: 'phone', label: 'Digitadas no celular' },
  { value: 'automation', label: 'De automações' },
  { value: 'failed', label: 'Com falha' },
  { value: 'media-pending', label: 'Mídia baixando' },
  { value: 'media-failed', label: 'Mídia com problema' },
]

export const SOURCE_LABELS = { crm: 'CRM', phone: 'Celular', automation: 'Automação', contact: 'Contato', system: 'Sistema' }
export const MEDIA_STATUS_LABELS = { pending: 'Baixando', stored: 'Guardada', failed: 'Falhou', skipped: 'Não salva' }
export const MESSAGE_STATUS_LABELS = { queued: 'Na fila', sent: 'Enviada', delivered: 'Entregue', read: 'Lida', failed: 'Falhou', received: 'Recebida' }

/** Junta as linhas novas no topo sem repetir ids e respeitando o limite de memória. */
export function mergeNewest(current, incoming, cap = 500) {
  if (!incoming.length) return current
  const seen = new Set(current.map(row => row.id))
  const fresh = incoming.filter(row => !seen.has(row.id))
  return fresh.length ? [...fresh, ...current].slice(0, cap) : current
}
