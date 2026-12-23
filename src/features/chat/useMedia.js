// Media query reativa (uma escuta por componente, removida ao desmontar).
import { onBeforeUnmount, ref } from 'vue'

export function useMedia(query) {
  const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null
  const matches = ref(!!mq?.matches)
  const update = e => { matches.value = e.matches }
  mq?.addEventListener?.('change', update)
  onBeforeUnmount(() => mq?.removeEventListener?.('change', update))
  return matches
}
