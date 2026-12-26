<script setup>
// Galeria da conversa: fotos e vídeos em tela cheia. Arrasta para o lado, setas do teclado ou miniaturas.
// Só a mídia da vez e as vizinhas baixam o original; as outras mostram a miniatura.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import { dayLabel, plainText, timeHM } from '../chatFormat'
import { downloadMedia, mediaUrl, requestRemote } from '../chatMedia'

const props = defineProps({
  items: { type: Array, required: true }, // mensagens com foto ou vídeo, da mais antiga para a mais nova
  startId: { type: String, required: true },
  contactName: { type: String, default: 'Contato' },
  hasOlder: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'older'])

const dialog = ref(null)
const track = ref(null)
const strip = ref(null)
const currentId = ref(props.startId)
const urls = ref({}) // { [id]: url }
const errors = ref({})
let previousFocus = null

const index = computed(() => Math.max(0, props.items.findIndex(m => m.id === currentId.value)))
const current = computed(() => props.items[index.value] || null)
const poster = m => m._preview || m.media?.thumbnailUrl || m.media?.previewUrl || ''
const source = m => m._preview || urls.value[m.id] || ''
const label = m => `${m.type === 'video' ? 'Vídeo' : 'Foto'} ${m.direction === 'outbound' ? 'da clínica' : `de ${props.contactName}`}`

async function load(m) {
  if (!m || source(m)) return
  if (errors.value[m.id]) errors.value = { ...errors.value, [m.id]: '' }
  try {
    if (m.media?.status === 'remote') { await requestRemote(m.id); return } // chega pelo tempo real
    if (m.media?.status !== 'stored') return
    const { url } = await mediaUrl(m.id)
    urls.value = { ...urls.value, [m.id]: url }
  } catch (error) {
    errors.value = { ...errors.value, [m.id]: error.friendly || 'Não conseguimos abrir este arquivo agora. Tente de novo em instantes.' }
  }
}
const near = computed(() => [index.value, index.value + 1, index.value - 1].map(i => props.items[i]).filter(Boolean))
watch(() => near.value.map(m => `${m.id}:${m.media?.status}`).join(), () => near.value.forEach(load), { immediate: true })

function scrollToIndex(i, smooth) {
  const el = track.value
  if (!el) return
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollTo?.({ left: i * el.clientWidth, behavior: smooth && !calm ? 'smooth' : 'instant' })
}
function go(i) {
  if (i < 0 || i >= props.items.length) return
  currentId.value = props.items[i].id
  // Longe demais: vai direto, sem passar por todas.
  const at = track.value ? Math.round(track.value.scrollLeft / (track.value.clientWidth || 1)) : i
  scrollToIndex(i, Math.abs(at - i) <= 1)
}
let scrollTimer = null
function onScroll() {
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => {
    const el = track.value
    const m = el && props.items[Math.round(el.scrollLeft / (el.clientWidth || 1))]
    if (m) currentId.value = m.id
  }, 60)
}
const settle = () => { clearTimeout(scrollTimer); scrollToIndex(index.value, false) }

// Entraram mídias mais antigas no começo (ou a conversa mudou): continua na mesma foto.
watch(() => props.items.map(m => m.id).join(), () => {
  if (!props.items.length) { emit('close'); return }
  settle()
}, { flush: 'post' })
watch(currentId, async () => {
  track.value?.querySelectorAll('video').forEach(video => video.pause())
  if (index.value <= 1 && props.hasOlder) emit('older')
  await nextTick()
  strip.value?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
}, { immediate: true })

function onKey(event) {
  if (event.key === 'ArrowLeft') { event.preventDefault(); go(index.value - 1) }
  if (event.key === 'ArrowRight') { event.preventDefault(); go(index.value + 1) }
}
const downloading = ref(false)
async function download() {
  const m = current.value
  if (!m || downloading.value) return
  downloading.value = true
  try { await downloadMedia(m) } catch (error) { errors.value = { ...errors.value, [m.id]: error.friendly } } finally { downloading.value = false }
}

onMounted(() => {
  previousFocus = document.activeElement
  dialog.value?.showModal?.()
  dialog.value?.focus?.() // o foco no primeiro botão desenharia um contorno sem motivo
  settle()
  window.addEventListener('resize', settle)
})
onBeforeUnmount(() => {
  clearTimeout(scrollTimer)
  window.removeEventListener('resize', settle)
  dialog.value?.close?.()
  previousFocus?.focus?.()
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="chat-viewer" tabindex="-1" aria-label="Fotos e vídeos da conversa" @cancel.prevent="emit('close')" @keydown="onKey">
      <header class="chat-viewer__head">
        <div class="chat-viewer__who" aria-live="polite">
          <strong>{{ current ? label(current) : '' }}</strong>
          <small v-if="current">{{ dayLabel(current.sentAt) }}, {{ timeHM(current.sentAt) }} · {{ index + 1 }} de {{ items.length }}</small>
        </div>
        <button v-if="current && !current._local" type="button" class="chat-viewer__btn" aria-label="Baixar arquivo" :disabled="downloading || current.media?.status !== 'stored'" @click="download"><AnimatedIcon name="download" :size="20" /></button>
        <button type="button" class="chat-viewer__btn" aria-label="Fechar" @click="emit('close')"><AnimatedIcon name="cancel" :size="22" /></button>
      </header>

      <div class="chat-viewer__stage">
        <div ref="track" class="chat-viewer__track" @scroll.passive="onScroll">
          <div v-for="(m, i) in items" :key="m.id" class="chat-viewer__slide" :aria-hidden="i !== index" @click.self="emit('close')">
            <template v-if="Math.abs(i - index) <= 2">
              <video v-if="m.type === 'video' && source(m)" :src="source(m)" :poster="poster(m) || undefined" controls playsinline preload="metadata" />
              <img v-else-if="source(m) || poster(m)" :src="source(m) || poster(m)" :alt="m.text || label(m)" :class="{ 'is-blur': !source(m) }" draggable="false" />
              <p v-if="errors[m.id]" class="chat-viewer__note" role="alert">{{ errors[m.id] }}</p>
              <span v-else-if="!source(m)" class="chat-viewer__spin" role="status"><span class="sr-only">Carregando</span></span>
            </template>
          </div>
        </div>
        <button v-if="index > 0" type="button" class="chat-viewer__nav is-prev" aria-label="Anterior" @click="go(index - 1)"><AnimatedIcon name="next" class="chat-viewer__flip" :size="26" /></button>
        <button v-if="index < items.length - 1" type="button" class="chat-viewer__nav is-next" aria-label="Próxima" @click="go(index + 1)"><AnimatedIcon name="next" :size="26" /></button>
      </div>

      <p v-if="current?.text" class="chat-viewer__caption">{{ plainText(current.text) }}</p>
      <div v-if="items.length > 1" ref="strip" class="chat-viewer__strip">
        <button v-for="(m, i) in items" :key="m.id" type="button" class="chat-viewer__thumb" :aria-label="`${label(m)}, ${i + 1} de ${items.length}`" :aria-current="i === index" @click="go(i)">
          <img v-if="poster(m)" :src="poster(m)" alt="" loading="lazy" decoding="async" />
          <AnimatedIcon v-if="m.type === 'video'" name="play" :size="16" />
        </button>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.chat-viewer { width: 100vw; max-width: none; height: 100dvh; max-height: none; margin: 0; padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px); border: 0; background: var(--ds-slate-900); color: var(--branco); overflow: hidden; }
.chat-viewer[open] { display: flex; flex-direction: column; animation: chat-viewer-in var(--ds-duration-base) var(--ds-ease-out); }
.chat-viewer:focus { outline: none; }
.chat-viewer::backdrop { background: var(--ds-slate-900); }
@keyframes chat-viewer-in { from { opacity: 0; } to { opacity: 1; } }
.chat-viewer__head { display: flex; align-items: center; gap: var(--ds-space-1); padding: var(--ds-space-2) var(--ds-space-2) var(--ds-space-2) var(--ds-space-4); }
.chat-viewer__who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.chat-viewer__who strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-base); }
.chat-viewer__who small { font-size: var(--ds-font-xs); color: var(--ds-slate-300); font-variant-numeric: tabular-nums; }
.chat-viewer__btn, .chat-viewer__nav { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; flex-shrink: 0; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: inherit; cursor: pointer; }
.chat-viewer__btn:hover:not(:disabled) { background: rgb(255 255 255 / 0.12); }
.chat-viewer__btn:disabled { opacity: 0.4; cursor: default; }
.chat-viewer button:focus-visible { outline: 2px solid var(--branco); outline-offset: -2px; }
.chat-viewer__stage { position: relative; flex: 1; min-height: 0; }
.chat-viewer__track { display: flex; height: 100%; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; overscroll-behavior: contain; scrollbar-width: none; }
.chat-viewer__track::-webkit-scrollbar, .chat-viewer__strip::-webkit-scrollbar { display: none; }
.chat-viewer__slide { position: relative; flex: 0 0 100%; display: flex; align-items: center; justify-content: center; min-width: 0; height: 100%; scroll-snap-align: center; scroll-snap-stop: always; }
.chat-viewer__slide img, .chat-viewer__slide video { max-width: 100%; max-height: 100%; object-fit: contain; user-select: none; }
.chat-viewer__slide img.is-blur { width: 100%; height: 100%; filter: blur(6px); opacity: 0.75; }
.chat-viewer__spin { position: absolute; width: 36px; height: 36px; border: 3px solid rgb(255 255 255 / 0.3); border-top-color: var(--branco); border-radius: 50%; animation: chat-viewer-spin 0.9s linear infinite; }
@keyframes chat-viewer-spin { to { transform: rotate(360deg); } }
.chat-viewer__note { position: absolute; max-width: min(320px, 80%); margin: 0; padding: var(--ds-space-3); border-radius: var(--ds-radius-md); background: var(--ds-chat-scrim); font-size: var(--ds-font-sm); text-align: center; }
.chat-viewer__nav { position: absolute; top: calc(50% - 22px); background: var(--ds-chat-scrim); }
.chat-viewer__flip { transform: scaleX(-1); }
.chat-viewer__nav.is-prev { left: var(--ds-space-3); }
.chat-viewer__nav.is-next { right: var(--ds-space-3); }
.chat-viewer__caption { max-height: 22dvh; margin: 0; padding: var(--ds-space-3) var(--ds-space-4); overflow-y: auto; font-size: var(--ds-font-base); text-align: center; white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-viewer__strip { display: flex; gap: 6px; padding: var(--ds-space-2) var(--ds-space-3); overflow-x: auto; scrollbar-width: none; }
.chat-viewer__thumb { position: relative; flex: 0 0 52px; height: 52px; display: flex; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: var(--ds-radius-sm); overflow: hidden; background: var(--ds-slate-700); color: var(--branco); opacity: 0.55; cursor: pointer; transition: opacity var(--ds-duration-fast) ease; }
.chat-viewer__thumb:first-child { margin-left: auto; }
.chat-viewer__thumb:last-child { margin-right: auto; }
.chat-viewer__thumb[aria-current='true'] { opacity: 1; box-shadow: inset 0 0 0 2px var(--branco); }
.chat-viewer__thumb[aria-current='true'] img { padding: 2px; border-radius: var(--ds-radius-sm); }
.chat-viewer__thumb img { position: absolute; inset: 0; z-index: 0; width: 100%; height: 100%; object-fit: cover; }
.chat-viewer__thumb svg { position: relative; z-index: 1; }
@media (hover: none) { .chat-viewer__nav { display: none; } }
@media (prefers-reduced-motion: reduce) { .chat-viewer[open] { animation: none; } .chat-viewer__spin { animation-duration: 2.4s; } }
</style>
