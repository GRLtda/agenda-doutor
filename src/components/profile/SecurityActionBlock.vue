<script setup>
/**
 * Bloco de uma ação sensível da aba Segurança (ex.: gerar novos códigos, desativar):
 * ícone, título, descrição, botão e a lista "o que acontece" com os riscos.
 * O slot padrão recebe conteúdo extra abaixo dos riscos (ex.: o StepUpPanel inline).
 * `danger` troca para o tom vermelho (ações que reduzem a proteção).
 * Docs: docs/security-modal.md
 */
import { AlertTriangle } from 'lucide-vue-next'

defineProps({
  icon: { type: [Object, Function], required: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  risks: { type: Array, default: () => [] },
  riskTitle: { type: String, default: '' },
  danger: { type: Boolean, default: false },
})
</script>

<template>
  <section class="security-action" :class="{ 'is-danger': danger }">
    <header class="sa-head">
      <span class="sa-tile" aria-hidden="true"><component :is="icon" :size="20" /></span>
      <div class="sa-text">
        <h3 class="sa-title">{{ title }}</h3>
        <p v-if="description" class="sa-desc">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="sa-actions"><slot name="actions" /></div>
    </header>
    <div v-if="risks.length" class="sa-risks">
      <p class="sa-risks-title">{{ riskTitle || (danger ? 'Riscos de desativar' : 'O que acontece') }}</p>
      <ul>
        <li v-for="risk in risks" :key="risk"><AlertTriangle :size="15" aria-hidden="true" /><span>{{ risk }}</span></li>
      </ul>
    </div>
    <slot />
  </section>
</template>

<style scoped>
.security-action {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-4);
  padding: var(--ds-space-5);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.security-action.is-danger { background: var(--ds-danger-bg); }
.sa-head { display: flex; align-items: flex-start; flex-wrap: wrap; gap: var(--ds-space-3); }
.sa-tile {
  display: grid;
  flex: none;
  place-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-brand);
  color: var(--azul-principal);
}
.is-danger .sa-tile { background: var(--ds-danger-border); color: var(--ds-danger-text); }
.sa-text { flex: 1 1 280px; min-width: 0; }
.sa-title { margin: 0 0 4px; color: var(--ds-text); font-size: var(--ds-font-lg); font-weight: 700; line-height: 1.3; }
.sa-desc { margin: 0; max-width: 560px; color: var(--ds-text-secondary); font-size: var(--ds-font-base); line-height: 1.55; }
.sa-actions { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); }
.sa-risks { padding: 14px 16px; border-radius: var(--ds-radius-control); background: var(--ds-surface); }
.sa-risks-title {
  margin: 0 0 10px;
  color: var(--ds-warning-text);
  font-size: var(--ds-font-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.is-danger .sa-risks-title { color: var(--ds-danger-text); }
.sa-risks ul { display: flex; flex-direction: column; gap: var(--ds-space-2); margin: 0; padding: 0; list-style: none; }
.sa-risks li { display: flex; align-items: flex-start; gap: 10px; color: var(--ds-text-secondary); font-size: var(--ds-font-base); line-height: 1.5; }
.sa-risks li svg { flex: none; margin-top: 3px; color: var(--ds-warning-solid); }
.is-danger .sa-risks li svg { color: var(--ds-border-danger); }

@media (max-width: 768px) {
  .security-action { padding: var(--ds-space-4); }
  .sa-head { gap: var(--ds-space-3); }
  .sa-text { flex-basis: calc(100% - 56px); }
  .sa-title { font-size: var(--ds-font-md); }
  .sa-actions { width: 100%; }
  .sa-actions :deep(.app-button) { flex: 1; min-height: 44px; }
  .sa-risks { padding: 12px 14px; }
}
</style>
