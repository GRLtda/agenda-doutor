<script setup>
// Camada que mantém o atendimento vivo fora da rota. Aberto, cobre a tela;
// minimizado, encolhe até o retângulo do widget (só transform/opacity) e fica
// inerte, mas continua montado: editor, salvamento automático e cronômetro
// seguem funcionando. Documentação: docs/atendimento.md#minimizar-o-atendimento
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
  animationTimer = setTimeout(() => { isAnimating.value = false }, 520)
})
onBeforeUnmount(() => clearTimeout(animationTimer))

// Minimizado, a camada vai exatamente para onde o widget aparece: translada até o
// canto superior esquerdo dele e escala até a largura e a altura dele. Ao voltar,
// o transform sai e a tela cresce a partir do widget.
const widgetRef = ref(null)
const target = ref(null)
const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function measureTarget() {
  const rect = widgetRef.value?.getRect?.()
  if (!rect || !rect.width || !rect.height) return null
  const sx = rect.width / window.innerWidth
  const sy = rect.height / window.innerHeight
  return `translate3d(${rect.left}px, ${rect.top}px, 0) scale(${sx}, ${sy})`
}

async function updateTarget() {
  if (!session.isMinimized || reducedMotion) { target.value = null; return }
  await nextTick()
  target.value = measureTarget()
}

watch(() => [session.isMinimized, session.corner], updateTarget, { flush: 'post' })
function onResize() { if (session.isMinimized) updateTarget() }
onMounted(() => {
  window.addEventListener('resize', onResize)
  if (session.isMinimized) updateTarget()
})
onBeforeUnmount(() => window.removeEventListener('resize', onResize))

const layerStyle = computed(() => (target.value ? { transform: target.value } : {}))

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
    <AttendanceMiniWidget v-if="session.isOpen && session.isMinimized" ref="widgetRef" @restore="restore" @layout="updateTarget" />
  </Transition>
</template>

<style scoped>
.attendance-layer {
  position: fixed;
  inset: 0;
  z-index: 2500;
  background: var(--branco);
  transform: none;
  transform-origin: 0 0;
  opacity: 1;
  visibility: visible;
  transition:
    transform 420ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 260ms cubic-bezier(0.4, 0, 0.2, 1),
    visibility 0s linear 0s;
}

/* O transform vem do estilo inline (retângulo do widget). A tela continua visível
   enquanto encolhe e some no fim, quando o widget já aparece no mesmo lugar. */
.attendance-layer.is-minimized {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  /* Raio grande porque a escala reduz: no tamanho do widget fica perto de 14px. */
  border-radius: 60px;
  overflow: hidden;
  /* Ease-in-out: o movimento até o widget fica visível, como ao minimizar uma janela. */
  transition:
    transform 460ms cubic-bezier(0.65, 0, 0.35, 1),
    opacity 140ms linear 340ms,
    visibility 0s linear 480ms;
}

.attendance-layer.is-animating {
  will-change: transform, opacity;
}

.attendance-widget-enter-active {
  transition: opacity 160ms linear 320ms;
}
.attendance-widget-leave-active {
  transition: transform 200ms cubic-bezier(0.4, 0, 1, 1), opacity 160ms linear;
}
.attendance-widget-enter-from {
  opacity: 0;
}
.attendance-widget-leave-to {
  opacity: 0;
  transform: scale(0.96);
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
