<script setup>
import { onBeforeUnmount, watch } from 'vue'
import { Images, X } from 'lucide-vue-next'
import PatientGalleryWorkspace from '@/views/pages/pacientes/components/PatientGalleryWorkspace.vue'

// Escolher fotos da galeria para o atendimento: mesma moldura clara das telas
// de enviar e ver foto; a grade e a escolha são as da galeria em modo seletor.
// Documentação: docs/galeria-pacientes.md#escolher-fotos-da-galeria
const props = defineProps({
  open: Boolean,
  patientId: { type: String, required: true },
  maxSelection: { type: Number, default: 40 },
  excludedIds: { type: Array, default: () => [] },
  submitting: Boolean,
})
const emit = defineEmits(['close', 'choose'])

function close() {
  if (!props.submitting) emit('close')
}
function onKeydown(event) {
  // Esc de um filtro/menu aberto fica com ele; aqui só fecha a janela.
  if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('.image-viewer-overlay')) close()
}
watch(() => props.open, (open) => {
  if (open) window.addEventListener('keydown', onKeydown)
  else window.removeEventListener('keydown', onKeydown)
}, { immediate: true })
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="gpm-fade">
      <div v-if="open" class="gpm-layer" @click.self="close">
        <div class="gpm" role="dialog" aria-modal="true" aria-label="Escolher fotos da galeria">
          <header class="gpm-head">
            <span class="gpm-head-icon"><Images :size="18" /></span>
            <div class="gpm-head-text">
              <strong>Escolher fotos da galeria</strong>
              <span>As fotos escolhidas são anexadas a este atendimento, sem enviar de novo</span>
            </div>
            <button type="button" class="gpm-close" aria-label="Fechar" :disabled="submitting" @click="close"><X :size="20" /></button>
          </header>
          <div class="gpm-body">
            <PatientGalleryWorkspace
              :patient-id="patientId"
              picker
              :max-selection="maxSelection"
              :excluded-ids="excludedIds"
              :submitting="submitting"
              @choose="emit('choose', $event)"
              @cancel="close"
            />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.gpm-layer { position: fixed; inset: 0; z-index: 4500; background: rgba(15, 23, 42, 0.42); display: flex; padding: 28px 40px; box-sizing: border-box; }
.gpm { flex: 1; min-width: 0; max-width: 1240px; margin: 0 auto; background: var(--branco); border-radius: 20px; box-shadow: 0 30px 80px rgba(15, 23, 42, 0.28); display: flex; flex-direction: column; overflow: hidden; color: var(--ds-slate-900); animation: gpm-up 220ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes gpm-up { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
.gpm-head { height: 68px; flex-shrink: 0; display: flex; align-items: center; gap: 14px; padding: 0 20px 0 24px; border-bottom: 1px solid var(--ds-border-subtle); }
.gpm-head-icon { width: 38px; height: 38px; border-radius: 11px; background: var(--ds-indigo-50); color: var(--azul-principal); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.gpm-head-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.gpm-head-text strong { font-size: 17px; font-weight: 600; }
.gpm-head-text span { font-size: 13px; color: var(--ds-slate-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gpm-close { width: 38px; height: 38px; border: none; border-radius: 10px; background: transparent; color: var(--ds-slate-500); display: flex; align-items: center; justify-content: center; cursor: pointer; }
.gpm-close:hover:not(:disabled) { background: var(--ds-slate-100); }
.gpm-close:disabled { opacity: 0.4; cursor: default; }
.gpm-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; }
.gpm-body > * { flex: 1 0 auto; }
.gpm-fade-enter-active, .gpm-fade-leave-active { transition: opacity 200ms ease; }
.gpm-fade-enter-from, .gpm-fade-leave-to { opacity: 0; }
@media (max-width: 1080px) { .gpm-layer { padding: 16px; } }
@media (max-width: 768px) {
  .gpm-layer { padding: 0; }
  .gpm { border-radius: 0; animation: none; }
  .gpm-head { height: 56px; padding: 0 12px 0 4px; gap: 4px; }
  .gpm-head-icon, .gpm-head-text span { display: none; }
  .gpm-head-text strong { font-size: 16px; }
  .gpm-close { order: -1; width: 44px; height: 44px; color: var(--ds-slate-700); }
}
@media (prefers-reduced-motion: reduce) { .gpm { animation: none; } }
</style>
