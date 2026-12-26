// Quadro do funil: carrega, atualiza sozinho e move com resposta imediata (docs/funil.md).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import * as api from '@/api/funnel'
import type { BoardData, FunnelCard, FunnelStage } from './funnel'
import { funnelErrorMessage } from './funnel'

const POLL_MS = 20_000

export function useFunnel(onError: (message: string) => void) {
  const board = ref<BoardData | null>(null)
  const loading = ref(true)
  const error = ref('')
  const now = ref(Date.now())
  const cards = computed(() => board.value?.columns.flatMap(column => column.cards) ?? [])
  let version = 0
  let moving = 0
  let soon: ReturnType<typeof setTimeout> | undefined
  let poll: ReturnType<typeof setInterval> | undefined

  async function load({ silent = false } = {}) {
    const mine = ++version
    if (!silent) { loading.value = true; error.value = '' }
    try {
      const next = await api.getBoard()
      // Resposta antiga ou no meio de um arraste não desfaz o que está na tela.
      if (mine !== version || moving) return
      board.value = next
      now.value = Date.now()
      error.value = ''
    } catch (err) {
      if (mine === version && !silent) error.value = funnelErrorMessage(err, 'Não conseguimos abrir o funil. Tente de novo.')
    } finally {
      if (mine === version) loading.value = false
    }
  }
  const refresh = () => load({ silent: true })

  /** `fly` anima a troca de coluna (useCardFlight); sem ele, o cartão só muda de lugar. */
  async function move(card: FunnelCard, stage: FunnelStage, fly: (change: () => void) => Promise<void> = async change => change()) {
    if (!board.value || card.stage === stage) return
    const from = board.value.columns.find(column => column.stage === card.stage)
    const to = board.value.columns.find(column => column.stage === stage)
    if (!from || !to) return
    moving++
    version++
    const place = from.cards.findIndex(item => item.id === card.id)
    const flight = fly(() => {
      from.cards = from.cards.filter(item => item.id !== card.id)
      from.total--
      to.cards = [{ ...card, stage, stageChangedAt: new Date().toISOString(), closedAt: stage === 'won' ? new Date().toISOString() : null }, ...to.cards]
      to.total++
    })
    try {
      await api.moveCard(card.id, stage)
      await flight
    } catch (err) {
      await flight
      // Volta na hora, sem depender de a recarga abaixo funcionar.
      void fly(() => {
        to.cards = to.cards.filter(item => item.id !== card.id)
        to.total--
        from.cards = [...from.cards.slice(0, Math.max(0, place)), card, ...from.cards.slice(Math.max(0, place))]
        from.total++
      })
      onError(funnelErrorMessage(err, 'Não conseguimos mover o cartão. Tente de novo.'))
    } finally {
      moving--
    }
    if (!moving) await refresh()
  }

  async function setEnabled(enabled: boolean) {
    await api.setFunnelEnabled(enabled)
    await refresh()
  }

  const onChanged = () => { clearTimeout(soon); soon = setTimeout(refresh, 500) }
  const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
  onMounted(() => {
    void load()
    window.addEventListener('funil:changed', onChanged)
    document.addEventListener('visibilitychange', onVisible)
    poll = setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, POLL_MS)
  })
  onBeforeUnmount(() => {
    version++
    clearTimeout(soon)
    clearInterval(poll)
    window.removeEventListener('funil:changed', onChanged)
    document.removeEventListener('visibilitychange', onVisible)
  })
  return { board, cards, loading, error, now, load, refresh, move, setEnabled }
}
