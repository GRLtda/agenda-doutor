<script setup>
/**
 * Modal único dos fluxos de segurança (verificação em duas etapas, chave de
 * acesso e redefinição de senha). Docs: docs/security-modal.md
 *
 * Contrato (nunca monte um modal de segurança à mão):
 * - Retângulo horizontal de tamanho fixo: painel de ilustração à esquerda
 *   (escudo/impressão digital/cadeado sobre uma grade de pontos) e conteúdo à
 *   direita: título, subtítulo, barras de etapa, corpo (slot), rodapé.
 * - Rodapé: Cancelar/Voltar na ponta esquerda, ação principal na direita.
 * - Falha geral vai na prop `error` (faixa dentro do modal), nunca em toast.
 *   Erros de campo ficam no campo, dentro do slot.
 * - `done`: fim do fluxo. O ícone faz uma "respirada" e o título vira o de
 *   proteção; as barras ficam todas concluídas.
 * - Fecha por Esc, pelo X ou clicando fora, exceto durante `busy`.
 */
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { Fingerprint, Lock, ShieldCheck, X } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  // 'twofactor' | 'passkey' | 'password'
  flow: { type: String, default: 'twofactor' },
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  steps: { type: Number, default: 1 },
  step: { type: Number, default: 0 },
  done: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  // Falha geral do fluxo (sem campo correspondente).
  error: { type: String, default: '' },
  errorTitle: { type: String, default: '' },
  errorTone: { type: String, default: 'error' }, // 'error' | 'warning'
  backLabel: { type: String, default: '' },
  nextLabel: { type: String, default: 'Continuar' },
  nextDisabled: { type: Boolean, default: false },
  hideBack: { type: Boolean, default: false },
  hideNext: { type: Boolean, default: false },
})

const emit = defineEmits(['close', 'back', 'next'])

const ART = {
  twofactor: {
    icon: ShieldCheck,
    title: 'Uma segunda chave para a sua conta',
    text: 'O código só é pedido quando algo parecer diferente do habitual no acesso.',
  },
  passkey: {
    icon: Fingerprint,
    title: 'Entre sem digitar senha',
    text: 'Sua biometria ou PIN fica no dispositivo e nunca é enviada ao sistema.',
  },
  password: {
    icon: Lock,
    title: 'Sua conta continua protegida',
    text: 'Ao trocar a senha, encerramos todas as sessões antigas.',
  },
}
// Pontos pequenos em volta do ícone (esquerda %, topo %, tamanho px, atraso s).
const SPARKS = [
  [-6, 30, 2, 0], [104, 22, 2, 0.6], [18, -8, 1.5, 1.4], [78, -12, 2.5, 2.1], [112, 64, 1.5, 0.3], [-14, 70, 2, 1.9],
  [50, -20, 1.5, 0.9], [96, 108, 2, 2.6], [8, 110, 2.5, 1.2], [56, 122, 1.5, 0.2], [-4, 100, 1.5, 2.3], [122, 38, 2, 1.6],
]

const art = computed(() => ART[props.flow] || ART.twofactor)
const titleId = useId()
const dialogRef = ref(null)
const resolvedBack = computed(() => props.backLabel || (props.step > 0 ? 'Voltar' : 'Cancelar'))
const barState = index => (props.done || index < props.step ? 'is-done' : index === props.step ? 'is-current' : '')

let lastFocused = null
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

function requestClose() {
  if (props.busy) return
  emit('close')
}

function onKeydown(event) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    requestClose()
    return
  }
  if (event.key !== 'Tab' || !dialogRef.value) return
  const items = [...dialogRef.value.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null)
  if (!items.length) return
  const first = items[0]
  const last = items[items.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function focusBody() {
  nextTick(() => {
    const target = dialogRef.value?.querySelector('[data-sm-autofocus], .sm-body input, .sm-body button')
    ;(target || dialogRef.value)?.focus?.()
  })
}

watch(() => props.open, (open) => {
  if (open) {
    lastFocused = document.activeElement
    document.body.style.overflow = 'hidden'
    focusBody()
  } else {
    document.body.style.overflow = ''
    lastFocused?.focus?.()
    lastFocused = null
  }
}, { immediate: true })

// A cada etapa nova o foco vai para o primeiro campo.
watch(() => props.step, () => { if (props.open) focusBody() })

onBeforeUnmount(() => {
  if (props.open) document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="sm">
      <div v-if="open" class="sm-overlay" @mousedown.self="requestClose" @keydown="onKeydown">
        <div
          ref="dialogRef"
          class="sm-modal"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          :aria-busy="busy"
          tabindex="-1"
        >
          <aside class="sm-art" aria-hidden="true">
            <div class="sm-orb" :class="{ 'is-done': done, 'is-shield': flow === 'twofactor' }">
              <span v-for="(spark, i) in SPARKS" :key="i" class="sm-spark" :style="{ left: spark[0] + '%', top: spark[1] + '%', width: spark[2] + 'px', height: spark[2] + 'px', animationDelay: spark[3] + 's' }"></span>
              <span class="sm-core"><component :is="art.icon" :size="46" :stroke-width="1.8" /></span>
            </div>
            <div class="sm-art-copy">
              <h3>{{ art.title }}</h3>
              <p>{{ art.text }}</p>
            </div>
          </aside>

          <div class="sm-main">
            <header class="sm-head">
              <div class="sm-head-text">
                <h2 :id="titleId">{{ title }}</h2>
                <p v-if="subtitle">{{ subtitle }}</p>
              </div>
              <button type="button" class="sm-close" aria-label="Fechar" :disabled="busy" @click="requestClose">
                <X :size="18" aria-hidden="true" />
              </button>
            </header>

            <div v-if="steps > 1" class="sm-bars" role="img" :aria-label="`Etapa ${Math.min(step + 1, steps)} de ${steps}`">
              <i v-for="n in steps" :key="n" :class="barState(n - 1)"></i>
            </div>

            <div class="sm-body">
              <div v-if="error" class="sm-banner" :class="`is-${errorTone}`" :role="errorTone === 'error' ? 'alert' : 'status'">
                <div>
                  <strong v-if="errorTitle">{{ errorTitle }}</strong>
                  {{ error }}
                </div>
              </div>
              <div :key="step" class="sm-step">
                <slot />
              </div>
            </div>

            <footer class="sm-foot">
              <AppButton v-if="!hideBack" type="button" variant="outline" size="lg" :disabled="busy" @click="emit('back')">{{ resolvedBack }}</AppButton>
              <span v-else></span>
              <slot name="footer-middle" />
              <AppButton v-if="!hideNext" type="button" variant="primary" size="lg" :loading="busy" :disabled="nextDisabled" @click="emit('next')">{{ nextLabel }}</AppButton>
            </footer>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sm-overlay {
  position: fixed;
  inset: 0;
  z-index: 7100; /* acima do SideDrawer (7000–7010): abre sobre o perfil */
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ds-space-6);
  background: var(--ds-overlay);
}
.sm-modal {
  display: flex;
  width: 960px;
  max-width: 100%;
  height: 580px;
  max-height: 100%;
  overflow: hidden;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-xl);
  background: var(--ds-surface);
  box-shadow: var(--ds-shadow-xl);
  outline: none;
}

/* ---- painel de ilustração (branco, pontos azuis atrás do ícone) ---- */
.sm-art {
  position: relative;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 26px;
  width: 300px;
  padding: 32px 28px;
  overflow: hidden;
  border-right: 1px solid var(--ds-border-subtle);
  background: var(--ds-surface);
  text-align: center;
}
.sm-art::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(color-mix(in srgb, var(--azul-principal) 45%, transparent) 1.2px, transparent 1.7px);
  background-size: 18px 18px;
  -webkit-mask-image: radial-gradient(circle at 50% 35%, black 0, transparent 46%);
  mask-image: radial-gradient(circle at 50% 35%, black 0, transparent 46%);
  opacity: 0.55;
}
.sm-orb {
  position: relative;
  z-index: 1;
  display: grid;
  place-content: center;
  width: 132px;
  height: 132px;
  animation: sm-float 5s ease-in-out infinite;
}
.sm-spark {
  position: absolute;
  border-radius: var(--ds-radius-full);
  background: var(--azul-principal);
  animation: sm-twinkle 3.2s ease-in-out infinite;
}
.sm-core {
  display: grid;
  place-content: center;
  color: var(--azul-principal);
}
.sm-orb.is-done .sm-core {
  animation: sm-settle 1.3s cubic-bezier(0.3, 0.7, 0.3, 1) 1 both;
}
.sm-orb.is-done.is-shield .sm-core :deep(path:last-child) {
  stroke-dasharray: 8;
  stroke-dashoffset: 8;
  animation: sm-draw 0.55s ease-out 0.55s forwards;
}
.sm-art-copy {
  position: relative;
  z-index: 1;
}
.sm-art-copy h3 {
  margin: 0;
  color: var(--ds-text);
  font-size: var(--ds-font-lg);
  font-weight: 700;
  line-height: 1.3;
  text-wrap: balance;
}
.sm-art-copy p {
  margin: var(--ds-space-2) 0 0;
  color: var(--ds-text-muted);
  font-size: var(--ds-font-base);
  line-height: 1.5;
}

/* ---- coluna do conteúdo ---- */
.sm-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.sm-head {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-3);
  padding: 28px 28px 0;
}
.sm-head-text {
  flex: 1;
  min-width: 0;
}
.sm-head h2 {
  margin: 0;
  color: var(--ds-text);
  font-size: var(--ds-font-xl);
  font-weight: 700;
  line-height: 1.2;
}
.sm-head p {
  margin: 4px 0 0;
  color: var(--ds-text-muted);
  font-size: var(--ds-font-base);
  line-height: 1.5;
}
.sm-close {
  display: grid;
  flex: none;
  place-content: center;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: var(--ds-radius-control);
  background: transparent;
  color: var(--ds-text-muted);
  cursor: pointer;
}
.sm-close:hover:not(:disabled) {
  background: var(--ds-surface-muted);
  color: var(--ds-text);
}
.sm-close:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 2px;
}
.sm-close:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.sm-bars {
  display: flex;
  gap: 6px;
  padding: 18px 28px 0;
}
.sm-bars i {
  flex: 1;
  height: 4px;
  border-radius: 4px;
  background: var(--ds-border);
  transition: background 0.3s ease;
}
.sm-bars i.is-current { background: var(--azul-principal); }
.sm-bars i.is-done { background: var(--ds-emerald-500); }
.sm-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--ds-space-4);
  min-height: 0;
  padding: 20px 28px;
  overflow-y: auto;
}
.sm-step {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-4);
  animation: sm-rise 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.sm-banner {
  padding: 12px 14px;
  border: 1px solid;
  border-radius: var(--ds-radius-md);
  font-size: var(--ds-font-sm);
  line-height: 1.5;
}
.sm-banner strong { display: block; font-size: var(--ds-font-base); }
.sm-banner.is-error { background: var(--ds-danger-bg); border-color: var(--ds-danger-border); color: var(--ds-danger-text); }
.sm-banner.is-warning { background: var(--ds-warning-bg); border-color: var(--ds-warning-border); color: var(--ds-warning-text); }
.sm-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-3);
  padding: 16px 28px;
  border-top: 1px solid var(--ds-border-subtle);
}

/* ---- entrada e saída ---- */
.sm-enter-active, .sm-leave-active { transition: opacity 0.2s ease; }
.sm-enter-active .sm-modal { transition: transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1); }
.sm-enter-from, .sm-leave-to { opacity: 0; }
.sm-enter-from .sm-modal { transform: scale(0.96) translateY(8px); }

@keyframes sm-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
@keyframes sm-twinkle { 0%, 100% { opacity: 0.15; transform: scale(0.6); } 50% { opacity: 1; transform: scale(1.2); } }
@keyframes sm-settle { 0% { transform: scale(0.9); } 45% { transform: scale(1.06); } 100% { transform: scale(1); } }
@keyframes sm-draw { to { stroke-dashoffset: 0; } }
@keyframes sm-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }

@media (prefers-reduced-motion: reduce) {
  .sm-orb, .sm-spark, .sm-step, .sm-orb.is-done .sm-core, .sm-enter-active .sm-modal { animation: none !important; transition: none !important; }
  .sm-orb.is-done.is-shield .sm-core :deep(path:last-child) { animation: none !important; stroke-dashoffset: 0; }
}

/* ---- celular: sem painel lateral, modal em folha ---- */
@media (max-width: 768px) {
  .sm-overlay { align-items: flex-end; padding: 0; }
  .sm-modal { width: 100%; height: auto; max-height: 94vh; border-radius: var(--ds-radius-xl) var(--ds-radius-xl) 0 0; }
  .sm-art { display: none; }
  .sm-head, .sm-bars, .sm-body, .sm-foot { padding-left: var(--ds-space-5); padding-right: var(--ds-space-5); }
  .sm-foot { flex-wrap: wrap; }
  .sm-foot :deep(.app-button) { flex: 1; }
}
</style>
