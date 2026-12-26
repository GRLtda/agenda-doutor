<script>
// Só um áudio toca por vez em toda a tela.
let playing = null
</script>

<script setup>
// Player de áudio e voz: onda, progresso, velocidade 1x/1.5x/2x. A URL assinada só é pedida no play.
import { computed, onBeforeUnmount, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import { formatDuration } from '../chatFormat'
import { mediaUrl } from '../chatMedia'

const props = defineProps({
  messageId: { type: String, default: '' },
  localUrl: { type: String, default: '' },
  duration: { type: Number, default: 0 },
  outbound: { type: Boolean, default: false },
})
const emit = defineEmits(['error'])

const audio = ref(null)
const state = ref('idle') // idle | loading | playing | paused
const current = ref(0)
const total = ref(props.duration || 0)
const speeds = [1, 1.5, 2]
const speed = ref(1)

// Onda fixa por mensagem (sem decodificar o áudio: rápido e sem baixar nada).
const bars = computed(() => {
  let seed = 0
  for (const ch of props.messageId || props.localUrl || 'a') seed = (seed * 31 + ch.charCodeAt(0)) >>> 0
  return Array.from({ length: 32 }, () => {
    seed = (seed * 1103515245 + 12345) >>> 0
    return 25 + (seed % 75)
  })
})
const progress = computed(() => (total.value ? Math.min(1, current.value / total.value) : 0))
const label = computed(() => (state.value === 'playing' ? 'Pausar áudio' : 'Ouvir áudio'))

async function toggle() {
  if (state.value === 'playing') return audio.value?.pause()
  if (!audio.value) {
    state.value = 'loading'
    try {
      const src = props.localUrl || (await mediaUrl(props.messageId)).url
      const el = new Audio(src)
      el.preload = 'auto'
      el.playbackRate = speed.value
      el.addEventListener('timeupdate', () => { current.value = el.currentTime })
      el.addEventListener('loadedmetadata', () => { if (Number.isFinite(el.duration)) total.value = el.duration })
      el.addEventListener('play', () => { state.value = 'playing' })
      el.addEventListener('pause', () => { if (state.value !== 'loading') state.value = 'paused' })
      el.addEventListener('ended', () => { state.value = 'paused'; current.value = 0 })
      el.addEventListener('error', () => { state.value = 'idle'; audio.value = null; emit('error', 'Não conseguimos tocar este áudio. Tente de novo em instantes.') })
      audio.value = el
    } catch (error) {
      state.value = 'idle'
      emit('error', error.friendly || 'Não conseguimos tocar este áudio.')
      return
    }
  }
  if (playing && playing !== audio.value) playing.pause()
  playing = audio.value
  try { await audio.value.play() } catch { state.value = 'paused' }
}

function seek(event) {
  if (!audio.value || !total.value) return
  const rect = event.currentTarget.getBoundingClientRect()
  audio.value.currentTime = ((event.clientX - rect.left) / rect.width) * total.value
}
function onSeekKey(event) {
  if (!audio.value || !total.value) return
  const step = event.key === 'ArrowRight' ? 5 : event.key === 'ArrowLeft' ? -5 : 0
  if (!step) return
  event.preventDefault()
  audio.value.currentTime = Math.max(0, Math.min(total.value, audio.value.currentTime + step))
}
function cycleSpeed() {
  speed.value = speeds[(speeds.indexOf(speed.value) + 1) % speeds.length]
  if (audio.value) audio.value.playbackRate = speed.value
}

onBeforeUnmount(() => {
  if (audio.value) {
    audio.value.pause()
    audio.value.src = ''
    if (playing === audio.value) playing = null
  }
})
</script>

<template>
  <div class="chat-audio" :class="{ 'is-out': outbound }">
    <button type="button" class="chat-audio__play" :aria-label="label" @click="toggle">
      <span v-if="state === 'loading'" class="chat-audio__spin" aria-hidden="true" />
      <AnimatedIcon v-else :name="state === 'playing' ? 'pause' : 'play'" :size="18" />
    </button>
    <div
      class="chat-audio__wave"
      role="slider"
      tabindex="0"
      aria-label="Posição do áudio"
      :aria-valuemin="0"
      :aria-valuemax="Math.round(total)"
      :aria-valuenow="Math.round(current)"
      :aria-valuetext="`${formatDuration(current)} de ${formatDuration(total)}`"
      @click="seek"
      @keydown="onSeekKey"
    >
      <span
        v-for="(h, i) in bars"
        :key="i"
        class="chat-audio__bar"
        :class="{ 'is-played': i / bars.length < progress }"
        :style="{ height: `${h}%` }"
      />
    </div>
    <span class="chat-audio__time">{{ formatDuration(state === 'idle' ? total : current || total) }}</span>
    <button type="button" class="chat-audio__speed" :aria-label="`Velocidade ${speed}x. Trocar velocidade`" @click="cycleSpeed">{{ speed }}x</button>
  </div>
</template>

<style scoped>
.chat-audio { display: flex; align-items: center; gap: var(--ds-space-2); width: 260px; max-width: 100%; min-width: 0; }
.chat-audio__play {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: var(--ds-radius-full);
  background: var(--azul-principal);
  color: var(--branco);
  cursor: pointer;
}
.chat-audio__play:focus-visible, .chat-audio__wave:focus-visible, .chat-audio__speed:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.chat-audio__spin { width: 16px; height: 16px; border: 2px solid color-mix(in srgb, var(--branco) 40%, transparent); border-top-color: var(--branco); border-radius: 50%; animation: chat-spin 0.9s linear infinite; }
@keyframes chat-spin { to { transform: rotate(360deg); } }
.chat-audio__wave { flex: 1; min-width: 0; overflow: hidden; display: flex; align-items: center; gap: 2px; height: 28px; cursor: pointer; border-radius: var(--ds-radius-xs); }
.chat-audio__bar { flex: 1; min-width: 0; border-radius: 2px; background: var(--ds-border-control-hover); transition: background-color var(--ds-duration-fast) linear; }
.chat-audio__bar.is-played { background: var(--azul-principal); }
.chat-audio__time { flex-shrink: 0; min-width: 34px; font-size: var(--ds-font-xs); color: var(--ds-chat-meta); font-variant-numeric: tabular-nums; }
.chat-audio__speed {
  flex-shrink: 0;
  min-width: 36px;
  height: 22px;
  padding: 0 6px;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-full);
  background: var(--ds-surface);
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-xs);
  font-weight: 700;
  cursor: pointer;
}
@media (prefers-reduced-motion: reduce) { .chat-audio__spin { animation: none; } }
</style>
