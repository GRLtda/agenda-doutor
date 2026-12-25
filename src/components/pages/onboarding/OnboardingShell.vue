<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { MapPin, Building2 } from 'lucide-vue-next'
import { BRAND_MARK as markUrl } from '@/utils/brand'
import OnboardingStepper from '@/components/pages/onboarding/OnboardingStepper.vue'
import '@/assets/css/onboarding.css'

// Layout das etapas de criação da clínica: formulário à esquerda e, em telas
// largas, a prévia ao vivo da clínica sobre as fotos à direita. A tela de convite usa a mesma
// casca sem etapas (conteúdo no topo), com `hero` e o slot `aside`.
// Documentação: docs/onboarding-visual.md
const props = defineProps({
  steps: { type: Array, default: () => [] },
  currentStep: { type: Number, default: 1 },
  preview: { type: Object, default: () => ({}) },
  imageUrl: { type: String, required: true },
  secondImageUrl: { type: String, default: '' },
  celebrate: { type: Boolean, default: false },
  // Foto com a marca no topo, no celular (onde o painel da direita não aparece)
  hero: { type: Boolean, default: false },
  asideLabel: { type: String, default: 'Prévia da clínica' },
})

const previewName = computed(() => props.preview?.name?.trim() || 'Sua clínica')
const previewResponsible = computed(() =>
  props.preview?.responsibleName?.trim() ? `Responsável: ${props.preview.responsibleName.trim()}` : 'Responsável a definir',
)
const previewAddress = computed(() => {
  const a = props.preview?.address || {}
  const line = [a.street, a.number].filter(Boolean).join(', ')
  const city = [a.city, a.state].filter(Boolean).join(' - ')
  return [line, a.district, city].filter(Boolean).join(' · ') || 'Endereço ainda não informado'
})

// Pausa os loops de animação quando a aba fica em segundo plano.
const hidden = ref(false)
const syncVisibility = () => { hidden.value = document.visibilityState === 'hidden' }
onMounted(() => document.addEventListener('visibilitychange', syncVisibility))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', syncVisibility))

const confetti = [
  ['3%', '#0057ff', 0, 2.4], ['40%', '#10b981', 0.53, 3.1], ['77%', '#7c3aed', 0.16, 2.8], ['20%', '#f59e0b', 0.69, 2.5],
  ['57%', '#38bdf8', 0.32, 3.2], ['94%', '#ef4444', 0.85, 2.9], ['37%', '#0057ff', 0.48, 2.6], ['74%', '#10b981', 0.11, 3.3],
  ['17%', '#7c3aed', 0.64, 3.0], ['54%', '#f59e0b', 0.27, 2.7], ['91%', '#38bdf8', 0.8, 2.4], ['34%', '#ef4444', 0.43, 3.1],
]
</script>

<template>
  <div class="ob-scope ob-bg ob-shell" :class="{ 'ob-paused': hidden, 'has-hero': hero, 'is-celebrating': celebrate }">
    <div class="ob-panel">
      <div v-if="celebrate" class="ob-glow ob-glow--green" aria-hidden="true"></div>
      <div v-if="celebrate" class="ob-confetti" aria-hidden="true">
        <span v-for="(c, i) in confetti" :key="i" class="ob-conf" :style="{ left: c[0], background: c[1], animationDelay: c[2] + 's', animationDuration: c[3] + 's' }"></span>
      </div>

      <div v-if="hero" class="ob-hero">
        <img class="ob-hero-photo" :src="imageUrl" alt="" />
        <div class="ob-hero-tint"></div>
        <img :src="markUrl" alt="Agenda Doutor" class="ob-hero-mark" />
      </div>

      <header v-if="steps.length" class="ob-head">
        <div class="ob-head-in">
          <OnboardingStepper :steps="steps" :current-step="currentStep" />
        </div>
      </header>

      <div class="ob-body ob-scroll" :class="{ 'is-top': !steps.length }">
        <main class="ob-main"><slot /></main>
      </div>
    </div>

    <aside class="ob-aside" :aria-label="asideLabel">
      <div class="ob-aside-card">
        <img class="ob-slide ob-slide--a" :src="imageUrl" alt="" />
        <img v-if="secondImageUrl" class="ob-slide ob-slide--b" :src="secondImageUrl" alt="" />
        <div class="ob-aside-shade"></div>
        <img :src="markUrl" alt="Agenda Doutor" class="ob-aside-mark" />
        <div class="ob-aside-content">
          <slot name="aside">
          <span class="ob-aside-kicker">Prévia ao vivo</span>
          <div class="ob-prev">
            <div class="ob-prev-av">
              <img v-if="preview?.photoUrl" :key="preview.photoUrl" :src="preview.photoUrl" alt="" />
              <Building2 v-else :size="30" aria-hidden="true" />
            </div>
            <div class="ob-prev-t">
              <strong>{{ previewName }}</strong>
              <span>{{ previewResponsible }}</span>
              <span class="ob-prev-a"><MapPin :size="15" aria-hidden="true" />{{ previewAddress }}</span>
            </div>
          </div>
          <p class="ob-aside-quote">Falta pouco para sua rotina automatizada.</p>
          </slot>
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.ob-shell { position: relative; display: flex; height: 100vh; height: 100dvh; min-height: 560px; width: 100%; overflow: hidden; }
.ob-panel { flex: 1; min-width: 0; display: flex; flex-direction: column; position: relative; overflow: hidden; }
.ob-glow--green { height: 420px; background: radial-gradient(80% 100% at 50% 0%, rgba(16, 185, 129, 0.2) 0%, rgba(16, 185, 129, 0.07) 45%, transparent 75%); z-index: 0; }
.ob-confetti { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 3; }
.ob-head { flex: none; padding: 24px clamp(20px, 4vw, 56px) 14px; position: relative; z-index: 2; }
.ob-head-in { max-width: 620px; margin: 0 auto; }
.ob-body {
  flex: 1; min-height: 0; display: flex; padding: 8px clamp(20px, 4vw, 56px) 40px; overflow-y: auto; position: relative; z-index: 1;
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, var(--ds-black) 22px); mask-image: linear-gradient(to bottom, transparent 0, var(--ds-black) 22px);
}
.ob-body.is-top { padding-top: 48px; }
.ob-body.is-top .ob-main { margin: 0 auto; }
.ob-hero { display: none; }
.ob-main { width: 100%; max-width: 620px; margin: auto; display: flex; flex-direction: column; gap: 28px; }

.ob-aside { flex: none; width: 46%; max-width: 720px; padding: 12px; display: flex; }
.ob-aside-card { position: relative; flex: 1; border-radius: 20px; overflow: hidden; box-shadow: 0 8px 28px rgba(15, 23, 42, 0.14); background: var(--ds-slate-900); contain: paint; }
.ob-slide { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.ob-slide--b { opacity: 0; animation: ob-xfade 12s infinite; }
.ob-aside-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(8, 15, 36, 0.18) 0%, rgba(8, 15, 36, 0.1) 40%, rgba(8, 15, 36, 0.72) 100%); }
.ob-aside-mark { position: absolute; top: 40px; right: 40px; height: 34px; filter: brightness(0) invert(1); }
.ob-aside-content { position: absolute; left: 36px; right: 36px; bottom: 36px; display: flex; flex-direction: column; gap: 12px; color: var(--branco); }
.ob-aside-kicker { font-size: 12px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.85; }
.ob-prev { display: flex; align-items: center; gap: 16px; padding: 20px; border-radius: 20px; background: rgba(15, 23, 42, 0.38); border: 1px solid rgba(255, 255, 255, 0.28); }
.ob-prev-av { width: 72px; height: 72px; border-radius: 50%; background: rgba(255, 255, 255, 0.2); display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none; border: 2px solid rgba(255, 255, 255, 0.55); }
.ob-prev-av img { width: 100%; height: 100%; object-fit: cover; animation: ob-pop 0.5s cubic-bezier(0.3, 1.5, 0.5, 1) both; }
.ob-prev-t { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ob-prev-t strong { font-size: 20px; letter-spacing: -0.01em; line-height: 1.2; overflow-wrap: anywhere; }
.ob-prev-t span { font-size: 14px; opacity: 0.9; }
.ob-prev-a { display: flex; gap: 6px; align-items: flex-start; font-size: 13px !important; opacity: 0.8 !important; margin-top: 4px; }
.ob-prev-a svg { flex: none; margin-top: 1px; }
.ob-aside-quote { margin: 6px 0 0; font-size: 24px; font-weight: 600; line-height: 1.3; letter-spacing: -0.01em; }

@keyframes ob-xfade { 0%, 42% { opacity: 0; } 50%, 92% { opacity: 1; } 100% { opacity: 0; } }
@media (max-width: 900px) {
  .ob-aside { display: none; }
  /* Com foto no topo a página inteira rola e o conteúdo vira uma folha sobre a foto, como no login. */
  .has-hero { height: auto; min-height: 100vh; min-height: 100dvh; overflow: visible; }
  .has-hero .ob-panel { overflow: visible; }
  .has-hero .ob-glow--green { display: none; }
  .has-hero .ob-hero { position: relative; display: block; flex: none; height: calc(220px + env(safe-area-inset-top, 0px)); overflow: hidden; }
  .ob-hero-photo { display: block; width: 100%; height: 100%; object-fit: cover; }
  .ob-hero-tint { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0, 40, 140, 0.62) 0%, rgba(8, 15, 36, 0.22) 48%, rgba(8, 15, 36, 0.5) 100%); }
  .ob-hero-mark { position: absolute; left: 20px; top: calc(22px + env(safe-area-inset-top, 0px)); height: 28px; filter: brightness(0) invert(1); }
  .has-hero .ob-body {
    margin-top: -100px; padding: 32px 20px calc(28px + env(safe-area-inset-bottom, 0px)); overflow: visible;
    border-radius: 28px 28px 0 0; background: var(--branco); box-shadow: 0 -10px 30px rgba(15, 23, 42, 0.1);
    -webkit-mask-image: none; mask-image: none;
  }
  .has-hero.is-celebrating .ob-body { background: radial-gradient(90% 280px at 50% 0%, rgba(16, 185, 129, 0.2) 0%, transparent 100%) var(--branco); }
  .has-hero .ob-body::before { content: ''; position: absolute; top: 8px; left: 50%; width: 36px; height: 4px; margin-left: -18px; border-radius: 9999px; background: var(--ds-slate-200); }
}
@media (prefers-reduced-motion: reduce) { .ob-slide--b { display: none; } }
</style>
