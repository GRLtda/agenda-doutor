// Atualização automática da depuração: roda a tarefa de tempos em tempos, sem se sobrepor,
// pausa com a aba escondida ou fora da tela (KeepAlive) e quando o usuário desliga o "Ao vivo".
import { onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, unref, watch } from 'vue'

export function useDebugPolling(task, { interval = 3000, live = true } = {}) {
  const active = ref(true)
  const failing = ref(false)
  let timer = null
  let running = false

  async function tick(force = false) {
    if (running) return
    if (!force && (!active.value || !unref(live) || document.hidden)) return
    running = true
    try {
      await task()
      failing.value = false
    } catch {
      failing.value = true
    } finally {
      running = false
    }
  }

  const start = () => {
    stop()
    timer = setInterval(() => tick(), interval)
  }
  function stop() {
    if (timer) clearInterval(timer)
    timer = null
  }
  const onVisible = () => { if (!document.hidden) tick() }

  onMounted(() => {
    start()
    document.addEventListener('visibilitychange', onVisible)
  })
  onActivated(() => { active.value = true; tick() })
  onDeactivated(() => { active.value = false })
  onBeforeUnmount(() => {
    stop()
    document.removeEventListener('visibilitychange', onVisible)
  })
  watch(() => unref(live), value => { if (value) tick() })

  return { failing, refresh: () => tick(true) }
}
