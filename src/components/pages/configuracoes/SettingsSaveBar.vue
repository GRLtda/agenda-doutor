<script setup>
// Salvar de Configurações: sempre preso embaixo, do lado direito. O formulário em volta usa display flex em coluna.
import AppButton from '@/components/global/AppButton.vue'
defineProps({ isDirty: Boolean, isSaving: Boolean, label: { type: String, default: 'Salvar' }, always: Boolean }) // always: Cancelar aparece mesmo sem mudança (criar e editar)
defineEmits(['cancel'])
</script>

<template>
  <footer class="save-bar">
    <span role="status">{{ isDirty ? 'Mudanças ainda não salvas' : '' }}</span>
    <AppButton v-if="isDirty || always" type="button" variant="outline" :disabled="isSaving" @click="$emit('cancel')">{{ always ? 'Cancelar' : 'Descartar' }}</AppButton>
    <AppButton type="submit" variant="primary" :loading="isSaving" :disabled="isSaving || !isDirty">{{ label }}</AppButton>
  </footer>
</template>

<style scoped>
.save-bar { position: sticky; z-index: 5; bottom: calc(var(--ds-space-6) * -1); display: flex; align-items: center; justify-content: flex-end; gap: var(--ds-space-2); margin: auto calc(var(--ds-space-6) * -1) calc(var(--ds-space-6) * -1); padding: var(--ds-space-3) var(--ds-space-6); border-top: 1px solid var(--ds-border); background: var(--ds-surface); }
span { flex: 1; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
@media (max-width: 768px) {
  .save-bar { flex-wrap: wrap; margin-inline: calc(var(--ds-space-4) * -1); padding: var(--ds-space-3) var(--ds-space-4) max(var(--ds-space-3), env(safe-area-inset-bottom, 0px)); }
  span { flex-basis: 100%; text-align: center; }
  span:empty { display: none; }
  .save-bar > :not(span) { flex: 1; }
}
</style>
