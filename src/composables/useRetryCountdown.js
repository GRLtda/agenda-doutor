import { onBeforeUnmount, ref } from 'vue'

// Contagem regressiva para "Tentar novamente em Ns" (erros com action: 'wait').
export function useRetryCountdown() {
  const retryAfter = ref(0)
  let timer = 0
  function start(seconds) {
    window.clearInterval(timer)
    retryAfter.value = seconds || 0
    if (!retryAfter.value) return
    timer = window.setInterval(() => {
      retryAfter.value = Math.max(0, retryAfter.value - 1)
      if (!retryAfter.value) window.clearInterval(timer)
    }, 1000)
  }
  onBeforeUnmount(() => window.clearInterval(timer))
  return { retryAfter, start }
}
