import { ref } from 'vue'

/** O atendimento está marcado para outro dia, no futuro? (compara por dia, no horário do navegador) */
export function isFutureDay(startTime, now = new Date()) {
  const start = new Date(startTime)
  if (!startTime || Number.isNaN(start.getTime())) return false
  const endOfToday = new Date(now)
  endOfToday.setHours(23, 59, 59, 999)
  return start > endOfToday
}

/**
 * Pede confirmação antes de iniciar ou finalizar um atendimento marcado para outro dia.
 * `confirmEarly(appointment)` resolve true quando pode seguir. Use com <EarlyStartDialog :early="early" />.
 */
export function useEarlyStart() {
  const appointment = ref(null)
  let resolve = null

  function answer(accepted) {
    const done = resolve
    resolve = null
    appointment.value = null
    done?.(accepted)
  }

  function confirmEarly(target) {
    if (!isFutureDay(target?.startTime)) return Promise.resolve(true)
    answer(false) // um pedido anterior sem resposta conta como desistência
    appointment.value = target
    return new Promise((done) => { resolve = done })
  }

  return { appointment, answer, confirmEarly }
}
