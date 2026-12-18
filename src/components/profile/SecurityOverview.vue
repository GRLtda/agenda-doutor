<script setup>
// Topo da aba Segurança: escudo, mensagem do estado da conta e medidor de proteções ativas.
// A lógica de quais proteções contam fica na tela; aqui só a apresentação.
import { computed } from 'vue'
import { ShieldCheck, ShieldAlert } from 'lucide-vue-next'

const props = defineProps({
  active: { type: Number, required: true },
  total: { type: Number, default: 3 },
})

const complete = computed(() => props.active >= props.total)
const title = computed(() => (complete.value ? 'Sua conta está bem protegida' : 'Dá para proteger sua conta ainda mais'))
const text = computed(() =>
  complete.value
    ? 'Senha, verificação em duas etapas e chaves de acesso estão ativas. Continue de olho nos dispositivos confiáveis.'
    : 'Cada proteção ativa evita um tipo de acesso indevido. Ative as que faltam: leva poucos minutos.',
)
// Pontinhos fixos em volta do escudo (decorativos).
const dots = [[10, 24, 4], [84, 14, 3], [88, 72, 4], [14, 82, 3], [48, 2, 3], [52, 92, 3]]
</script>

<template>
  <section class="security-overview" :class="{ 'is-complete': complete }" aria-labelledby="sec-overview-title">
    <div class="so-grid" aria-hidden="true"></div>
    <div class="so-art" aria-hidden="true">
      <i v-for="(d, i) in dots" :key="i" class="so-dot" :style="{ left: `${d[0]}%`, top: `${d[1]}%`, width: `${d[2] * 2}px`, height: `${d[2] * 2}px` }"></i>
      <component :is="complete ? ShieldCheck : ShieldAlert" :size="76" :stroke-width="1.5" class="so-shield" />
    </div>
    <div class="so-text">
      <span class="so-eyebrow">Proteção da conta</span>
      <h1 id="sec-overview-title" class="so-title">{{ title }}</h1>
      <p class="so-desc">{{ text }}</p>
      <div class="so-meter" role="img" :aria-label="`${active} de ${total} proteções ativas`">
        <i v-for="n in total" :key="n" :class="{ 'is-on': n <= active }"></i>
      </div>
      <div class="so-foot">
        <strong>{{ active }} de {{ total }} proteções ativas</strong>
        <slot name="action" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.security-overview {
  position: relative;
  display: flex;
  align-items: center;
  gap: 36px;
  flex-wrap: wrap;
  overflow: hidden;
  padding: 36px 40px;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface);
}
.so-grid {
  position: absolute;
  inset: 0 -20px 0 auto;
  width: 46%;
  background-image: radial-gradient(var(--azul-principal) 1.2px, transparent 1.4px);
  background-size: 20px 20px;
  opacity: 0.13;
  -webkit-mask-image: radial-gradient(ellipse at 100% 50%, black, transparent 70%);
  mask-image: radial-gradient(ellipse at 100% 50%, black, transparent 70%);
}
.so-art {
  position: relative;
  display: grid;
  flex: none;
  place-content: center;
  width: 168px;
  height: 168px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-surface-muted);
  color: var(--ds-text-muted);
}
.is-complete .so-art { background: var(--ds-surface-brand); color: var(--azul-principal); }
.so-dot { position: absolute; border-radius: var(--ds-radius-full); background: currentColor; opacity: 0.4; }
.so-shield { position: relative; }
.so-text { position: relative; display: flex; flex: 1 1 360px; flex-direction: column; gap: 14px; min-width: 0; }
.so-eyebrow { color: var(--ds-warning-text); font-size: var(--ds-font-sm); font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.is-complete .so-eyebrow { color: var(--azul-principal); }
.so-title { margin: 0; color: var(--ds-text); font-size: 1.875rem; font-weight: 700; line-height: 1.2; }
.so-desc { margin: 0; max-width: 520px; color: var(--ds-text-secondary); font-size: var(--ds-font-md); line-height: 1.6; }
.so-meter { display: flex; gap: 6px; max-width: 360px; }
.so-meter i { flex: 1; height: 8px; border-radius: var(--ds-radius-full); background: var(--ds-border); }
.so-meter i.is-on { background: var(--azul-principal); }
.so-foot { display: flex; align-items: center; gap: var(--ds-space-4); flex-wrap: wrap; }
.so-foot strong { color: var(--ds-text); font-size: var(--ds-font-base); }
/* Celular: escudo no alto, texto centralizado, botão em largura total */
@media (max-width: 768px) {
  .security-overview { flex-direction: column; align-items: stretch; gap: 20px; padding: 24px 16px; text-align: center; }
  .so-art { align-self: center; width: 112px; height: 112px; }
  .so-art :deep(svg) { width: 56px; height: 56px; }
  .so-text { flex-basis: auto; align-items: center; gap: 12px; }
  .so-title { font-size: 1.375rem; }
  .so-meter { width: 100%; }
  .so-foot { flex-direction: column; width: 100%; gap: var(--ds-space-3); }
  .so-foot :deep(.app-button) { width: 100%; min-height: 44px; }
  .so-grid { width: 100%; inset: 0; opacity: 0.08; -webkit-mask-image: radial-gradient(ellipse at 50% 0%, black, transparent 70%); mask-image: radial-gradient(ellipse at 50% 0%, black, transparent 70%); }
}
@media (prefers-reduced-motion: reduce) { .so-dot { transition: none; } }
</style>
