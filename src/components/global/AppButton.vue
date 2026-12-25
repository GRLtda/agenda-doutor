<script setup>
import { computed } from 'vue'
import { Loader2 } from 'lucide-vue-next'

const props = defineProps({
  variant: {
    type: String,
    default: 'default',
    validator: (value) => ['default', 'primary', 'secondary', 'dangerous', 'warning', 'progress', 'ghost', 'outline', 'inverse', 'inverse-ghost'].includes(value),
  },
  size: {
    type: String,
    default: 'md',
    validator: (value) => ['sm', 'md', 'lg'].includes(value),
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  loading: {
    type: Boolean,
    default: false,
  },
  to: {
    type: [String, Object],
    default: null,
  },
  type: {
    type: String,
    default: 'button',
  },
})

const isLink = computed(() => !!props.to)
const componentType = computed(() => (isLink.value ? 'router-link' : 'button'))

const classes = computed(() => {
  return [
    'app-button',
    `variant-${props.variant}`,
    `size-${props.size}`,
    { 'is-loading': props.loading },
    { 'is-disabled': props.disabled },
  ]
})
</script>

<template>
  <component
    :is="componentType"
    :to="to"
    :type="!isLink ? type : undefined"
    :disabled="disabled || loading"
    :class="classes"
    v-bind="$attrs"
  >
    <Loader2 v-if="loading" class="spinner" :size="size === 'sm' ? 14 : 18" />
    <span :class="['button-content', { 'invisible': loading }]">
      <slot />
    </span>
  </component>
</template>

<style scoped>
.app-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--ds-radius-control); /* o mesmo raio dos campos ao lado */
  font-weight: 500;
  transition: all 0.2s ease;
  cursor: pointer;
  border: 1px solid transparent;
  text-decoration: none;
  position: relative;
  white-space: nowrap;
}

.button-content {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.app-button:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: 2px;
}

.app-button.is-disabled {
  opacity: 0.6;
  cursor: not-allowed;
  pointer-events: none;
}

.invisible {
  visibility: hidden;
}

.spinner {
  animation: spin 1s linear infinite;
  position: absolute;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

/* Sizes */
/* Alturas = tokens dos campos: size="lg" fica alinhado a FormInput/selects/busca. */
.size-sm {
  height: var(--ds-control-height-sm);
  padding: 0 0.75rem;
  font-size: 0.875rem;
}

.size-md {
  height: var(--ds-control-height-md);
  padding: 0 1.25rem;
  font-size: 0.95rem;
}

.size-lg {
  height: var(--ds-control-height-lg);
  padding: 0 1.5rem;
  font-size: 1rem;
}

/* Variants */

/* Default */
.variant-default {
  background-color: var(--ds-slate-100); /* cinza-claro */
  color: var(--ds-slate-700);
  border-color: var(--ds-border-control);
}
.variant-default:hover:not(.is-disabled) {
  background-color: var(--ds-slate-200);
  color: var(--ds-slate-900);
}
.variant-default:active:not(.is-disabled) {
  background-color: var(--ds-slate-300);
}

/* Primary */
.variant-primary {
  background: linear-gradient(180deg, var(--ds-brand-400) 0%, var(--azul-principal) 100%);
  color: var(--branco);
  box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05), 0 0 0 1px rgba(59, 130, 246, 0.1), inset 0 1px 0 0 rgba(255, 255, 255, 0.1);
}
.variant-primary:hover:not(.is-disabled) {
  background: linear-gradient(180deg, var(--ds-brand-400) 0%, var(--ds-brand-400) 100%);
  transform: translateY(-1px);
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
}
.variant-primary:active:not(.is-disabled) {
  transform: translateY(0);
}

/* Secondary, Dangerous, Warning e Progress: mesma receita do Primary (gradiente vertical do tom 400 para o 500,
   anel, brilho interno e hover que clareia). Só mudam as duas cores. */
.variant-secondary { --btn-top: var(--ds-emerald-400); --btn-bottom: var(--ds-emerald-500); }
.variant-dangerous { --btn-top: var(--ds-red-400); --btn-bottom: var(--ds-red-500); }
.variant-warning { --btn-top: var(--ds-amber-400); --btn-bottom: var(--ds-amber-500); }
.variant-progress { --btn-top: var(--ds-violet-400); --btn-bottom: var(--ds-violet-500); }
.variant-secondary,
.variant-dangerous,
.variant-warning,
.variant-progress {
  background: linear-gradient(180deg, var(--btn-top) 0%, var(--btn-bottom) 100%);
  color: var(--branco);
  box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05), 0 0 0 1px color-mix(in srgb, var(--btn-bottom) 10%, transparent), inset 0 1px 0 0 rgba(255, 255, 255, 0.1);
}
.variant-secondary:hover:not(.is-disabled),
.variant-dangerous:hover:not(.is-disabled),
.variant-warning:hover:not(.is-disabled),
.variant-progress:hover:not(.is-disabled) {
  background: linear-gradient(180deg, var(--btn-top) 0%, var(--btn-top) 100%);
  transform: translateY(-1px);
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
}
.variant-secondary:active:not(.is-disabled),
.variant-dangerous:active:not(.is-disabled),
.variant-warning:active:not(.is-disabled),
.variant-progress:active:not(.is-disabled) {
  transform: translateY(0);
}

/* Ghost */
.variant-ghost {
  background-color: transparent;
  color: var(--azul-principal);
  border-color: transparent;
  padding-left: 0.5rem;
  padding-right: 0.5rem;
}
.variant-ghost:hover:not(.is-disabled) {
  background-color: var(--ds-brand-75); /* Blue 50 */
  color: var(--azul-principal);
}
.variant-ghost:active:not(.is-disabled) {
  background-color: var(--ds-brand-100); /* Blue 100 */
}

/* Outline */
.variant-outline {
  background-color: var(--ds-control-bg);
  color: var(--ds-slate-700);
  border-color: var(--ds-border-control);
  box-shadow: var(--ds-control-shadow);
}
.variant-outline:hover:not(.is-disabled) {
  background-color: var(--ds-slate-50);
  border-color: var(--ds-border-control-hover);
  color: var(--ds-slate-900);
}
.variant-outline:active:not(.is-disabled) {
  background-color: var(--ds-slate-100);
}

/* Inverse e Inverse ghost: só sobre fundo azul da marca (balão de novidade). */
.variant-inverse {
  background-color: var(--branco);
  color: var(--ds-brand-700);
}
.variant-inverse:hover:not(.is-disabled) { background-color: var(--ds-brand-75); }
.variant-inverse:active:not(.is-disabled) { background-color: var(--ds-brand-100); }
.variant-inverse-ghost {
  background-color: transparent;
  color: var(--branco);
  padding-left: 0.75rem;
  padding-right: 0.75rem;
}
.variant-inverse-ghost:hover:not(.is-disabled) { background-color: color-mix(in srgb, var(--branco) 14%, transparent); }
.app-button.variant-inverse:focus-visible,
.app-button.variant-inverse-ghost:focus-visible { outline-color: var(--branco); }
</style>
