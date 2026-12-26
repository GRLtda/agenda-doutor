<script setup>
// Copia um link e mostra que copiou: a prancheta encolhe, o check se desenha e o texto troca deslizando.
// Animação adaptada do "Copy Button" do UI Moments (guanmo-ai, licença MIT).
import { onUnmounted, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import { useToast } from '@/lib/toast'
const props = defineProps({ link: { type: String, required: true }, size: { type: String, default: 'sm' } })
const toast = useToast()
const isDone = ref(false)
let timer
async function copy() {
  clearTimeout(timer)
  try {
    await navigator.clipboard.writeText(props.link)
    isDone.value = true
    timer = setTimeout(() => { isDone.value = false }, 2000)
  } catch { toast.error('O link não foi copiado. Tente de novo.') }
}
onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <AppButton class="copy-link" :class="{ 'is-done': isDone }" :size="size" variant="outline" aria-label="Copiar link" @click="copy">
    <span class="copy-icon" aria-hidden="true">
      <AnimatedIcon class="sheets" name="copy" :size="16" />
      <svg class="check" viewBox="0 0 24 24"><path d="M5 14L8.5 17.5L19 6.5" /></svg>
    </span>
    <span class="swap" aria-hidden="true"><span>Copiar link</span><span>Copiado!</span></span>
    <span class="status" role="status">{{ isDone ? 'Link copiado' : '' }}</span>
  </AppButton>
</template>

<style scoped>
.copy-link { transition: color .25s ease, border-color .25s ease, background-color .25s ease, scale .15s ease; }
.copy-link:active { scale: .96; }
.copy-link.is-done, .copy-link.is-done:hover { border-color: color-mix(in srgb, var(--ds-emerald-500) 45%, transparent); background: var(--ds-emerald-50); color: var(--ds-emerald-600); }
.is-done { animation: copied .4s var(--ds-ease-spring); }
@keyframes copied { 40% { scale: 1.05; } }
.copy-icon { display: grid; width: 16px; height: 16px; }
.copy-icon > * { grid-area: 1 / 1; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; transition: scale .35s var(--ds-ease-spring), opacity .2s; }
.check { stroke-width: 2; stroke-dasharray: 22; stroke-dashoffset: 22; transition: stroke-dashoffset .35s var(--ds-ease) .1s; }
.is-done .sheets { scale: .4; opacity: 0; }
.is-done .check { stroke-dashoffset: 0; }
/* Os dois textos ficam no mesmo lugar: a largura não muda e o botão não pula. */
.swap { display: grid; overflow: hidden; }
.swap > span { grid-area: 1 / 1; text-align: center; transition: translate .35s var(--ds-ease-out), opacity .2s; }
.swap > span:last-child, .is-done .swap > span:first-child { opacity: 0; }
.swap > span:last-child { translate: 0 100%; }
.is-done .swap > span:first-child { translate: 0 -100%; }
.is-done .swap > span:last-child { translate: 0 0; opacity: 1; }
.status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (prefers-reduced-motion: reduce) { .copy-link, .is-done, .copy-icon > *, .check, .swap > span { animation: none; transition: none; } }
</style>
