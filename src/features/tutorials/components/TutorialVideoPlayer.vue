<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  ExternalLink,
  RotateCcw,
} from 'lucide-vue-next'
import { SliderRoot, SliderTrack, SliderRange, SliderThumb } from 'reka-ui'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import illustration from '@/assets/illustrations/tutorials-empty.svg?raw'
import {
  getYouTubeId,
  lessonVideoSource,
  safePlaybackUrl,
  youtubeEmbedUrl,
  youtubeWatchUrl,
} from '../videos'
import { getTutorialPlayback } from '@/api/tutorials'

const emit = defineEmits(['ended'])
const props = defineProps({
  video: { type: [String, Object], default: '' },
  title: { type: String, required: true },
})
const videoId = computed(() => getYouTubeId(props.video))
const nativeId = computed(() => {
  const id = props.video?.lessonId
  return lessonVideoSource(id, { [id]: props.video })?.provider === 'native' ? id : null
})
const available = computed(() => !!(videoId.value || nativeId.value))
const playbackUrl = ref('')
const activated = ref(false),
  loading = ref(false),
  failed = ref(false),
  slow = ref(false),
  attempt = ref(0)
const videoEl = ref(null)
const stageEl = ref(null)
const playing = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const volume = ref(1)
const muted = ref(false)
const rate = ref(1)
const fullscreen = ref(false)
const controlsVisible = ref(true)
const speedMenuOpen = ref(false)
let controlsTimer
function scheduleHide() {
  clearTimeout(controlsTimer)
  if (!playing.value || speedMenuOpen.value) return
  controlsTimer = setTimeout(() => {
    if (!speedMenuOpen.value && !stageEl.value?.querySelector('.player-controls :focus-visible')) {
      controlsVisible.value = false
    }
  }, 1800)
}
function showControls() {
  controlsVisible.value = true
  scheduleHide()
}
function onSpeedMenu(open) {
  speedMenuOpen.value = open
  if (open) {
    controlsVisible.value = true
    clearTimeout(controlsTimer)
  } else scheduleHide()
}
watch(playing, (isPlaying) => {
  if (isPlaying) scheduleHide()
  else {
    clearTimeout(controlsTimer)
    controlsVisible.value = true
  }
})
const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => ({ value, label: `${value}x` }))
const progress = computed(() => [currentTime.value])
const volumeValue = computed(() => [muted.value ? 0 : volume.value])
function syncMedia() {
  const media = videoEl.value
  if (!media) return
  currentTime.value = Number.isFinite(media.currentTime) ? media.currentTime : 0
  duration.value = Number.isFinite(media.duration) ? media.duration : 0
  playing.value = !media.paused && !media.ended
  volume.value = media.volume
  muted.value = media.muted
}
function formatTime(value) {
  const total = Math.floor(Number.isFinite(value) ? value : 0)
  const seconds = String(total % 60).padStart(2, '0')
  const minutes = Math.floor(total / 60)
  return `${minutes}:${seconds}`
}
async function togglePlayback() {
  const media = videoEl.value
  if (!media) return
  if (media.paused) {
    try {
      await media.play()
    } catch {
      slow.value = true
    }
  } else media.pause()
}
function seek(value) {
  if (videoEl.value && Number.isFinite(value[0])) videoEl.value.currentTime = value[0]
  syncMedia()
}
function setVolume(value) {
  if (!videoEl.value) return
  videoEl.value.volume = value[0]
  videoEl.value.muted = value[0] === 0
  syncMedia()
}
function toggleMute() {
  if (!videoEl.value) return
  videoEl.value.muted = !videoEl.value.muted
  syncMedia()
}
function setRate(value) {
  rate.value = value
  if (videoEl.value) videoEl.value.playbackRate = value
}
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await stageEl.value?.requestFullscreen()
  } catch {
    /* Fullscreen can be unavailable in some browsers. */
  }
}
function syncFullscreen() {
  fullscreen.value = document.fullscreenElement === stageEl.value
}
document.addEventListener('fullscreenchange', syncFullscreen)
let timer
let controller
function reset() {
  clearTimeout(timer)
  clearTimeout(controlsTimer)
  controlsVisible.value = true
  speedMenuOpen.value = false
  controller?.abort()
  playbackUrl.value = ''
  currentTime.value = 0
  duration.value = 0
  playing.value = false
  rate.value = 1
  activated.value = false
  loading.value = false
  failed.value = false
  slow.value = false
}
watch(() => [props.video, props.title], reset)
async function play() {
  if (!available.value) return
  controller?.abort()
  const request = new AbortController()
  controller = request
  playbackUrl.value = ''
  clearTimeout(timer)
  activated.value = true
  loading.value = true
  failed.value = false
  slow.value = false
  attempt.value++
  timer = setTimeout(() => {
    loading.value = false
    slow.value = true
  }, 15000)
  if (nativeId.value) {
    try {
      const result = await getTutorialPlayback(nativeId.value, request.signal)
      if (request.signal.aborted) return
      const url = safePlaybackUrl(result.url)
      if (!url) throw new Error('Invalid playback URL')
      playbackUrl.value = url
    } catch {
      if (!request.signal.aborted) error()
    }
  }
}
function onMetadata() {
  if (videoEl.value) videoEl.value.playbackRate = rate.value
  loaded()
  syncMedia()
}
function loaded() {
  clearTimeout(timer)
  loading.value = false
  slow.value = false
}
function error() {
  clearTimeout(timer)
  loading.value = false
  failed.value = true
}
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(controlsTimer)
  controller?.abort()
  document.removeEventListener('fullscreenchange', syncFullscreen)
})
</script>

<template>
  <div class="tutorial-video">
    <div
      ref="stageEl"
      class="video-stage"
      :class="{ 'has-video': activated && !failed }"
      :aria-busy="loading"
      :tabindex="nativeId && playbackUrl ? 0 : undefined"
      @pointermove="showControls"
      @pointerdown="showControls"
      @focusin="showControls"
      @keydown="showControls"
      @focusout="scheduleHide"
    >
      <AppEmptyState
        v-if="!available"
        title="Esta aula está chegando"
        text="O vídeo será disponibilizado aqui em breve. Enquanto isso, explore os outros assuntos do módulo."
      >
        <template #illustration
          ><div class="video-illustration" aria-hidden="true" v-html="illustration"
        /></template>
      </AppEmptyState>
      <div v-else-if="!activated || failed" class="video-cover">
        <div class="play-symbol" aria-hidden="true"><Play :size="28" /></div>
        <p class="cover-title">{{ failed ? 'Não foi possível abrir o vídeo' : title }}</p>
        <p>
          {{
            failed
              ? 'Confira sua conexão e tente novamente. Se continuar, fale com o suporte.'
              : 'Assista à aula sem sair do Agenda Doutor.'
          }}
        </p>
        <AppButton variant="primary" @click="play"
          ><RotateCcw v-if="failed" :size="16" aria-hidden="true" /><Play
            v-else
            :size="16"
            aria-hidden="true"
          />{{ failed ? 'Tentar novamente' : 'Assistir aula' }}</AppButton
        >
      </div>
      <template v-else>
        <div v-if="loading" class="video-skeleton" role="status" aria-label="Carregando vídeo">
          <AppSkeleton width="100%" height="100%" border-radius="0" />
        </div>
        <video
          v-if="nativeId && playbackUrl"
          :key="attempt"
          :src="playbackUrl"
          :aria-label="title"
          ref="videoEl"
          playsinline
          preload="none"
          autoplay
          referrerpolicy="no-referrer"
          @loadedmetadata="onMetadata"
          @canplay="loaded"
          @timeupdate="syncMedia"
          @durationchange="syncMedia"
          @play="syncMedia"
          @pause="syncMedia"
          @volumechange="syncMedia"
          @click="togglePlayback"
          @error="error"
          @stalled="slow = true"
          @ended="emit('ended')"
        >
          Seu navegador não conseguiu reproduzir esta aula. Tente abrir em um navegador atualizado.
        </video>
        <div
          v-if="nativeId && playbackUrl"
          class="player-controls"
          :class="{ 'is-hidden': !controlsVisible }"
        >
          <div class="controls-row">
            <button
              type="button"
              class="media-button"
              :aria-label="playing ? 'Pausar' : 'Reproduzir'"
              @click="togglePlayback"
            >
              <Pause v-if="playing" :size="20" /><Play v-else :size="20" />
            </button>
            <SliderRoot
              class="media-slider progress-slider"
              :model-value="progress"
              :max="duration || 1"
              :step="0.1"
              aria-label="Posição do vídeo"
              @update:model-value="seek"
            >
              <SliderTrack class="slider-track"><SliderRange class="slider-range" /></SliderTrack>
              <SliderThumb
                class="slider-thumb"
                aria-label="Posição do vídeo"
                :aria-valuetext="`${formatTime(currentTime)} de ${formatTime(duration)}`"
              />
            </SliderRoot>
            <span class="media-time"
              >{{ formatTime(currentTime) }} / {{ formatTime(duration) }}</span
            >
            <button
              type="button"
              class="media-button volume-button"
              :aria-label="muted ? 'Ativar som' : 'Silenciar'"
              @click="toggleMute"
            >
              <VolumeX v-if="muted || !volume" :size="19" /><Volume2 v-else :size="19" />
            </button>
            <SliderRoot
              class="media-slider volume-slider"
              :model-value="volumeValue"
              :max="1"
              :step="0.05"
              aria-label="Volume"
              @update:model-value="setVolume"
            >
              <SliderTrack class="slider-track"><SliderRange class="slider-range" /></SliderTrack
              ><SliderThumb class="slider-thumb" aria-label="Volume" />
            </SliderRoot>
            <div class="speed-select">
              <StyledSelect
                :model-value="rate"
                :options="speeds"
                overlay
                aria-label="Velocidade de reprodução"
                :dropdown-min-width="120"
                dropdown-direction="up"
                @update:model-value="setRate"
                @update:open="onSpeedMenu"
              />
            </div>
            <button
              v-if="stageEl?.requestFullscreen"
              type="button"
              class="media-button"
              :aria-label="fullscreen ? 'Sair da tela cheia' : 'Tela cheia'"
              @click="toggleFullscreen"
            >
              <Minimize v-if="fullscreen" :size="19" /><Maximize v-else :size="19" />
            </button>
          </div>
        </div>
        <iframe
          v-if="videoId"
          :key="`${videoId}-${attempt}`"
          :src="youtubeEmbedUrl(videoId)"
          :title="title"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"
          @load="loaded"
          @error="error"
        />
      </template>
    </div>
    <div v-if="available && (slow || videoId)" class="video-footer">
      <p v-if="slow" role="status">
        O vídeo está demorando para abrir. Confira sua conexão ou tente novamente.
      </p>
      <div v-if="slow || videoId">
        <AppButton v-if="slow" variant="ghost" size="sm" @click="play">Tentar novamente</AppButton>
        <a v-if="videoId" :href="youtubeWatchUrl(videoId)" target="_blank" rel="noopener noreferrer"
          >Abrir no YouTube <ExternalLink :size="13" aria-hidden="true"
        /></a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tutorial-video {
  min-width: 0;
  max-width: 100%;
}
.video-stage {
  position: relative;
  width: 100%;
  min-width: 0;
  display: grid;
  place-items: center;
  aspect-ratio: 16/9;
  min-height: 200px;
  overflow: hidden;
  background: var(--ds-surface-subtle);
  border-radius: var(--ds-radius-lg);
}
.video-stage.has-video {
  background: var(--ds-slate-900);
}
iframe,
video {
  display: block;
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  border: 0;
}
video {
  object-fit: contain;
}

.player-controls {
  position: absolute;
  z-index: 2;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 20px 12px 8px;
  color: var(--branco);
  background: linear-gradient(transparent, var(--ds-overlay));
  transition:
    opacity var(--ds-duration-base) var(--ds-ease),
    transform var(--ds-duration-base) var(--ds-ease);
}
.player-controls.is-hidden {
  opacity: 0;
  transform: translateY(100%);
  pointer-events: none;
}
.controls-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.media-button {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-sm);
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.media-button:hover,
.media-button:focus-visible {
  background: var(--ds-slate-700);
}
.media-button:focus-visible {
  outline: 2px solid var(--ds-border-focus);
}
.media-time {
  font-size: 0.8125rem;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.media-slider {
  position: relative;
  display: flex;
  align-items: center;
  height: 24px;
  touch-action: none;
  user-select: none;
  cursor: pointer;
}
.progress-slider {
  flex: 1 1 80px;
  min-width: 32px;
}
.volume-slider {
  width: 64px;
  flex-shrink: 0;
}
.slider-track {
  position: relative;
  flex: 1;
  height: 4px;
  border-radius: 99px;
  background: var(--ds-slate-500);
}
.slider-range {
  position: absolute;
  height: 100%;
  border-radius: inherit;
  background: var(--azul-principal);
}
.slider-thumb {
  display: block;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--branco);
}
.slider-thumb:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 3px;
}
.speed-select {
  width: 62px;
  flex-shrink: 0;
}
.video-stage:fullscreen {
  border-radius: 0;
  aspect-ratio: auto;
}

.video-stage :deep(.state-cell) {
  padding: 24px;
}
.video-stage :deep(.empty-state-title) {
  font-size: 1.0625rem;
  color: var(--ds-text);
  margin-top: 12px;
}
.video-stage :deep(.empty-state-text) {
  font-size: 0.875rem;
  margin-bottom: 0;
  color: var(--ds-text-muted);
}
.video-illustration {
  width: 160px;
  max-width: 100%;
  margin: auto;
  line-height: 0;
}
.video-illustration :deep(svg) {
  width: 100%;
  height: auto;
}
.video-cover {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 32px 24px;
  text-align: center;
}
.play-symbol {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  color: var(--azul-principal);
  background: var(--ds-surface-brand);
}
.video-cover p {
  margin: 0;
  max-width: 380px;
  color: var(--ds-text-muted);
  font-size: 0.875rem;
  line-height: 1.6;
}
.video-cover .cover-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--ds-text);
}
.video-footer {
  padding: 12px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--ds-text-muted);
  font-size: 0.75rem;
}
.video-footer p {
  margin: 0;
}
.video-footer > div,
.video-footer a {
  display: flex;
  align-items: center;
  gap: 8px;
}
.video-footer a {
  text-decoration: none;
  color: var(--ds-text-secondary);
  white-space: nowrap;
}
.video-footer a:hover {
  color: var(--azul-principal);
}
.video-skeleton {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}
@media (max-width: 520px) {
  .volume-slider,
  .volume-button {
    display: none;
  }
  .controls-row {
    gap: 4px;
  }
  .player-controls {
    padding: 16px 6px 6px;
  }
  .speed-select {
    width: 62px;
  }
  .video-footer {
    align-items: flex-start;
    flex-direction: column;
  }
  .video-stage :deep(.state-cell) {
    padding: 16px;
  }
  .video-illustration {
    width: 120px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .player-controls {
    transition: none;
  }
  .video-skeleton :deep(.skeleton) {
    animation: none;
  }
}
</style>
