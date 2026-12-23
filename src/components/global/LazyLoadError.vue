<script setup>
// Aviso de quando uma parte da tela carregada sob demanda não baixou (ver src/utils/lazyComponent.js).
import AppButton from '@/components/global/AppButton.vue'

defineProps({
  overlay: { type: Boolean, default: false },
  error: { type: Object, default: null },
})
const emit = defineEmits(['close'])
const reload = () => window.location.reload()
</script>

<template>
  <div class="lazy-error" :class="{ 'lazy-error--overlay': overlay }" role="alert">
    <div class="lazy-error-card">
      <p>Não foi possível abrir esta parte da tela porque a conexão falhou. Verifique sua internet e recarregue a página.</p>
      <div class="lazy-error-actions">
        <AppButton v-if="overlay" variant="outline" @click="emit('close')">Fechar</AppButton>
        <AppButton variant="primary" @click="reload">Recarregar página</AppButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lazy-error { display: flex; align-items: center; justify-content: center; padding: var(--ds-space-4); }
.lazy-error--overlay { position: fixed; inset: 0; z-index: 2000; background: color-mix(in srgb, var(--ds-slate-900) 45%, transparent); }
.lazy-error-card { max-width: 420px; padding: 1.5rem; text-align: center; color: var(--ds-slate-600); background: var(--ds-surface); border: 1px solid var(--ds-border-subtle); border-radius: var(--ds-radius-lg); }
.lazy-error-card p { margin: 0; font-size: .875rem; line-height: 1.5; }
.lazy-error-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .5rem; margin-top: 1rem; }
</style>
