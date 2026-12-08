<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Play, ExternalLink, RotateCcw } from 'lucide-vue-next'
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
let timer
let controller
function reset() {
  clearTimeout(timer)
  controller?.abort()
  playbackUrl.value = ''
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
  controller?.abort()
})
</script>

<template>
  <div class="tutorial-video">
    <div class="video-stage" :class="{ 'has-video': activated && !failed }" :aria-busy="loading">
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
          controls
          playsinline
          preload="none"
          autoplay
          referrerpolicy="no-referrer"
          @loadedmetadata="loaded"
          @canplay="loaded"
          @error="error"
          @stalled="slow = true"
          @ended="emit('ended')"
        >
          Seu navegador não conseguiu reproduzir esta aula. Tente abrir em um navegador atualizado.
        </video>
        <iframe
          v-else-if="videoId"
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
    <div v-if="available" class="video-footer">
      <p v-if="slow" role="status">
        O vídeo está demorando para abrir. Confira sua conexão ou tente novamente.
      </p>
      <span v-else>{{
        nativeId ? 'Ao terminar o vídeo, a aula é marcada como assistida.' : 'Reprodução pelo YouTube.'
      }}</span>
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
  border-bottom: 1px solid var(--ds-border-subtle);
}
.video-stage.has-video {
  background: #0f172a;
}
.video-stage:not(.has-video) {
  aspect-ratio: auto;
  min-height: 280px;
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
  .video-skeleton :deep(.skeleton) {
    animation: none;
  }
}
</style>
