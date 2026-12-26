// Uma conta com as baixas dela. Trocar de conta antes de a resposta chegar descarta a anterior.
import { onUnmounted, ref, watch } from 'vue'
import { getConta } from '@/api/financeiro'

export function useAccount(id) {
  const account = ref(null)
  const settlements = ref([])
  const state = ref('waiting') // waiting | ready | failed
  let turn = 0
  async function load() {
    const current = ++turn
    if (account.value?._id !== id.value) { account.value = null; settlements.value = []; state.value = 'waiting' }
    if (!id.value) { state.value = 'failed'; return }
    try {
      const { data: { data } } = await getConta(id.value)
      if (current !== turn) return
      account.value = data.conta
      settlements.value = data.baixas || []
      state.value = 'ready'
    } catch { if (current === turn && !account.value) state.value = 'failed' }
  }
  watch(id, load, { immediate: true })
  onUnmounted(() => { turn += 1 })
  return { account, settlements, state, load }
}
