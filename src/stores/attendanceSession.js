// Sessão do atendimento em andamento. Mantém o atendimento vivo enquanto o
// médico navega pela plataforma com ele minimizado (widget flutuante).
// Documentação: docs/atendimento.md#minimizar-o-atendimento
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

const CORNER_KEY = 'attendance-widget-corner'
export const CORNERS = ['bottom-right', 'bottom-left', 'top-right', 'top-left']

function readCorner() {
  try {
    const value = localStorage.getItem(CORNER_KEY)
    return CORNERS.includes(value) ? value : 'bottom-right'
  } catch {
    return 'bottom-right'
  }
}

export const useAttendanceSessionStore = defineStore('attendanceSession', () => {
  const appointmentId = ref(null)
  const patientId = ref(null)
  const isMinimized = ref(false)
  const returnRoute = ref('/atendimentos')
  const corner = ref(readCorner())
  const requestedTab = ref(null)

  // Resumo exibido no widget (preenchido pela tela quando os dados chegam).
  const summary = ref({ patientName: '', subtitle: '', scheduledMinutes: 0 })
  // 'idle' | 'saving' | 'saved' | 'error' | 'offline'
  const saveState = ref('idle')
  const startedAtMs = ref(0)
  const nowMs = ref(Date.now())
  let ticker = null

  const isOpen = computed(() => Boolean(appointmentId.value))
  const elapsedSeconds = computed(() => (startedAtMs.value ? Math.max(0, Math.floor((nowMs.value - startedAtMs.value) / 1000)) : 0))

  function startTicker() {
    if (ticker) return
    nowMs.value = Date.now()
    ticker = setInterval(() => { nowMs.value = Date.now() }, 1000)
  }
  function stopTicker() {
    if (ticker) clearInterval(ticker)
    ticker = null
  }

  function open({ appointmentId: nextAppointment, patientId: nextPatient }, from = null) {
    // Só guarda a origem quando veio de outra tela real (entrar pela URL volta para a lista).
    if (from?.matched?.length && from.name !== 'atendimento-em-andamento') returnRoute.value = from.fullPath
    if (appointmentId.value !== String(nextAppointment)) {
      appointmentId.value = String(nextAppointment)
      patientId.value = String(nextPatient)
      summary.value = { patientName: '', subtitle: '', scheduledMinutes: 0 }
      saveState.value = 'idle'
      startedAtMs.value = 0
      requestedTab.value = null
    }
    isMinimized.value = false
  }

  function setTiming(startedAt) {
    const value = startedAt ? new Date(startedAt).getTime() : Date.now()
    startedAtMs.value = Number.isFinite(value) ? value : Date.now()
    startTicker()
  }

  function minimize() {
    if (isOpen.value) isMinimized.value = true
  }

  function restore(tab = null) {
    requestedTab.value = tab
    isMinimized.value = false
  }

  function close() {
    stopTicker()
    appointmentId.value = null
    patientId.value = null
    isMinimized.value = false
    saveState.value = 'idle'
    startedAtMs.value = 0
    requestedTab.value = null
  }

  function setCorner(value) {
    if (!CORNERS.includes(value)) return
    corner.value = value
    try { localStorage.setItem(CORNER_KEY, value) } catch { /* modo privado */ }
  }

  return {
    appointmentId, patientId, isMinimized, returnRoute, corner, requestedTab,
    summary, saveState, startedAtMs, nowMs, isOpen, elapsedSeconds,
    open, setTiming, minimize, restore, close, setCorner, stopTicker,
  }
})

export function formatElapsed(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0))
  const hours = Math.floor(s / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  const seconds = s % 60
  const pad = (n) => String(n).padStart(2, '0')
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}
