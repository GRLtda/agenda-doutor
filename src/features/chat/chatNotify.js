// Som de notificação do chat, gerado na hora com Web Audio (nenhum arquivo para baixar).
// Navegadores só liberam áudio depois de um clique ou tecla na página: o primeiro gesto destrava.

let ctx = null
let unlocked = false
let lastPlay = 0
const MIN_GAP_MS = 1200

function context() {
  if (ctx) return ctx
  const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!Ctor) return null
  ctx = new Ctor()
  return ctx
}

function unlock() {
  if (unlocked) return
  const c = context()
  if (!c) return
  c.resume?.().then(() => { unlocked = c.state === 'running' }).catch(() => {})
  if (c.state === 'running') unlocked = true
  if (unlocked) ['pointerdown', 'keydown', 'touchstart'].forEach(e => window.removeEventListener(e, unlock, true))
}

/** Chame uma vez ao iniciar o chat: prepara o desbloqueio do áudio no primeiro gesto da pessoa. */
export function armChatSound() {
  if (typeof window === 'undefined' || unlocked) return
  ;['pointerdown', 'keydown', 'touchstart'].forEach(e => window.addEventListener(e, unlock, { capture: true, passive: true }))
}

/** Dois toques curtos e suaves (parecido com o "plim" de mensagem). Não toca duas vezes em 1,2 s. */
export function playChatSound() {
  const now = Date.now()
  if (now - lastPlay < MIN_GAP_MS) return false
  const c = context()
  if (!c || c.state !== 'running') return false
  lastPlay = now
  const t0 = c.currentTime
  const master = c.createGain()
  master.gain.value = 0.18
  master.connect(c.destination)
  ;[[880, 0], [1318.5, 0.11]].forEach(([freq, delay]) => {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t0 + delay)
    gain.gain.exponentialRampToValueAtTime(1, t0 + delay + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + 0.32)
    osc.connect(gain).connect(master)
    osc.start(t0 + delay)
    osc.stop(t0 + delay + 0.34)
  })
  return true
}
