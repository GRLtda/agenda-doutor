<script setup>
// Camada que mantém o atendimento vivo fora da rota. Aberto, cobre a tela;
// minimizado, encolhe até o canto do widget (só transform/opacity) e fica
// inerte, mas continua montado: editor, salvamento automático e cronômetro
// seguem funcionando. Documentação: docs/atendimento.md#minimizar-o-atendimento
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAttendanceSessionStore } from '@/stores/attendanceSession'
import AttendanceMiniWidget from './AttendanceMiniWidget.vue'

const InProgressAppointmentView = defineAsyncComponent(() => import('@/views/pages/atendimentos/InProgressAppointmentView.vue'))

const session = useAttendanceSessionStore()
const router = useRouter()

// will-change só durante a animação, para não manter camadas na GPU à toa.
const isAnimating = ref(false)
let animationTimer = null
watch(() => session.isMinimized, () => {
  isAnimating.value = true
  clearTimeout(animationTimer)
  animationTimer = setTimeout(() => { isAnimating.value = false }, 480)
})
onBeforeUnmount(() => clearTimeout(animationTimer))

const ORIGINS = {
  'bottom-right': '100% 100%',
  'bottom-left': '0% 100%',
  'top-right': '100% 0%',
  'top-left': '0% 0%',
}
const layerStyle = computed(() => ({ transformOrigin: ORIGINS[session.corner] || ORIGINS['bottom-right'] }))

function restore(tab = null) {
  session.restore(tab)
  router.push({ name: 'atendimento-em-andamento', params: { appointmentId: session.appointmentId, patientId: session.patientId } })
}
</script>

<template>
  <div
    v-if="session.isOpen"
    class="attendance-layer"
    :class="{ 'is-minimized': session.isMinimized, 'is-animating': isAnimating }"
    :style="layerStyle"
    :inert="session.isMinimized"
    :aria-hidden="session.isMinimized ? 'true' : undefined"
  >
    <InProgressAppointmentView
      :key="session.appointmentId"
      :appointment-id="session.appointmentId"
      :patient-id="session.patientId"
    />
  </div>

  <Transition name="attendance-widget">
    <AttendanceMiniWidget v-if="session.isOpen && session.isMinimized" @restore="restore" />
  </Transition>
</template>

<style scoped>
.attendance-layer {
  position: fixed;
  inset: 0;
  z-index: 2500;
  background: #fff;
  transform: none;
  opacity: 1;
  visibility: visible;
  transition:
    transform 420ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 260ms cubic-bezier(0.4, 0, 0.2, 1),
    visibility 0s linear 0s;
}

.attendance-layer.is-minimized {
  transform: scale(0.18);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  /* Esconde de vez só depois que a animação termina. */
  transition:
    transform 420ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 260ms cubic-bezier(0.4, 0, 0.2, 1) 120ms,
    visibility 0s linear 420ms;
}

.attendance-layer.is-animating {
  will-change: transform, opacity;
}

.attendance-widget-enter-active {
  transition: transform 360ms cubic-bezier(0.16, 1, 0.3, 1) 160ms, opacity 220ms cubic-bezier(0.4, 0, 0.2, 1) 160ms;
}
.attendance-widget-leave-active {
  transition: transform 200ms cubic-bezier(0.4, 0, 1, 1), opacity 160ms linear;
}
.attendance-widget-enter-from,
.attendance-widget-leave-to {
  opacity: 0;
  transform: translate3d(0, 12px, 0) scale(0.96);
}

@media (prefers-reduced-motion: reduce) {
  .attendance-layer,
  .attendance-layer.is-minimized {
    transform: none;
    transition: opacity 150ms linear, visibility 0s linear 150ms;
  }
  .attendance-layer:not(.is-minimized) {
    transition: opacity 150ms linear, visibility 0s linear 0s;
  }
  .attendance-widget-enter-active,
  .attendance-widget-leave-active {
    transition: opacity 150ms linear;
  }
  .attendance-widget-enter-from,
  .attendance-widget-leave-to {
    transform: none;
  }
}
</style>
