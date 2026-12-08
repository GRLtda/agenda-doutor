<script setup>
// Cartão com um link público somente leitura e o botão Copiar, para telas de sucesso dentro
// de um StepDrawer (anamnese anexada, termo aplicado). O pai copia o link e liga `copied`.
// Documentação: docs/sidebar-etapas.md#celebração-de-conclusão
import { CheckCircle2, Copy } from 'lucide-vue-next'
import FormInput from '@/components/global/FormInput.vue'
import AppButton from '@/components/global/AppButton.vue'

defineProps({
  label: { type: String, required: true },
  link: { type: String, required: true },
  // Nome do campo para leitor de tela.
  inputLabel: { type: String, default: '' },
  copied: { type: Boolean, default: false },
  hint: { type: String, default: '' },
  copiedHint: { type: String, default: 'Link copiado para a área de transferência.' },
})
defineEmits(['copy'])
</script>

<template>
  <div class="link-card">
    <span class="form-label">{{ label }}</span>
    <div class="link-wrapper">
      <FormInput class="link-input" :model-value="link" :input-attrs="{ readonly: true, 'aria-label': inputLabel || label }" />
      <AppButton size="lg" :variant="copied ? 'secondary' : 'outline'" :title="copied ? 'Copiado' : 'Copiar link'" @click="$emit('copy')">
        <CheckCircle2 v-if="copied" :size="16" />
        <Copy v-else :size="16" />
        {{ copied ? 'Copiado' : 'Copiar' }}
      </AppButton>
    </div>
    <p v-if="hint || copied" class="info" aria-live="polite">{{ copied ? copiedHint : hint }}</p>
    <slot />
  </div>
</template>

<style scoped>
.link-card {
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 8px;
  padding: 1rem;
}
.form-label { display: block; margin-bottom: 0.5rem; font-weight: 500; font-size: 0.875rem; }
.link-wrapper { display: flex; align-items: flex-start; gap: 0.5rem; }
.link-input { flex: 1; min-width: 0; }
.info { font-size: 0.875rem; color: var(--cinza-texto); margin: 0.5rem 0 0; }
</style>
