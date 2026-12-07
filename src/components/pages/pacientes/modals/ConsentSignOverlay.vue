<script setup>
// Termo aberto "neste aparelho": a página pública de assinatura em tela cheia,
// por cima do atendimento. Quando a paciente assina, a página avisa por
// postMessage e a tela volta sozinha. Documentação: docs/atendimento.md#aplicar-termo
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({
  token: { type: String, required: true },
})
const emit = defineEmits(['close', 'signed'])

const root = ref(null)
const frame = ref(null)
const signed = ref(false)
let closeTimer = null

function onMessage(event) {
  if (event.origin !== window.location.origin) return
  if (event.source !== frame.value?.contentWindow) return
  if (event.data?.type !== 'agenda:consent-signed' || event.data?.token !== props.token) return
  signed.value = true
  emit('signed')
  // Deixa a paciente ver a confirmação antes de devolver a tela.
  closeTimer = window.setTimeout(close, 2500)
}

function close() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  emit('close')
}

function onKey(event) {
  if (event.key === 'Escape' && !document.fullscreenElement) close()
}

onMounted(() => {
  window.addEventListener('message', onMessage)
  window.addEventListener('keydown', onKey)
  // Aberto por um clique: o navegador permite pedir tela cheia aqui.
  root.value?.requestFullscreen?.().catch(() => {})
})

onBeforeUnmount(() => {
  window.removeEventListener('message', onMessage)
  window.removeEventListener('keydown', onKey)
  window.clearTimeout(closeTimer)
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
})
</script>

<template>
  <Teleport to="body">
    <div ref="root" class="sign-overlay" role="dialog" aria-modal="true" aria-label="Assinatura do termo">
      <iframe ref="frame" class="sign-frame" :src="`/termo/${token}`" title="Termo de consentimento para assinar"></iframe>
      <button type="button" class="sign-exit" :aria-label="signed ? 'Voltar ao atendimento' : 'Sair da assinatura'" @click="close">
        <X :size="18" aria-hidden="true" />
        <span>{{ signed ? 'Voltar ao atendimento' : 'Sair' }}</span>
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
.sign-overlay {
  position: fixed;
  inset: 0;
  z-index: 8000;
  background: var(--branco);
  animation: sign-in 240ms cubic-bezier(0.16, 1, 0.3, 1);
}
.sign-frame { width: 100%; height: 100%; border: 0; display: block; }
.sign-exit {
  position: absolute;
  top: 12px;
  right: 12px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--ds-slate-200);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: var(--ds-slate-700);
  font: 500 13px/1 inherit;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  box-shadow: 0 1px 2px rgb(16 24 40 / 0.08);
}
.sign-exit:hover { background: var(--branco); }
@keyframes sign-in { from { opacity: 0; transform: scale(0.98); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .sign-overlay { animation: none; } }
</style>
