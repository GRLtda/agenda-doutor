<script setup>
// Aviso dentro de formulário (erro que não pertence a um campo, ou informação).
// Documentação: docs/componentes-compartilhados.md
import { computed } from 'vue'
import { AlertCircle, AlertTriangle, Info, WifiOff, CheckCircle2 } from 'lucide-vue-next'

const props = defineProps({
  variant: { type: String, default: 'error', validator: (value) => ['error', 'info', 'success', 'warning'].includes(value) },
  // Sem contorno (cartões da aba Segurança): destaque só pelo fundo.
  borderless: { type: Boolean, default: false },
  title: { type: String, default: '' },
  // Componente lucide; por padrão depende da variante.
  icon: { type: [Object, Function], default: null },
})

const iconComponent = computed(() => {
  if (props.icon) return props.icon
  return { error: AlertCircle, info: Info, success: CheckCircle2, warning: AlertTriangle }[props.variant]
})
</script>

<template>
  <div class="form-alert" :class="[`is-${variant}`, { 'is-borderless': borderless }]" :role="variant === 'error' ? 'alert' : 'status'">
    <component :is="iconComponent" :size="20" class="fa-icon" aria-hidden="true" />
    <div class="fa-body">
      <p v-if="title" class="fa-title">{{ title }}</p>
      <p v-if="$slots.default" class="fa-text"><slot /></p>
      <div v-if="$slots.action" class="fa-action"><slot name="action" /></div>
    </div>
  </div>
</template>

<style scoped>
.form-alert {
  align-items: flex-start;
  border: 1px solid var(--fa-border);
  border-radius: var(--ds-radius-md);
  background: var(--fa-bg);
  color: var(--fa-text);
  display: flex;
  gap: 0.75rem;
  padding: 0.875rem 1rem;
}
.is-error { --fa-bg: var(--ds-danger-bg); --fa-border: var(--ds-danger-border); --fa-text: var(--ds-red-900); --fa-icon: var(--ds-red-500); }
.is-info { --fa-bg: var(--ds-blue-50); --fa-border: var(--ds-blue-100); --fa-text: var(--ds-blue-900); --fa-icon: var(--azul-principal); }
.is-success { --fa-bg: var(--ds-success-bg); --fa-border: var(--ds-success-border); --fa-text: var(--ds-emerald-900); --fa-icon: var(--ds-emerald-600); }
.is-warning { --fa-bg: var(--ds-warning-bg); --fa-border: var(--ds-warning-border); --fa-text: var(--ds-warning-text); --fa-icon: var(--ds-amber-500); }
.is-borderless { border-color: transparent; }
.fa-icon { color: var(--fa-icon); flex-shrink: 0; margin-top: 1px; }
.fa-body { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
.fa-title { font-size: var(--ds-font-base); font-weight: 600; line-height: 1.3; margin: 0; }
.fa-text { font-size: var(--ds-font-base); line-height: 1.45; margin: 0; }
.fa-action { margin-top: 0.375rem; }
</style>
