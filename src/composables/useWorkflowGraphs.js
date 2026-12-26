// A lista da API vem sem os passos. Aqui eles chegam aos poucos, quatro por vez, na ordem pedida: primeiro o que está à vista.
import { onUnmounted, reactive, watch } from 'vue'
import api from '@/api/workflows'

const AT_ONCE = 4
const kept = new Map() // id: { stamp, graph }; vale entre uma visita e outra à tela, até a automação mudar
export function useWorkflowGraphs(workflows) {
  const found = reactive({}) // id: { stamp, graph, failed }; sem graph e sem failed, ainda está chegando
  let running = 0
  let isOff = false
  // Mudou no editor ou na lista: a data de alteração muda e os passos são lidos de novo.
  const stampOf = ({ updatedAt }) => updatedAt || ''
  function next() {
    while (!isOff && running < AT_ONCE) {
      const item = workflows.value.find(workflow => found[workflow._id]?.stamp !== stampOf(workflow))
      if (!item) return
      read(item._id, stampOf(item))
    }
  }
  async function read(id, stamp) {
    const known = kept.get(id)
    if (stamp && known?.stamp === stamp) { found[id] = { ...known, failed: false }; return }
    running += 1
    found[id] = { ...found[id], stamp, failed: false }
    const mine = found[id]
    try {
      const { data } = await api.getWorkflowById(id)
      if (found[id] === mine) { mine.graph = data.data.definition.draftGraph || { nodes: [], edges: [] }; kept.set(id, { stamp, graph: mine.graph }) }
    } catch { if (found[id] === mine) mine.failed = true }
    running -= 1
    next()
  }
  function retry(id) { delete found[id]; next() }
  watch(workflows, next, { immediate: true })
  onUnmounted(() => { isOff = true })
  return { found, retry }
}
