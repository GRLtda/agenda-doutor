<script setup>
import { Check } from 'lucide-vue-next'

// Etapas do cadastro (Dados, Horário, Concluído). A linha de progresso usa
// transform: scaleX (compositor) em vez de animar largura.
defineProps({
  steps: { type: Array, default: () => [] },
  currentStep: { type: Number, default: 1 },
})
</script>

<template>
  <nav class="ob-stepper" aria-label="Etapas do cadastro">
    <template v-for="(step, index) in steps" :key="step.name">
      <div
        class="ob-st"
        :class="{ 'is-act': currentStep === index + 1, 'is-done': currentStep > index + 1 }"
        :aria-current="currentStep === index + 1 ? 'step' : undefined"
      >
        <span class="ob-stc">
          <Check v-if="currentStep > index + 1" :size="18" aria-hidden="true" />
          <component :is="step.icon" v-else :size="18" aria-hidden="true" />
        </span>
        <span class="ob-stt">
          <strong>{{ step.name }}</strong>
          <span>{{ step.subtitle }}</span>
        </span>
      </div>
      <span v-if="index < steps.length - 1" class="ob-ln" :class="{ 'is-fill': currentStep > index + 1 }" aria-hidden="true"></span>
    </template>
  </nav>
</template>

<style scoped>
.ob-stepper { display: flex; align-items: center; gap: 14px; }
.ob-st { display: flex; align-items: center; gap: 10px; }
.ob-stc {
  width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: var(--branco); color: var(--ds-slate-400); border: 1px solid var(--ds-slate-200); flex: none;
  transition: background-color 0.35s, color 0.35s, border-color 0.35s;
}
.ob-stt { display: flex; flex-direction: column; line-height: 1.25; }
.ob-stt strong { font-size: 13px; color: var(--ds-slate-400); transition: color 0.3s; }
.ob-stt span { font-size: 12px; font-weight: 500; color: var(--ds-slate-400); }
.ob-st.is-act .ob-stc { background: var(--azul-principal); color: var(--branco); border-color: var(--azul-principal); }
/* Halo do passo atual: pseudo-elemento animado por opacity/transform */
.ob-st.is-act .ob-stc { position: relative; }
.ob-st.is-act .ob-stc::after {
  content: ''; position: absolute; inset: -5px; border-radius: 50%; background: rgba(0, 87, 255, 0.14);
  z-index: -1; animation: ob-pop 0.4s ease both;
}
.ob-st.is-act strong, .ob-st.is-done strong { color: var(--ds-slate-900); }
.ob-st.is-done .ob-stc { background: var(--ds-emerald-500); border-color: var(--ds-emerald-500); color: var(--branco); animation: ob-pop 0.5s cubic-bezier(0.3, 1.5, 0.5, 1) both; }
.ob-ln { flex: 1; height: 2px; background: var(--ds-border); border-radius: 2px; min-width: 20px; position: relative; overflow: hidden; }
.ob-ln::after {
  content: ''; position: absolute; inset: 0; background: var(--ds-emerald-500); transform: scaleX(0); transform-origin: left;
  transition: transform 0.6s ease;
}
.ob-ln.is-fill::after { transform: scaleX(1); }
@media (max-width: 1180px) { .ob-stt span { display: none; } }
@media (max-width: 700px) { .ob-st:not(.is-act) .ob-stt { display: none; } }
</style>
