<script setup>
// Confirmação de ação destrutiva ou irreversível. Documentação: docs/componentes-compartilhados.md
import { nextTick, ref, watch } from 'vue'
import AppButton from '@/components/global/AppButton.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, required: true },
  // Diga o que acontece e se dá para desfazer.
  description: { type: String, default: '' },
  confirmLabel: { type: String, default: 'Confirmar' },
  cancelLabel: { type: String, default: 'Cancelar' },
  variant: { type: String, default: 'dangerous', validator: (v) => ['primary', 'dangerous'].includes(v) },
  loading: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'confirm'])

const panel = ref(null)

function close() {
  if (!props.loading) emit('update:modelValue', false)
}

watch(
  () => props.modelValue,
  (open) => { if (open) nextTick(() => panel.value?.querySelector('button')?.focus()) },
)
</script>

<template>
  <Teleport to="body">
    <Transition name="ds-fade">
      <div v-if="modelValue" class="confirm-overlay" @mousedown.self="close" @keydown.esc.stop="close">
        <Transition name="ds-modal" appear>
          <div ref="panel" class="confirm-panel" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description">
            <h2 id="confirm-title" class="confirm-title">{{ title }}</h2>
            <p v-if="description" id="confirm-description" class="confirm-description">{{ description }}</p>
            <!-- Escolha extra que muda o efeito do botão (ex.: "também as próximas"). -->
            <div v-if="$slots.default" class="confirm-extra"><slot /></div>
            <div class="confirm-actions">
              <AppButton variant="outline" :disabled="loading" @click="close">{{ cancelLabel }}</AppButton>
              <AppButton :variant="variant" :loading="loading" @click="emit('confirm')">{{ confirmLabel }}</AppButton>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 11000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ds-space-4);
  background: color-mix(in srgb, var(--ds-slate-900) 40%, transparent);
}
.confirm-panel {
  width: min(420px, 100%);
  padding: var(--ds-space-6);
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-lg);
  box-shadow: var(--ds-shadow-xl);
}
.confirm-title { margin: 0; font-size: 1.125rem; color: var(--ds-text); }
.confirm-description { margin: var(--ds-space-2) 0 0; color: var(--ds-text-muted); font-size: 0.9rem; line-height: 1.5; }
.confirm-actions { display: flex; justify-content: flex-end; gap: var(--ds-space-2); margin-top: var(--ds-space-6); }
.confirm-extra { margin-top: var(--ds-space-4); }
</style>
