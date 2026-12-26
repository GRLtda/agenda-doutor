// Desenhos do chat na família do sistema (AnimatedIcon), por nome: chatFormat devolve só nomes, para ser testável sem Vue.
export const CHAT_ICONS = {
  image: 'photo', video: 'video', mic: 'mic', sticker: 'smile', file: 'file', 'map-pin': 'place', user: 'user',
  clock: 'clock', check: 'tick', 'check-check': 'tickDouble', alert: 'alert',
}
export const chatIcon = name => CHAT_ICONS[name] || ''
