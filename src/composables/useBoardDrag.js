import { onMounted, onUnmounted, ref } from 'vue'

/**
 * Arrastar cartão entre colunas, só com mouse. A coluna de destino é a que tem `data-kanban-status` embaixo do ponteiro.
 * @param {{ allowed: (item: any) => boolean, columnOf: (item: any) => string, drop: (item: any, column: any, from: { x: number, y: number }) => void }} options
 * `from`: canto da cópia quando a pessoa soltou, de onde o voo do cartão (useCardFlight) sai.
 */
export function useBoardDrag({ allowed, columnOf, drop }) {
  const hasMouse = ref(false)
  /** @type {import('vue').Ref<any>} */
  const dragged = ref(null)
  const isDragging = ref(false)
  const over = ref(null)
  const position = ref({ x: 0, y: 0 })
  let origin = { x: 0, y: 0 }
  let pointerId = null
  let justDropped = false
  let media = null

  const columnAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('[data-kanban-status]')?.dataset?.kanbanStatus || null

  function start(item, event) {
    if (!hasMouse.value || event.pointerType === 'touch' || event.button !== 0 || !allowed(item)) return
    dragged.value = item
    pointerId = event.pointerId
    origin = position.value = { x: event.clientX, y: event.clientY }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancel)
  }
  function move(event) {
    if (!dragged.value || event.pointerId !== pointerId) return
    if (!isDragging.value && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) < 6) return
    event.preventDefault()
    isDragging.value = true
    document.body.classList.add('is-kanban-card-dragging')
    position.value = { x: event.clientX, y: event.clientY }
    over.value = columnAt(event.clientX, event.clientY)
  }
  function cancel() {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', finish)
    window.removeEventListener('pointercancel', cancel)
    document.body.classList.remove('is-kanban-card-dragging')
    pointerId = null
    dragged.value = null
    over.value = null
    isDragging.value = false
  }
  function finish(event) {
    if (!dragged.value || event.pointerId !== pointerId) return
    const item = dragged.value
    const target = isDragging.value ? columnAt(event.clientX, event.clientY) : null
    justDropped = isDragging.value
    cancel()
    window.setTimeout(() => { justDropped = false }, 80)
    if (target && target !== columnOf(item)) drop(item, target, { x: event.clientX + 14, y: event.clientY + 14 })
  }

  const sync = () => { hasMouse.value = Boolean(media?.matches) }
  onMounted(() => {
    media = window.matchMedia('(hover: hover) and (pointer: fine)')
    sync()
    media.addEventListener('change', sync)
  })
  onUnmounted(() => {
    media?.removeEventListener('change', sync)
    cancel()
  })

  /** Soltar o cartão também dispara um clique: quem abre no clique pergunta aqui antes. */
  const wasDragging = () => isDragging.value || justDropped
  return { hasMouse, dragged, isDragging, over, position, start, wasDragging }
}
