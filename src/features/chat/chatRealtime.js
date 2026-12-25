// Conexão Socket.io do chat (api-clinic/docs/REALTIME.md). Uma por aba; carregada sob demanda
// para não pesar no bundle inicial de quem não usa o chat.
import { COOKIE_SESSION } from '@/services/sessionMode'

let socket = null
let stopped = true

const EVENTS = ['chat:message.created', 'chat:message.updated', 'chat:message.removed', 'chat:conversation.updated', 'chat:history.synced', 'chat:typing']

function apiOrigin() {
  const base = import.meta.env.VITE_API_BASE_URL || window.location.origin
  try { return new URL(base, window.location.origin).origin } catch { return window.location.origin }
}

/**
 * @param {object} options
 * @param {() => string|null} options.getToken   access token atual
 * @param {() => Promise<boolean>} options.refresh renova o token (true se deu certo)
 * @param {(event: string, payload: any) => void} options.onEvent
 * @param {(state: 'connected'|'reconnecting'|'offline') => void} options.onState
 * @param {() => void} options.onReconnect      recarregar dados perdidos
 */
export async function connectChatRealtime({ getToken, refresh, onEvent, onState, onReconnect }) {
  disconnectChatRealtime()
  const token = getToken()
  if (!token) return null
  stopped = false
  const { io } = await import('socket.io-client')
  if (stopped) return null

  let connectedOnce = false
  let renewing = false
  const s = io(apiOrigin(), {
    path: '/realtime',
    // Sessão em cookie: o navegador manda o cookie e a API confere a origem.
    auth: cb => cb(getToken() === COOKIE_SESSION ? { mode: 'cookie' } : { token: getToken() }),
    withCredentials: token === COOKIE_SESSION,
    transports: ['websocket'],
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15000,
  })
  socket = s

  const renewAndReconnect = async () => {
    if (renewing || stopped) return
    renewing = true
    onState('reconnecting')
    try {
      const ok = await refresh()
      if (ok && !stopped) s.connect()
      else if (!stopped) onState('offline')
    } catch {
      if (!stopped) onState('offline')
    } finally {
      renewing = false
    }
  }

  s.on('connect', () => {
    onState('connected')
    if (connectedOnce) onReconnect()
    connectedOnce = true
  })
  s.on('disconnect', reason => {
    if (stopped) return
    // Desconexão pelo servidor (token expirado ou revogado) não volta sozinha.
    if (reason === 'io server disconnect') renewAndReconnect()
    else onState('reconnecting')
  })
  s.on('connect_error', () => { if (!stopped) onState('reconnecting') })
  s.on('session:expired', () => renewAndReconnect())
  // Funil: só avisa que mudou; quem está na tela busca de novo (docs/funil.md).
  s.on('funil:changed', () => window.dispatchEvent(new Event('funil:changed')))
  for (const name of EVENTS) s.on(name, payload => onEvent(name, payload))
  return s
}

export function emitChatTyping(conversationId) {
  if (socket?.connected && conversationId) socket.emit('chat:typing', { conversationId })
}

export function disconnectChatRealtime() {
  stopped = true
  if (socket) {
    socket.removeAllListeners()
    socket.disconnect()
    socket = null
  }
}
