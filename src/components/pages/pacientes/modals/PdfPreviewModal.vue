<script setup>
// Documento em PDF por cima da tela, com Baixar.
import { onMounted, onUnmounted, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'

defineProps({
  pdfUrl: { type: String, required: true },
  fileName: { type: String, default: 'documento.pdf' },
})
const emit = defineEmits(['close'])
const box = ref(null)
const onKey = ({ key }) => { if (key === 'Escape') emit('close') }
onMounted(() => { box.value?.focus(); window.addEventListener('keydown', onKey) })
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="shade" @click.self="emit('close')">
    <section ref="box" class="box" role="dialog" aria-modal="true" :aria-label="fileName" tabindex="-1">
      <header>
        <h2>{{ fileName }}</h2>
        <AppButton :to="pdfUrl" :download="fileName" variant="outline" target="_blank"><AnimatedIcon name="download" :size="16" />Baixar</AppButton>
        <button type="button" class="close" aria-label="Fechar" @click="emit('close')"><AnimatedIcon name="cancel" :size="18" /></button>
      </header>
      <iframe :src="`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=0`" :title="fileName" />
    </section>
  </div>
</template>

<style scoped>
.shade { position: fixed; z-index: 2000; inset: 0; display: grid; place-items: center; padding: var(--ds-space-8); background: rgb(0 0 0 / .45); animation: shade-in var(--ds-duration-base) ease; }
.box { display: flex; flex-direction: column; overflow: hidden; width: 100%; max-width: 900px; height: 100%; border-radius: 16px; outline: none; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); }
header { display: flex; flex-shrink: 0; align-items: center; gap: var(--ds-space-2); padding: var(--ds-space-3) var(--ds-space-3) var(--ds-space-3) var(--ds-space-5); border-bottom: 1px solid var(--ds-border); }
h2 { flex: 1; overflow: hidden; min-width: 0; margin: 0; font-size: var(--ds-font-md); font-weight: 600; text-overflow: ellipsis; white-space: nowrap; color: var(--ds-text); }
.close { display: grid; flex-shrink: 0; place-items: center; width: 40px; height: 40px; border: 0; border-radius: var(--ds-radius-control); background: var(--ds-surface-muted); color: var(--ds-text-secondary); cursor: pointer; }
.close:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
iframe { flex: 1; width: 100%; border: 0; background: var(--ds-surface-subtle); }
@keyframes shade-in { from { opacity: 0; } }
@media (max-width: 768px) {
  .shade { place-items: end stretch; padding: 12px 0 0; }
  .box { border-radius: 16px 16px 0 0; }
}
@media (prefers-reduced-motion: reduce) { .shade { animation: none; } }
</style>
