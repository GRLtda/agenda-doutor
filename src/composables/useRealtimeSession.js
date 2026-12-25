import { onBeforeUnmount, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { startRealtime, stopRealtime } from '@/services/realtime'

/** Liga o tempo real para quem está logado e desliga ao sair ou trocar de conta. Ver docs/tempo-real.md. */
export function useRealtimeSession() {
  const auth = useAuthStore()
  let idle = null
  const cancel = () => {
    if (idle?.callback) window.cancelIdleCallback?.(idle.callback)
    clearTimeout(idle?.timer)
    idle = null
  }
  function start() {
    idle = null
    void startRealtime({ getToken: () => auth.accessToken, refresh: () => auth.refreshTokens() })
  }
  watch(() => auth.isAuthenticated && (auth.user?._id || auth.user?.id), user => {
    cancel()
    stopRealtime()
    if (!user) return
    // Nunca disputa a primeira pintura da tela.
    idle = typeof window.requestIdleCallback === 'function'
      ? { callback: window.requestIdleCallback(start, { timeout: 4000 }) }
      : { timer: setTimeout(start, 1500) }
  }, { immediate: true })
  onBeforeUnmount(() => { cancel(); stopRealtime() })
}
