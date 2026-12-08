<script setup>
// Etapas em barras de 4px para formulários em página (mesma linguagem do StepDrawer).
// Verde = concluída, azul = atual, cinza = futura. Etapa futura não é clicável.
// Documentação: docs/componentes-compartilhados.md
import { Check } from 'lucide-vue-next'

defineProps({
  // [{ label, description, icon }]
  steps: { type: Array, required: true },
  current: { type: Number, default: 1 },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['select'])

function state(index, current) {
  if (index + 1 < current) return 'is-done'
  if (index + 1 === current) return 'is-current'
  return 'is-todo'
}
</script>

<template>
  <nav class="step-bars" aria-label="Etapas do cadastro">
    <ol class="sb-list" :style="{ '--sb-n': steps.length }">
      <li v-for="(step, index) in steps" :key="step.label" :aria-current="index + 1 === current ? 'step' : undefined">
        <component
          :is="index + 1 < current ? 'button' : 'div'"
          class="sb-item"
          :class="state(index, current)"
          :type="index + 1 < current ? 'button' : undefined"
          :disabled="index + 1 < current ? disabled : undefined"
          @click="index + 1 < current && emit('select', index + 1)"
        >
          <span class="sb-bar" aria-hidden="true"></span>
          <span class="sb-row">
            <span class="sb-badge" aria-hidden="true">
              <Check v-if="index + 1 < current" :size="16" />
              <component :is="step.icon" v-else-if="step.icon" :size="16" />
            </span>
            <span class="sb-text">
              <span class="sb-label">{{ step.label }}</span>
              <span class="sb-desc">{{ index + 1 < current ? 'Concluída' : step.description }}</span>
            </span>
          </span>
        </component>
      </li>
    </ol>
    <p class="sb-mobile">
      Etapa {{ current }} de {{ steps.length }}
      <span>· {{ steps[current - 1]?.label }}</span>
    </p>
  </nav>
</template>

<style scoped>
.sb-list {
  display: grid;
  gap: var(--ds-space-3);
  grid-template-columns: repeat(var(--sb-n), minmax(0, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}
.sb-item {
  background: none;
  border: 0;
  display: flex;
  flex-direction: column;
  font: inherit;
  gap: 0.75rem;
  padding: 0;
  text-align: left;
  width: 100%;
}
button.sb-item { cursor: pointer; }
button.sb-item:focus-visible { border-radius: var(--ds-radius-xs); outline: 2px solid var(--azul-principal); outline-offset: 4px; }
.sb-bar {
  background: var(--ds-border);
  border-radius: var(--ds-radius-full);
  display: block;
  height: 4px;
  transition: background-color 250ms ease;
}
.is-current .sb-bar { background: var(--azul-principal); }
.is-done .sb-bar { background: var(--ds-emerald-500); }
.sb-row { align-items: center; display: flex; gap: 0.625rem; min-width: 0; }
.sb-badge {
  align-items: center;
  background: var(--ds-surface-muted);
  border-radius: 50%;
  color: var(--ds-text-muted);
  display: inline-flex;
  flex-shrink: 0;
  height: 32px;
  justify-content: center;
  width: 32px;
}
.is-current .sb-badge { background: var(--ds-blue-50); color: var(--azul-principal); }
.is-done .sb-badge { background: var(--ds-success-bg); color: var(--ds-success-text); }
.sb-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.sb-label { color: var(--ds-text-muted); font-size: var(--ds-font-base); font-weight: 600; line-height: 1.2; }
.is-current .sb-label { color: var(--ds-text); }
.is-done .sb-label { color: var(--ds-text-secondary); }
.sb-desc { color: var(--ds-text-muted); font-size: var(--ds-font-xs); line-height: 1.2; }
.sb-mobile { display: none; }

@media (max-width: 768px) {
  .sb-list { gap: 6px; }
  .sb-item { gap: 0; }
  .sb-row { display: none; }
  .sb-mobile {
    color: var(--ds-text-secondary);
    display: block;
    font-size: var(--ds-font-sm);
    font-weight: 600;
    margin: 0.625rem 0 0;
  }
  .sb-mobile span { color: var(--ds-text-muted); font-weight: 500; }
}
</style>
