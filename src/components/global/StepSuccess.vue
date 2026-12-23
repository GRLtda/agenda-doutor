<script setup>
// Celebração de conclusão dentro de um StepDrawer: check animado (Lottie), "Tudo pronto",
// título e texto. É o desenho da anamnese anexada; use junto com `success` no StepDrawer,
// que anima o degradê do cabeçalho. Documentação: docs/sidebar-etapas.md#celebração-de-conclusão
import { defineAsyncComponent } from 'vue'

// Animação decorativa: se não baixar, a mensagem de sucesso aparece do mesmo jeito.
const LottieAnimation = defineAsyncComponent(() => import('@/components/global/LottieAnimation.vue'))

defineProps({
  title: { type: String, required: true },
  text: { type: String, default: '' },
  eyebrow: { type: String, default: 'Tudo pronto' },
  // Texto lido por leitor de tela no lugar da animação.
  label: { type: String, default: 'Concluído com sucesso' },
})
</script>

<template>
  <div class="step-success">
    <div class="success-visual" aria-hidden="true">
      <LottieAnimation class="success-lottie" name="check.json" :aria-label="label" />
    </div>

    <div class="confirmation-copy" role="status">
      <span v-if="eyebrow" class="eyebrow">{{ eyebrow }}</span>
      <h3>{{ title }}</h3>
      <p v-if="text || $slots.default"><slot>{{ text }}</slot></p>
    </div>
  </div>
</template>

<style scoped>
.step-success {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.success-visual {
  align-items: center;
  display: flex;
  justify-content: center;
  min-height: 154px;
}

.success-lottie {
  height: 154px;
  width: 154px;
}

.confirmation-copy {
  text-align: center;
}

.eyebrow {
  color: var(--ds-emerald-600);
  display: block;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0;
  margin-bottom: 0.35rem;
  text-transform: uppercase;
}

.confirmation-copy h3 {
  color: var(--ds-slate-900);
  font-size: 1rem;
  font-weight: 700;
  margin: 0 0 0.25rem;
}

.confirmation-copy p {
  color: var(--cinza-texto);
  font-size: 0.875rem;
  line-height: 1.45;
  margin: 0 auto;
  max-width: 420px;
}

@media (max-width: 520px) {
  .success-visual {
    min-height: 136px;
  }

  .success-lottie {
    height: 136px;
    width: 136px;
  }
}
</style>
