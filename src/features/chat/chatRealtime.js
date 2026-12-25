// Eventos do Chat e do Funil na conexão única do sistema (docs/tempo-real.md).
import { emitRealtime, onRealtime, realtimeState, RECONNECTED, startRealtime, STATE } from '@/services/realtime'

const EVENTS = ['chat:message.created', 'chat:message.updated', 'chat:message.removed', 'chat:conversation.updated', 'chat:history.synced', 'chat:typing']
let off = []

// Funil: só avisa que mudou; quem está na tela busca de novo (docs/funil.md).
onRealtime('funil:changed', () => window.dispatchEvent(new Event('funil:changed')))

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
  off = [
    ...EVENTS.map(name => onRealtime(name, payload => onEvent(name, payload))),
    onRealtime(STATE, onState),
    onRealtime(RECONNECTED, onReconnect),
  ]
  // A conexão pode já estar ligada pelo sistema.
  if (realtimeState() !== 'offline') onState(realtimeState())
  await startRealtime({ getToken, refresh })
}

export function emitChatTyping(conversationId) {
  if (conversationId) emitRealtime('chat:typing', { conversationId })
}

/** O Chat para de escutar. A conexão continua para o resto do sistema; quem desliga é o fim da sessão. */
export function disconnectChatRealtime() {
  for (const stop of off) stop()
  off = []
}
