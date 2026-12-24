<script setup>
// Balão de uma mensagem, por tipo. Enviadas em tom claro da marca, recebidas em superfície neutra.
// Mídia: miniatura assinada do DTO (15 min) ou URL pedida sob demanda; nada é guardado fora da memória.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Clock3, CornerUpLeft, Download, Eye, Reply, Smartphone, ExternalLink, FileText, ImageOff, List, MapPin, Phone, Play, RotateCw, Video } from 'lucide-vue-next'
import ChatAudioPlayer from './ChatAudioPlayer.vue'
import { fileSize, formatDuration, formatText, plainText, sourceLabel, statusInfo, timeHM } from '../chatFormat'
import { chatIcon } from '../chatIcons'
import { downloadMedia, mediaUrl, requestRemote } from '../chatMedia'

const props = defineProps({
  message: { type: Object, required: true },
  // Primeira de uma sequência do mesmo lado: mostra o rótulo de origem.
  first: { type: Boolean, default: true },
  canReply: { type: Boolean, default: true },
  // Quem está usando: o nome de quem enviou só aparece quando foi outra pessoa da equipe.
  meId: { type: String, default: null },
  // Chegou agora (enviada ou recebida com a conversa aberta): entra com animação de balão.
  fresh: { type: Boolean, default: false },
})
const emit = defineEmits(['reply', 'retry', 'open-media', 'jump'])

const m = computed(() => props.message)
const out = computed(() => m.value.direction === 'outbound')
const type = computed(() => m.value.type)
const media = computed(() => m.value.media || null)
const mediaState = computed(() => {
  if (m.value._preview) return 'local'
  return media.value?.status || 'stored'
})
const status = computed(() => (out.value ? statusInfo(m.value.status) : null))
const statusIcon = computed(() => (status.value ? chatIcon(status.value.icon) : null))
const mine = computed(() => !!props.meId && m.value.source === 'crm' && m.value.sentBy?.id === props.meId)
const source = computed(() => (props.first && !mine.value ? sourceLabel(m.value) : ''))
const segments = computed(() => formatText(m.value.text))
const isSticker = computed(() => type.value === 'sticker')
const isVisual = computed(() => ['image', 'video'].includes(type.value))
const thumb = computed(() => m.value._preview || media.value?.thumbnailUrl || media.value?.previewUrl || '')
// Só a miniatura borrada que veio com a mensagem: o arquivo ainda está a caminho.
const blurred = computed(() => !m.value._preview && !media.value?.thumbnailUrl && !!media.value?.previewUrl)
const failed = computed(() => m.value.status === 'failed')
const unavailable = computed(() => ['failed', 'skipped'].includes(media.value?.status))
const unavailableText = computed(() => media.value?.failureReason || 'Este arquivo não está disponível. Peça para o contato enviar de novo.')
const typeAlt = { image: 'Foto', video: 'Vídeo', sticker: 'Figurinha' }
const alt = computed(() => (m.value.text ? `${typeAlt[type.value] || 'Arquivo'}: ${m.value.text}` : `${typeAlt[type.value] || 'Arquivo'} ${out.value ? 'enviada' : 'recebida'}`))
const ratio = computed(() => {
  const w = media.value?.width
  const h = media.value?.height
  return w && h ? `${w} / ${h}` : '4 / 3'
})
const location = computed(() => (type.value === 'location' ? segments.value.find(s => s.type === 'link')?.href || '' : ''))
const docExt = computed(() => (media.value?.fileName?.split('.').pop() || '').slice(0, 4).toUpperCase())
const mediaError = ref('')
const interactive = computed(() => (type.value === 'interactive' ? m.value.interactive || null : null))
const viewOnce = computed(() => m.value.viewOnce === true)
const viewOnceLabel = computed(() => `${{ image: 'Foto', video: 'Vídeo', audio: 'Áudio', voice: 'Áudio' }[type.value] || 'Mensagem'} de visualização única`)
const emptyMessage = computed(() => !viewOnce.value && !interactive.value && !m.value.text && !media.value && !['location', 'sticker'].includes(type.value))
const isSystem = computed(() => type.value === 'system')
const optionIcon = option => (option.kind === 'url' ? ExternalLink : option.kind === 'call' ? Phone : Reply)

// Figurinha sem miniatura: pede a URL quando aparece.
const stickerUrl = ref('')
watch(mediaState, async state => {
  if (!isSticker.value || thumb.value || state !== 'stored') return
  try { stickerUrl.value = (await mediaUrl(m.value.id)).url } catch (e) { mediaError.value = e.friendly }
}, { immediate: true })

// Arquivo de conversa antiga: vem do WhatsApp e chega pelo tempo real. Foto e figurinha pedem sozinhas
// quando aparecem na tela; vídeo, áudio e documento esperam o toque.
const REMOTE_LABEL = { image: 'Carregar foto', video: 'Carregar vídeo', audio: 'Carregar áudio', voice: 'Carregar áudio', sticker: 'Carregar figurinha', document: 'Carregar documento' }
const loadingRemote = ref(false)
async function loadRemote() {
  if (loadingRemote.value) return
  loadingRemote.value = true
  mediaError.value = ''
  try { await requestRemote(m.value.id) } catch (e) { mediaError.value = e.friendly; loadingRemote.value = false }
}
const AUTO_MAX_BYTES = 10 * 1024 * 1024
const autoLoad = computed(() => mediaState.value === 'remote' && ['image', 'sticker'].includes(type.value) && (media.value?.sizeBytes || 0) <= AUTO_MAX_BYTES)
const root = ref(null)
let observer = null
onMounted(() => {
  if (!autoLoad.value || viewOnce.value || !root.value || typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return
    observer?.disconnect()
    loadRemote()
  }, { rootMargin: '300px 0px' })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())
// Já dá para mostrar algo no lugar do botão: a prévia borrada, ou o espaço da figurinha enquanto ela vem.
const waitingFile = computed(() => mediaState.value === 'pending' || (mediaState.value === 'remote' && loadingRemote.value))

const downloading = ref(false)
async function download() {
  if (downloading.value) return
  downloading.value = true
  mediaError.value = ''
  try { await downloadMedia(m.value) } catch (e) { mediaError.value = e.friendly } finally { downloading.value = false }
}

const srStatus = computed(() => {
  const who = out.value ? `Enviada${source.value ? ` por ${source.value}` : ''}` : 'Recebida'
  return `${who} às ${timeHM(m.value.sentAt)}${status.value ? `. ${status.value.label}` : ''}`
})
</script>

<template>
  <div v-if="isSystem" class="chat-msg-system" :data-id="m.id" role="status"><span>{{ m.text }}</span></div>
  <div v-else ref="root" class="chat-msg" :class="[out ? 'is-out' : 'is-in', { 'is-first': first, 'is-failed': failed, 'is-sticker': isSticker, 'is-fresh': fresh }]" :data-id="m.id">
    <div class="chat-msg__wrap">
      <div class="chat-msg__bubble" :class="{ 'is-visual': isVisual, 'is-bare': isSticker, 'has-options': interactive }">
        <span v-if="source" class="chat-msg__source">{{ source }}</span>
        <!-- Resposta citada -->
        <button v-if="m.replyTo" type="button" class="chat-msg__quote" :class="{ 'is-out': m.replyTo.direction === 'outbound' }" @click="emit('jump', m.replyTo.id)">
          <span class="chat-msg__quote-who">{{ m.replyTo.direction === 'outbound' ? 'Clínica' : 'Contato' }}</span>
          <span class="chat-msg__quote-text">{{ plainText(m.replyTo.preview) || 'Mensagem' }}</span>
        </button>

        <!-- Visualização única: o conteúdo só existe no celular -->
        <div v-if="viewOnce" class="chat-msg__phone">
          <span class="chat-msg__phone-icon"><Eye :size="18" aria-hidden="true" /></span>
          <span><strong>{{ viewOnceLabel }}</strong><small>Só abre no celular da clínica</small></span>
        </div>
        <button v-else-if="media && mediaState === 'remote' && !(isVisual && thumb) && !(loadingRemote && (isVisual || isSticker))" type="button" class="chat-msg__phone is-button" :disabled="loadingRemote" @click="loadRemote">
          <span class="chat-msg__phone-icon"><Download :size="18" aria-hidden="true" /></span>
          <span><strong>{{ loadingRemote ? 'Buscando no WhatsApp…' : REMOTE_LABEL[type] || 'Carregar arquivo' }}</strong><small v-if="media.sizeBytes">{{ fileSize(media.sizeBytes) }}</small></span>
        </button>

        <!-- Mídia baixando / indisponível -->
        <div v-else-if="media && waitingFile && !thumb" class="chat-msg__loading" :class="{ 'is-sticker': isSticker }" :style="{ aspectRatio: isVisual ? ratio : undefined }" aria-label="Arquivo carregando">
          <span class="chat-msg__shimmer" />
        </div>
        <div v-else-if="media && unavailable" class="chat-msg__unavailable">
          <ImageOff :size="18" aria-hidden="true" />
          <span>{{ unavailableText }}</span>
        </div>

        <!-- Foto / vídeo -->
        <button v-else-if="isVisual" type="button" class="chat-msg__visual" :style="{ aspectRatio: ratio }" :aria-label="`Abrir ${alt}`" @click="emit('open-media', m)">
          <img v-if="thumb" :src="thumb" :alt="alt" :class="{ 'is-blur': blurred }" loading="lazy" decoding="async" />
          <span v-else class="chat-msg__visual-ph"><component :is="type === 'video' ? Video : ImageOff" :size="28" aria-hidden="true" /></span>
          <span v-if="type === 'video' && !(blurred && waitingFile)" class="chat-msg__play"><Play :size="22" aria-hidden="true" /></span>
          <span v-if="type === 'video' && media?.durationSec" class="chat-msg__duration">{{ formatDuration(media.durationSec) }}</span>
          <span v-if="m._local && m.status === 'queued'" class="chat-msg__uploading">Enviando…</span>
          <span v-else-if="blurred && waitingFile" class="chat-msg__spin" role="status"><span class="sr-only">Carregando</span></span>
        </button>

        <!-- Figurinha -->
        <img v-else-if="isSticker" class="chat-msg__sticker" :src="thumb || stickerUrl" :alt="alt" loading="lazy" decoding="async" width="120" height="120" />

        <!-- Áudio / voz -->
        <ChatAudioPlayer
          v-else-if="type === 'audio' || type === 'voice'"
          :message-id="m._local ? '' : m.id"
          :local-url="m._preview || ''"
          :duration="media?.durationSec || 0"
          :outbound="out"
          @error="mediaError = $event"
        />

        <!-- Documento -->
        <div v-else-if="type === 'document'" class="chat-msg__doc">
          <span class="chat-msg__doc-icon"><FileText :size="20" aria-hidden="true" /><small v-if="docExt">{{ docExt }}</small></span>
          <span class="chat-msg__doc-info">
            <span class="chat-msg__doc-name">{{ media?.fileName || 'Documento' }}</span>
            <span class="chat-msg__doc-size">{{ fileSize(media?.sizeBytes) }}</span>
          </span>
          <button v-if="!m._local" type="button" class="chat-msg__icon-btn" :aria-label="`Baixar ${media?.fileName || 'documento'}`" :disabled="downloading" @click="download">
            <Download :size="18" aria-hidden="true" />
          </button>
        </div>

        <!-- Localização -->
        <a v-else-if="type === 'location'" class="chat-msg__location" :href="location || undefined" target="_blank" rel="noopener noreferrer">
          <span class="chat-msg__loc-icon"><MapPin :size="20" aria-hidden="true" /></span>
          <span><strong>Localização</strong><small>Abrir no mapa</small></span>
        </a>

        <!-- Botões ou lista enviados -->
        <p v-if="interactive" class="chat-msg__title">{{ interactive.title }}</p>

        <!-- Texto (ou legenda) -->
        <p v-if="m.text && type !== 'location'" class="chat-msg__text">
          <template v-for="(s, i) in segments" :key="i">
            <a v-if="s.type === 'link'" :href="s.href" :class="{ 'is-bold': s.bold, 'is-italic': s.italic }" target="_blank" rel="noopener noreferrer nofollow">{{ s.value }}</a>
            <code v-else-if="s.code">{{ s.value }}</code>
            <span v-else :class="{ 'is-bold': s.bold, 'is-italic': s.italic, 'is-strike': s.strike }">{{ s.value }}</span>
          </template>
        </p>
        <p v-if="interactive?.footer" class="chat-msg__footer">{{ interactive.footer }}</p>
        <div v-if="emptyMessage" class="chat-msg__phone">
          <span class="chat-msg__phone-icon"><component :is="m.waiting ? Clock3 : Smartphone" :size="18" aria-hidden="true" /></span>
          <span v-if="m.waiting"><strong>Aguardando mensagem</strong><small>Abra o WhatsApp no celular da clínica para ela chegar</small></span>
          <span v-else><strong>Mensagem para ver no celular</strong><small>O conteúdo dela não chegou aqui</small></span>
        </div>

        <span class="chat-msg__meta" :class="{ 'is-overlay': isVisual && !m.text && !unavailable && !viewOnce && (mediaState !== 'remote' || thumb) }">
          <span aria-hidden="true">{{ timeHM(m.sentAt) }}</span>
          <component :is="statusIcon" v-if="statusIcon" :size="14" class="chat-msg__status" :class="`is-${m.status}`" aria-hidden="true" />
          <span class="sr-only">{{ srStatus }}</span>
        </span>

        <!-- Botões colados no pé do balão, como no WhatsApp -->
        <ul v-if="interactive" class="chat-msg__options" :aria-label="interactive.kind === 'list' ? 'Opções da lista' : 'Botões'">
          <li v-if="interactive.kind === 'list'" class="chat-msg__option is-list"><List :size="15" aria-hidden="true" /> {{ interactive.buttonText || 'Ver opções' }}</li>
          <li v-for="(o, i) in interactive.options" :key="i" class="chat-msg__option" :class="{ 'is-row': interactive.kind === 'list' }">
            <component :is="optionIcon(o)" v-if="interactive.kind !== 'list'" :size="15" aria-hidden="true" />
            <span class="chat-msg__option-label">{{ o.label }}</span>
            <small v-if="o.description">{{ o.description }}</small>
          </li>
        </ul>
      </div>

      <div v-if="m.reactions?.length" class="chat-msg__reactions" :aria-label="`Reações: ${m.reactions.map(r => r.emoji).join(' ')}`">
        <span v-for="(r, i) in m.reactions" :key="i">{{ r.emoji }}</span>
      </div>

      <p v-if="mediaError" class="chat-msg__error" role="alert">{{ mediaError }}</p>
      <div v-if="failed" class="chat-msg__failed" role="alert">
        <span>{{ m.errorMessage || 'A mensagem não foi enviada.' }}</span>
        <button type="button" class="chat-msg__retry" @click="emit('retry', m)"><RotateCw :size="14" aria-hidden="true" /> Reenviar</button>
      </div>
    </div>
    <button v-if="canReply && !m._local" type="button" class="chat-msg__reply" aria-label="Responder esta mensagem" title="Responder" @click="emit('reply', m)">
      <CornerUpLeft :size="16" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
.chat-msg { min-width: 0; display: flex; align-items: center; gap: var(--ds-space-1); padding: 1px 0; }
.chat-msg.is-first { padding-top: var(--ds-space-2); }
.chat-msg.is-out { flex-direction: row-reverse; }
.chat-msg__wrap { display: flex; flex-direction: column; max-width: min(68%, 560px); min-width: 0; }
.is-out .chat-msg__wrap { align-items: flex-end; }
.chat-msg-system { display: flex; justify-content: center; padding: var(--ds-space-2) 0; }
.chat-msg-system span { max-width: 80%; padding: 4px var(--ds-space-3); border-radius: var(--ds-radius-pill, 999px); background: var(--ds-surface-subtle); color: var(--ds-text-muted); font-size: var(--ds-font-xs); text-align: center; overflow-wrap: anywhere; }
.chat-msg__title { margin: 0 0 2px; font-weight: 700; font-size: var(--ds-font-base); overflow-wrap: anywhere; }
.chat-msg__footer { margin: 2px 0 0; font-size: var(--ds-font-xs); color: var(--ds-chat-meta); overflow-wrap: anywhere; }
.chat-msg__options { clear: both; list-style: none; margin: 6px -9px -6px; padding: 0; min-width: 0; }
.chat-msg__option { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px; min-width: 0; min-height: 40px; padding: 6px var(--ds-space-3); border-top: 1px solid rgb(15 23 42 / 0.09); color: var(--ds-chat-accent-text); font-size: var(--ds-font-base); font-weight: 600; text-align: center; }
.chat-msg__option-label { overflow-wrap: anywhere; }
.chat-msg__option small { flex-basis: 100%; font-weight: 400; color: var(--ds-chat-meta); overflow-wrap: anywhere; }
.chat-msg__option.is-row { justify-content: flex-start; min-height: 32px; text-align: left; font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text); }
.chat-msg__source { display: block; margin-bottom: 1px; font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-chat-accent-text); }
.is-visual .chat-msg__source, .is-bare .chat-msg__source { padding: 2px 6px 4px; }
.chat-msg__bubble {
  position: relative;
  min-width: 72px;
  max-width: 100%;
  padding: 6px 9px 6px;
  border: 1px solid var(--ds-chat-in-border);
  border-radius: var(--ds-radius-sm);
  background: var(--ds-chat-in-bg);
  color: var(--ds-text);
  box-shadow: 0 1px 1px rgb(11 20 26 / 0.13);
}
.is-in.is-first .chat-msg__bubble { border-top-left-radius: 0; }
/* Rabinho do balão na primeira mensagem de cada sequência, como no WhatsApp. */
.chat-msg.is-first:not(.is-sticker) .chat-msg__bubble:not(.is-bare)::before {
  content: '';
  position: absolute;
  top: -1px;
  width: 9px;
  height: 13px;
  background: inherit;
}
.is-in.is-first .chat-msg__bubble::before { left: -8px; clip-path: polygon(100% 0, 0 0, 100% 100%); }
.is-out.is-first .chat-msg__bubble::before { right: -8px; clip-path: polygon(0 0, 100% 0, 0 100%); }
.chat-msg.is-fresh.is-out .chat-msg__bubble { animation: chat-bubble-out 0.32s var(--ds-ease-out) both; transform-origin: bottom right; }
.chat-msg.is-fresh.is-in .chat-msg__bubble { animation: chat-bubble-in 0.32s var(--ds-ease-out) both; transform-origin: bottom left; }
@keyframes chat-bubble-out { 0% { opacity: 0; transform: translate(14px, 18px) scale(0.6); } 60% { opacity: 1; transform: translate(0, -2px) scale(1.03); } 100% { opacity: 1; transform: none; } }
@keyframes chat-bubble-in { 0% { opacity: 0; transform: translate(-14px, 10px) scale(0.7); } 60% { opacity: 1; transform: translate(0, -2px) scale(1.03); } 100% { opacity: 1; transform: none; } }
.is-out .chat-msg__bubble { border-color: var(--ds-chat-out-border); background: var(--ds-chat-out-bg); }
.is-out.is-first .chat-msg__bubble { border-top-right-radius: 0; }
.is-failed .chat-msg__bubble { border-color: var(--ds-danger-border); }
.chat-msg__bubble.is-visual { padding: 4px; }
.is-visual .chat-msg__text { padding: 0 5px; }
.is-visual .chat-msg__text + .chat-msg__meta { margin-right: 5px; }
.chat-msg__bubble.has-options { min-width: min(260px, 100%); }
.chat-msg__bubble.is-bare { padding: 0; border: 0; background: transparent; box-shadow: none; }
.chat-msg__text { margin: 0; font-size: var(--ds-font-base); line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-msg__text .is-bold { font-weight: 700; }
.chat-msg__text .is-italic { font-style: italic; }
.chat-msg__text .is-strike { text-decoration: line-through; }
.chat-msg__text code { padding: 0 3px; border-radius: 4px; background: rgb(11 20 26 / 0.06); font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 0.92em; }
.chat-msg__phone { display: flex; align-items: center; gap: var(--ds-space-2); max-width: 100%; padding: 4px; border: 0; background: transparent; color: var(--ds-text); font: inherit; text-align: left; }
.chat-msg__phone.is-button { cursor: pointer; border-radius: var(--ds-radius-sm); }
.chat-msg__phone.is-button:hover:not(:disabled) { background: rgb(11 20 26 / 0.05); }
.chat-msg__phone.is-button:focus-visible { outline: 2px solid var(--ds-border-focus); }
.chat-msg__phone.is-button:disabled { cursor: default; opacity: 0.7; }
.chat-msg__phone-icon { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: var(--ds-radius-full); background: rgb(11 20 26 / 0.06); color: var(--ds-chat-accent-text); }
.chat-msg__phone strong { display: block; font-size: var(--ds-font-sm); font-weight: 600; }
.chat-msg__phone small { display: block; font-size: var(--ds-font-xs); color: var(--ds-chat-meta); }
.chat-msg__text a { color: var(--azul-principal); text-decoration: underline; }
.chat-msg__visual + .chat-msg__text, .chat-msg__doc + .chat-msg__text, .chat-msg__audio + .chat-msg__text { margin-top: var(--ds-space-2); }
/* Hora e ✓ na mesma linha do fim do texto quando cabem, como no WhatsApp. */
.chat-msg__text + .chat-msg__meta { float: right; margin: -15px 0 0 var(--ds-space-3); position: relative; top: 2px; }
.chat-msg__text:has(+ .chat-msg__meta)::after { content: ''; display: inline-block; width: 62px; height: 1px; }
.is-in .chat-msg__text:has(+ .chat-msg__meta)::after { width: 44px; }
.chat-msg__meta { display: flex; align-items: center; justify-content: flex-end; gap: 3px; margin-top: 2px; font-size: 11px; color: var(--ds-chat-meta); font-variant-numeric: tabular-nums; }
.chat-msg__meta.is-overlay {
  position: absolute;
  right: 10px;
  bottom: 10px;
  padding: 1px 6px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-chat-scrim);
  color: var(--branco);
}
.chat-msg__status.is-read { color: var(--ds-chat-read); }
.is-overlay .chat-msg__status.is-read { color: var(--branco); }
.chat-msg__status.is-failed { color: var(--ds-text-danger); }
.chat-msg__quote {
  display: flex;
  flex-direction: column;
  width: 100%;
  margin-bottom: var(--ds-space-2);
  padding: 6px var(--ds-space-2);
  border: 0;
  border-left: 3px solid var(--ds-border-control-hover);
  border-radius: var(--ds-radius-xs);
  background: rgb(11 20 26 / 0.06);
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.chat-msg__quote.is-out { border-left-color: var(--ds-chat-accent); }
.chat-msg__quote-who { font-size: 11px; font-weight: 700; color: var(--ds-text-secondary); }
.chat-msg__quote-text { font-size: var(--ds-font-sm); color: var(--ds-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-msg__visual {
  position: relative;
  display: block;
  width: 280px;
  max-width: 100%;
  max-height: 360px;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-muted);
  cursor: zoom-in;
}
.chat-msg__visual img { width: 100%; height: 100%; object-fit: cover; display: block; }
.chat-msg__visual img.is-blur { filter: blur(5px); transform: scale(1.06); }
.chat-msg__spin { position: absolute; top: calc(50% - 15px); left: calc(50% - 15px); width: 30px; height: 30px; border: 3px solid rgb(255 255 255 / 0.4); border-top-color: var(--branco); border-radius: 50%; animation: chat-msg-spin 0.9s linear infinite; }
@keyframes chat-msg-spin { to { transform: rotate(360deg); } }
.chat-msg__visual-ph { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; color: var(--ds-text-subtle); }
.chat-msg__play {
  position: absolute;
  inset: 50% auto auto 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-chat-scrim);
  color: var(--branco);
}
.chat-msg__duration, .chat-msg__uploading {
  position: absolute;
  left: 10px;
  bottom: 10px;
  padding: 1px 6px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-chat-scrim);
  color: var(--branco);
  font-size: 11px;
}
.chat-msg__loading { position: relative; width: 240px; max-width: 100%; min-height: 56px; overflow: hidden; border-radius: var(--ds-radius-md); background: var(--ds-surface-muted); }
.chat-msg__loading.is-sticker { width: 120px; height: 120px; }
.chat-msg__shimmer { position: absolute; inset: 0; background: linear-gradient(90deg, transparent, var(--ds-surface), transparent); animation: chat-shimmer 1.4s infinite; }
@keyframes chat-shimmer { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
.chat-msg__unavailable { display: flex; align-items: flex-start; gap: var(--ds-space-2); max-width: 280px; padding: var(--ds-space-2); border-radius: var(--ds-radius-sm); background: var(--ds-warning-bg); color: var(--ds-warning-text); font-size: var(--ds-font-sm); }
.chat-msg__sticker { display: block; width: 120px; height: 120px; object-fit: contain; }
.chat-msg__doc { display: flex; align-items: center; gap: var(--ds-space-3); width: 280px; max-width: 100%; padding: var(--ds-space-2); border-radius: var(--ds-radius-sm); background: var(--ds-surface-muted); }
.chat-msg__doc-icon { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; width: 40px; height: 44px; border-radius: var(--ds-radius-xs); background: var(--ds-surface); color: var(--azul-principal); }
.chat-msg__doc-icon small { font-size: 8px; font-weight: 800; }
.chat-msg__doc-info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.chat-msg__doc-name { font-size: var(--ds-font-sm); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-msg__doc-size { font-size: 11px; color: var(--ds-chat-meta); }
.chat-msg__icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-secondary); cursor: pointer; }
.chat-msg__icon-btn:hover { background: var(--ds-surface); }
.chat-msg__location { display: flex; align-items: center; gap: var(--ds-space-3); width: 240px; max-width: 100%; padding: var(--ds-space-2); border-radius: var(--ds-radius-sm); background: var(--ds-surface-muted); color: var(--ds-text); text-decoration: none; }
.chat-msg__location strong { display: block; font-size: var(--ds-font-sm); }
.chat-msg__location small { font-size: 11px; color: var(--azul-principal); }
.chat-msg__loc-icon { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: var(--ds-radius-full); background: var(--ds-danger-bg); color: var(--ds-danger-text); }
.chat-msg__reactions { display: flex; gap: 2px; margin: -6px var(--ds-space-2) 0; padding: 1px 6px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-full); background: var(--ds-surface); font-size: 13px; position: relative; z-index: 1; width: fit-content; }
.chat-msg__failed { max-width: 100%; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--ds-space-2); margin-top: 4px; font-size: var(--ds-font-xs); color: var(--ds-text-danger); text-align: right; }
.chat-msg__retry { display: inline-flex; align-items: center; gap: 4px; padding: 2px var(--ds-space-2); border: 1px solid var(--ds-danger-border); border-radius: var(--ds-radius-full); background: var(--ds-surface); color: var(--ds-danger-text); font: inherit; font-weight: 600; cursor: pointer; }
.chat-msg__error { margin: 4px var(--ds-space-2) 0; font-size: var(--ds-font-xs); color: var(--ds-text-danger); }
.chat-msg__reply {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--ds-radius-full);
  background: transparent;
  color: var(--ds-text-muted);
  opacity: 0;
  cursor: pointer;
  transition: opacity var(--ds-duration-fast) var(--ds-ease);
}
.chat-msg:hover .chat-msg__reply, .chat-msg__reply:focus-visible { opacity: 1; }
.chat-msg__reply:hover { background: var(--ds-surface); }
@media (hover: none) { .chat-msg__reply { display: none; } }
@media (prefers-reduced-motion: reduce) { .chat-msg__shimmer, .chat-msg.is-fresh .chat-msg__bubble { animation: none; } }
@media (max-width: 768px) { .chat-msg__wrap { max-width: 85%; } }
</style>
