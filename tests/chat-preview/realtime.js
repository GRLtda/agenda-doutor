// Tempo real simulado: a API em memória (api.js) emite eventos por aqui.
let handlers = null
export function connectChatRealtime(options) {
  handlers = options
  setTimeout(() => options.onState?.('connected'), 200)
  return Promise.resolve()
}
export function emitChatTyping() {}
export function disconnectChatRealtime() { handlers = null }
export function emit(name, payload) { handlers?.onEvent?.(name, payload) }
