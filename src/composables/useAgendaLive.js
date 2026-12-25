import { onBeforeUnmount, onMounted } from 'vue'
import { onRealtime, RECONNECTED } from '@/services/realtime'

const AWAY = 30 * 1000 // fora da tela mais que isso: avisos podem ter se perdido
const RETRY = 600

/**
 * Mantém uma tela da agenda atualizada quando outra pessoa muda algo (docs/tempo-real.md#agenda).
 * @param {() => Promise<boolean|void>} refresh busca e mostra, sem apagar a tela. `false`: tente de novo em seguida
 * @param {{ busy?: () => boolean }} options `busy`: a pessoa está no meio de uma ação; espera ela terminar
 */
export function useAgendaLive(refresh, { busy = () => false } = {}) {
  let mounted = false
  let timer = null
  let running = false
  let dirty = false
  let hiddenAt = 0

  // Espera sorteada: uma mudança não faz todas as telas da clínica buscarem no mesmo instante.
  function schedule(wait = 100 + Math.random() * 700) {
    dirty = true
    if (mounted && !timer && !running) timer = setTimeout(run, wait)
  }
  async function run() {
    timer = null
    if (!mounted || document.hidden) return // com a tela escondida, busca só ao voltar
    if (busy()) return schedule(RETRY)
    dirty = false
    running = true
    let again = false
    try { again = (await refresh()) === false } catch { /* a tela continua como estava */ }
    running = false
    if (again || dirty) schedule(RETRY)
  }
  function onVisibility() {
    if (document.hidden) { hiddenAt = Date.now(); return }
    if (dirty || (hiddenAt && Date.now() - hiddenAt > AWAY)) schedule(0)
    hiddenAt = 0
  }

  const off = []
  onMounted(() => {
    mounted = true
    off.push(onRealtime('agenda:changed', () => schedule()), onRealtime(RECONNECTED, () => schedule()))
    document.addEventListener('visibilitychange', onVisibility)
  })
  onBeforeUnmount(() => {
    mounted = false
    clearTimeout(timer)
    off.forEach(stop => stop())
    document.removeEventListener('visibilitychange', onVisibility)
  })
}
