// Conexão única de tempo real, uma por aba (docs/tempo-real.md). Chat, Funil e Agenda escutam por aqui.
// O Socket.io só é baixado quando a conexão liga, para não pesar na abertura do sistema.
import { COOKIE_SESSION } from '@/services/sessionMode'

/** Avisos internos, além dos eventos da API. */
export const RECONNECTED = 'realtime:reconnected'
export const STATE = 'realtime:state'

const MAX_WAIT = 60 * 1000
const MAX_REFUSED_WAIT = 5 * 60 * 1000

const listeners = new Map()
let session = null // { socket, stop } da conexão ligada
let state = 'offline'

/** Escuta um evento. Vale antes, durante e depois de a conexão cair. Devolve a função que para de escutar. */
export function onRealtime(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event).add(handler)
  return () => listeners.get(event)?.delete(handler)
}

function dispatch(event, payload) {
  for (const handler of [...(listeners.get(event) ?? [])]) {
    try { handler(payload) } catch (error) { console.error('Falha ao tratar aviso em tempo real:', error) }
  }
}

function setState(value) {
  if (state === value) return
  state = value
  dispatch(STATE, value)
}
export const realtimeState = () => state

function apiOrigin() {
  const base = import.meta.env.VITE_API_BASE_URL || window.location.origin
  try { return new URL(base, window.location.origin).origin } catch { return window.location.origin }
}

/**
 * Liga a conexão. Chamar de novo com ela ligada não faz nada.
 * @param {object} options
 * @param {() => string|null} options.getToken    access token atual
 * @param {() => Promise<boolean>} options.refresh renova o token (true se deu certo)
 */
export async function startRealtime({ getToken, refresh }) {
  if (session || !getToken()) return
  const current = { socket: null, stopped: false, timer: null }
  session = current
  let io
  try {
    ({ io } = await import('socket.io-client'))
  } catch {
    if (session === current) session = null
    return
  }
  if (current.stopped) return

  let connectedOnce = false
  let attempts = 0
  let renewed = false // já renovou o login desde a última conexão boa
  const socket = io(apiOrigin(), {
    path: '/realtime',
    // Sessão em cookie: o navegador manda o cookie e a API confere a origem.
    auth: cb => cb(getToken() === COOKIE_SESSION ? { mode: 'cookie' } : { token: getToken() }),
    withCredentials: getToken() === COOKIE_SESSION,
    transports: ['websocket'],
    // Espera sorteada: se a API reiniciar, os aparelhos não voltam todos no mesmo segundo.
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15000,
    randomizationFactor: 0.7,
  })
  current.socket = socket

  // O Socket.io volta sozinho de queda de internet. Quando é a API que fecha ou recusa, quem tenta é aqui.
  function retry({ renew = false, first = 500, max = MAX_WAIT } = {}) {
    if (current.stopped || current.timer) return
    setState('reconnecting')
    const wait = Math.min(max, first * 2 ** attempts) * (0.6 + Math.random() * 0.8)
    attempts += 1
    current.timer = setTimeout(async () => {
      if (renew) {
        try {
          if (await refresh()) renewed = true
        } catch {
          // Sem internet: tenta de novo. Login encerrado: quem saiu da conta já desligou a conexão.
          current.timer = null
          retry({ renew, first, max })
          return
        }
      }
      current.timer = null
      if (!current.stopped && !socket.connected) socket.connect()
    }, wait)
  }

  let expired = false
  socket.on('connect', () => {
    clearTimeout(current.timer)
    current.timer = null
    attempts = 0
    renewed = false
    expired = false
    setState('connected')
    if (connectedOnce) dispatch(RECONNECTED)
    connectedOnce = true
  })
  socket.on('session:expired', () => { expired = true })
  socket.on('disconnect', reason => {
    if (current.stopped) return
    setState('reconnecting')
    // A API fechou: login venceu, acesso mudou (`access:changed`) ou ela está reiniciando.
    if (reason === 'io server disconnect') retry({ renew: expired })
  })
  socket.on('connect_error', () => {
    if (current.stopped) return
    setState('reconnecting')
    // `active`: falha de rede, o Socket.io já vai tentar. Fora isso, a API recusou o login.
    if (!socket.active) retry(renewed ? { first: 5000, max: MAX_REFUSED_WAIT } : { renew: true })
  })
  socket.onAny(dispatch)
}

export function stopRealtime() {
  if (!session) return
  session.stopped = true
  clearTimeout(session.timer)
  session.socket?.removeAllListeners()
  session.socket?.offAny()
  session.socket?.disconnect()
  session = null
  setState('offline')
}

export function emitRealtime(event, payload) {
  if (session?.socket?.connected) session.socket.emit(event, payload)
}
