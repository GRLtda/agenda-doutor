<script>
// Rascunhos por conversa, só em memória (somem ao recarregar a página).
const drafts = new Map()
const EMOJIS = ['😀', '😊', '😉', '😍', '🥰', '😘', '🙂', '🤗', '🤩', '😂', '😅', '😎', '🤔', '😢', '😮', '🙏', '👍', '👏', '👋', '💪', '✌️', '🤝', '👌', '❤️', '💙', '💚', '✨', '🌟', '🎉', '🎂', '🌸', '🌷', '💐', '☀️', '📅', '⏰', '📍', '📞', '✅', '❗']
</script>

<script setup>
// Barra de digitação: texto que cresce até 6 linhas, respostas rápidas ("/"), emoji, anexos com prévia
// e legenda, gravação de voz (clique ou segurar; arrastar para a esquerda cancela) e estados bloqueados.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  FileText, Image as ImageIcon, Lock, Mic, Plus, Send, Smile, Sticker, Trash2, X, Zap, CornerUpLeft, ListChecks,
} from 'lucide-vue-next'
import AppTextarea from '@/components/global/AppTextarea.vue'
import AppButton from '@/components/global/AppButton.vue'
import { capitalizeSentences, fileSize, formatDuration, kindFromFile, validateAttachment, MEDIA_LIMITS } from '../chatFormat'
import { useMedia } from '../useMedia'

const props = defineProps({
  conversationId: { type: String, required: true },
  // { kind: 'other'|'blocked'|'readonly'|'disconnected', name? } quando não dá para enviar.
  lock: { type: Object, default: null },
  canTakeOver: { type: Boolean, default: false },
  takingOver: { type: Boolean, default: false },
  replyTo: { type: Object, default: null },
  quickReplies: { type: Array, default: () => [] },
  compact: { type: Boolean, default: false },
  // Botões e listas só no modo equipe: o WhatsApp Web comum não tem e nem todo aparelho os mostra.
  teamMode: { type: Boolean, default: false },
})
const phone = useMedia('(max-width: 768px)')
const small = computed(() => props.compact || phone.value)
const emit = defineEmits(['send-text', 'send-media', 'typing', 'cancel-reply', 'take-over', 'need-quick-replies', 'open-interactive'])

const text = ref(drafts.get(props.conversationId) || '')
const field = ref(null)
watch(() => props.conversationId, (id, old) => {
  drafts.set(old, text.value)
  text.value = drafts.get(id) || ''
  attachment.value = null
  stopRecording(true)
})
// Primeira letra e começo de cada frase em maiúscula enquanto digita, como no teclado do celular.
// Só age ao acrescentar texto, para nunca brigar com quem apaga; respostas rápidas ("/") ficam como estão.
watch(text, (value, old) => {
  if (value.length <= (old || '').length || value.startsWith('/')) return
  const fixed = capitalizeSentences(value)
  if (fixed === value) return
  const el = field.value?.el
  const at = el && typeof el.selectionStart === 'number' ? [el.selectionStart, el.selectionEnd] : null
  text.value = fixed
  if (at) nextTick(() => el.setSelectionRange(at[0], at[1]))
})
watch(text, value => {
  drafts.set(props.conversationId, value)
  if (value.trim()) emit('typing')
})
watch(() => props.replyTo, v => { if (v) nextTick(() => field.value?.focus()) })

// --- Respostas rápidas ---
const quickOpen = computed(() => text.value.startsWith('/') && !text.value.includes('\n'))
const quickIndex = ref(0)
const quickMatches = computed(() => {
  if (!quickOpen.value) return []
  const term = text.value.slice(1).toLowerCase()
  return props.quickReplies
    .filter(r => r.shortcut.toLowerCase().includes(term) || r.title.toLowerCase().includes(term))
    .slice(0, 8)
})
watch(quickOpen, open => { if (open) { quickIndex.value = 0; emit('need-quick-replies') } })
function pickQuick(reply) {
  text.value = reply.text
  nextTick(() => field.value?.focus())
}

// --- Emoji ---
const emojiOpen = ref(false)
function addEmoji(emoji) {
  const el = field.value?.el
  if (el && typeof el.selectionStart === 'number') {
    const start = el.selectionStart
    text.value = text.value.slice(0, start) + emoji + text.value.slice(el.selectionEnd)
    nextTick(() => { el.focus(); el.setSelectionRange(start + emoji.length, start + emoji.length) })
  } else text.value += emoji
}

// --- Anexos ---
const attachOpen = ref(false)
const fileInput = ref(null)
const attachKind = ref('auto')
const accepts = { media: 'image/*,video/*', document: '', sticker: 'image/webp,image/png' }
const attachment = ref(null) // { file, url, kind, error, caption }
function chooseFile(kind) {
  attachOpen.value = false
  attachKind.value = kind === 'sticker' ? 'sticker' : kind === 'document' ? 'document' : 'auto'
  fileInput.value.accept = accepts[kind]
  fileInput.value.value = ''
  fileInput.value.click()
}
function onFile(event) {
  const file = event.target.files?.[0]
  if (file) setAttachment(file, attachKind.value)
}
function setAttachment(file, kind = 'auto') {
  clearAttachment()
  let error = validateAttachment(file)
  if (!error && kind === 'sticker' && file.size > MEDIA_LIMITS.sticker) error = `Figurinha de ${fileSize(file.size)}. O limite é 500 KB.`
  const type = kind === 'sticker' ? 'sticker' : kind === 'document' ? 'document' : kindFromFile(file)
  attachment.value = { file, kind, type, error, caption: text.value.trim(), url: ['image', 'video', 'sticker'].includes(type) ? URL.createObjectURL(file) : '' }
  text.value = ''
}
function clearAttachment() {
  if (attachment.value?.url) URL.revokeObjectURL(attachment.value.url)
  attachment.value = null
}
function onPaste(event) {
  const file = [...(event.clipboardData?.files || [])][0]
  if (file && file.type.startsWith('image/')) {
    event.preventDefault()
    setAttachment(file)
  }
}
function onDrop(event) {
  const file = event.dataTransfer?.files?.[0]
  if (file && !props.lock) setAttachment(file)
}

// --- Enviar ---
const canSend = computed(() => (attachment.value ? !attachment.value.error : !!text.value.trim()))
function send() {
  if (props.lock) return
  if (attachment.value) {
    if (attachment.value.error) return
    const { file, kind, caption } = attachment.value
    emit('send-media', { file, kind, caption: caption.trim() })
    attachment.value = null // a URL local segue viva na mensagem otimista
    return
  }
  const value = text.value.trim()
  if (!value) return
  emit('send-text', value)
  text.value = ''
  drafts.delete(props.conversationId)
}
function onKeydown(event) {
  if (quickMatches.value.length) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const n = quickMatches.value.length
      quickIndex.value = (quickIndex.value + (event.key === 'ArrowDown' ? 1 : -1) + n) % n
      return
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault()
      pickQuick(quickMatches.value[quickIndex.value])
      return
    }
  }
  if (event.key === 'Escape') {
    if (emojiOpen.value || attachOpen.value) { emojiOpen.value = false; attachOpen.value = false; event.stopPropagation(); return }
    if (props.replyTo) { emit('cancel-reply'); event.stopPropagation(); return }
  }
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    send()
  }
}

// --- Gravação de voz ---
const recording = ref(null) // { startedAt, mode: 'click'|'hold', seconds, levels, cancelHint }
const recError = ref('')
let recorder = null
let chunks = []
let stream = null
let timer = null
let audioCtx = null
let analyser = null
let raf = 0
let pressTimer = null
let pressX = 0
let cancelled = false

const recSupported = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder !== 'undefined'

function pickMime() {
  // Só formatos que o WhatsApp reproduz: OGG/Opus (Firefox) ou MP4/AAC (Chrome/Edge 126+, Safari).
  // WebM é o último recurso (navegador antigo): a API recusa com o aviso para atualizar o navegador.
  const list = ['audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus']
  return list.find(t => window.MediaRecorder.isTypeSupported?.(t)) || ''
}

async function startRecording(mode) {
  recError.value = ''
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (error) {
    recError.value = error?.name === 'NotAllowedError'
      ? 'O navegador não liberou o microfone. Permita o acesso ao microfone e tente de novo.'
      : 'Não encontramos um microfone neste aparelho. Confira se ele está conectado.'
    return
  }
  const mimeType = pickMime()
  recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  chunks = []
  cancelled = false
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
  recorder.onstop = finishRecording
  recorder.start(250)
  recording.value = { startedAt: Date.now(), mode, seconds: 0, levels: Array(24).fill(0.15), cancelHint: false }
  timer = setInterval(() => {
    if (!recording.value) return
    recording.value.seconds = (Date.now() - recording.value.startedAt) / 1000
    if (recording.value.seconds >= 300) stopRecording(false) // 5 min
  }, 200)
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    analyser = audioCtx.createAnalyser()
    analyser.fftSize = 64
    audioCtx.createMediaStreamSource(stream).connect(analyser)
    const data = new Uint8Array(analyser.frequencyBinCount)
    let last = 0
    const loop = t => {
      raf = requestAnimationFrame(loop)
      if (t - last < 90 || !recording.value) return
      last = t
      analyser.getByteFrequencyData(data)
      const avg = data.reduce((s, v) => s + v, 0) / data.length / 255
      recording.value.levels = [...recording.value.levels.slice(1), Math.max(0.12, Math.min(1, avg * 2.2))]
    }
    raf = requestAnimationFrame(loop)
  } catch { /* sem onda ao vivo; a gravação continua */ }
}

function stopRecording(cancel) {
  clearTimeout(pressTimer)
  if (!recorder) { recording.value = null; return }
  cancelled = cancel
  if (recorder.state !== 'inactive') recorder.stop()
  else finishRecording()
}

function finishRecording() {
  const seconds = recording.value?.seconds || 0
  const type = recorder?.mimeType || 'audio/webm'
  cleanupRecording()
  if (cancelled || seconds < 0.8 || !chunks.length) { chunks = []; return }
  const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm'
  const file = new File(chunks, `audio-${Date.now()}.${ext}`, { type: type.split(';')[0] })
  chunks = []
  emit('send-media', { file, kind: 'voice', caption: '', durationSec: seconds })
}

function cleanupRecording() {
  clearInterval(timer)
  cancelAnimationFrame(raf)
  stream?.getTracks().forEach(t => t.stop())
  audioCtx?.close().catch(() => {})
  stream = null
  audioCtx = null
  analyser = null
  recorder = null
  recording.value = null
}

// Clique: grava até tocar em enviar. Segurar: solta para enviar, arrasta para a esquerda para cancelar.
function onMicDown(event) {
  if (recording.value || props.lock) return
  pressX = event.clientX
  event.currentTarget.setPointerCapture?.(event.pointerId)
  pressTimer = setTimeout(() => { pressTimer = null; startRecording('hold') }, 280)
}
function onMicMove(event) {
  if (recording.value?.mode !== 'hold') return
  recording.value.cancelHint = event.clientX - pressX < -60
}
function onMicUp() {
  if (pressTimer) {
    clearTimeout(pressTimer)
    pressTimer = null
    startRecording('click')
    return
  }
  if (recording.value?.mode === 'hold') stopRecording(recording.value.cancelHint)
}
function onMicKey(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  if (!recording.value) startRecording('click')
}

onBeforeUnmount(() => {
  drafts.set(props.conversationId, text.value)
  stopRecording(true)
  clearAttachment()
})

const lockText = computed(() => {
  const l = props.lock
  if (!l) return ''
  if (l.kind === 'other') return `Esta conversa está com ${l.name || 'outra pessoa da equipe'}.`
  if (l.kind === 'blocked') return 'Este contato está bloqueado. Desbloqueie no painel do cliente para conversar.'
  if (l.kind === 'disconnected') return 'O WhatsApp da clínica está desconectado. Conecte de novo para enviar mensagens.'
  return 'Seu perfil pode ler as conversas, mas não enviar mensagens. Fale com o gerente da clínica.'
})
defineExpose({ focus: () => field.value?.focus(), setAttachment })
</script>

<template>
  <div class="chat-composer" :class="{ 'is-compact': compact }" @dragover.prevent @drop.prevent="onDrop">
    <!-- Bloqueado -->
    <div v-if="lock" class="chat-composer__lock" role="status">
      <Lock :size="16" aria-hidden="true" />
      <span>{{ lockText }}</span>
      <AppButton v-if="lock.kind === 'other' && canTakeOver" variant="primary" size="sm" :loading="takingOver" @click="emit('take-over')">Transferir para mim</AppButton>
      <AppButton v-else-if="lock.kind === 'disconnected'" variant="outline" size="sm" to="/marketing/conexao">Conectar</AppButton>
    </div>

    <template v-else>
      <!-- Respondendo -->
      <div v-if="replyTo" class="chat-composer__reply">
        <CornerUpLeft :size="16" aria-hidden="true" />
        <span class="chat-composer__reply-body">
          <strong>Respondendo {{ replyTo.direction === 'outbound' ? 'a mensagem da clínica' : 'ao contato' }}</strong>
          <span>{{ replyTo.text || 'Arquivo' }}</span>
        </span>
        <button type="button" class="chat-composer__icon" aria-label="Cancelar resposta" @click="emit('cancel-reply')"><X :size="16" aria-hidden="true" /></button>
      </div>

      <!-- Prévia do anexo -->
      <div v-if="attachment" class="chat-composer__attach" :class="{ 'has-error': attachment.error }">
        <div class="chat-composer__attach-preview">
          <img v-if="attachment.type === 'image' || attachment.type === 'sticker'" :src="attachment.url" alt="Prévia do anexo" />
          <video v-else-if="attachment.type === 'video'" :src="attachment.url" muted preload="metadata" />
          <span v-else class="chat-composer__attach-icon"><FileText :size="22" aria-hidden="true" /></span>
        </div>
        <div class="chat-composer__attach-info">
          <strong>{{ attachment.file.name }}</strong>
          <span>{{ fileSize(attachment.file.size) }}</span>
          <span v-if="attachment.error" class="chat-composer__attach-error" role="alert">{{ attachment.error }}</span>
          <AppTextarea
            v-else-if="attachment.type !== 'sticker'"
            v-model="attachment.caption"
            placeholder="Escreva uma legenda (opcional)"
            aria-label="Legenda do anexo"
            :rows="1" :max-rows="3"
            @keydown="e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }"
          />
        </div>
        <button type="button" class="chat-composer__icon" aria-label="Remover anexo" @click="clearAttachment"><X :size="16" aria-hidden="true" /></button>
      </div>

      <!-- Respostas rápidas -->
      <transition name="ds-menu">
        <div v-if="quickOpen" class="chat-composer__popover chat-composer__quick ds-scroll" role="listbox" aria-label="Respostas rápidas">
          <p v-if="!quickMatches.length" class="chat-composer__hint">
            {{ quickReplies.length ? 'Nenhuma resposta rápida com esse atalho.' : 'Nenhuma resposta rápida cadastrada ainda.' }}
          </p>
          <button
            v-for="(r, i) in quickMatches"
            :key="r.id"
            type="button"
            role="option"
            class="chat-composer__quick-item"
            :class="{ 'is-active': i === quickIndex }"
            :aria-selected="i === quickIndex"
            @mousedown.prevent="pickQuick(r)"
          >
            <span class="chat-composer__quick-top"><Zap :size="14" aria-hidden="true" /> /{{ r.shortcut }} <em>{{ r.title }}</em></span>
            <span class="chat-composer__quick-text">{{ r.text }}</span>
          </button>
        </div>
      </transition>

      <!-- Gravando -->
      <div v-if="recording" class="chat-composer__rec" :class="{ 'is-cancel': recording.cancelHint }" role="status">
        <button v-if="recording.mode === 'click'" type="button" class="chat-composer__icon is-danger" aria-label="Descartar gravação" @click="stopRecording(true)"><Trash2 :size="18" aria-hidden="true" /></button>
        <span class="chat-composer__rec-dot" aria-hidden="true" />
        <span class="chat-composer__rec-time">{{ formatDuration(recording.seconds) }}</span>
        <span class="chat-composer__rec-wave" aria-hidden="true">
          <i v-for="(l, i) in recording.levels" :key="i" :style="{ transform: `scaleY(${l})` }" />
        </span>
        <span class="chat-composer__rec-hint">{{ recording.mode === 'hold' ? (recording.cancelHint ? 'Solte para cancelar' : '‹ Arraste para cancelar') : 'Gravando…' }}</span>
        <button v-if="recording.mode === 'click'" type="button" class="chat-composer__send" aria-label="Enviar áudio" @click="stopRecording(false)"><Send :size="18" aria-hidden="true" /></button>
      </div>

      <div v-else class="chat-composer__bar">
        <div class="chat-composer__tools">
          <div class="chat-composer__menu-wrap">
            <button type="button" class="chat-composer__icon" aria-label="Anexar arquivo" :aria-expanded="attachOpen" @click="attachOpen = !attachOpen; emojiOpen = false"><Plus :size="24" aria-hidden="true" /></button>
            <transition name="ds-menu">
              <div v-if="attachOpen" class="chat-composer__popover chat-composer__menu" role="menu" style="--ds-menu-shift: 8px">
                <button type="button" role="menuitem" @click="chooseFile('media')"><ImageIcon :size="16" aria-hidden="true" /> Foto ou vídeo</button>
                <button type="button" role="menuitem" @click="chooseFile('document')"><FileText :size="16" aria-hidden="true" /> Documento</button>
                <button type="button" role="menuitem" @click="chooseFile('sticker')"><Sticker :size="16" aria-hidden="true" /> Figurinha</button>
                <button v-if="teamMode" type="button" role="menuitem" @click="attachOpen = false; emit('open-interactive')"><ListChecks :size="16" aria-hidden="true" /> Botões e listas</button>
              </div>
            </transition>
          </div>
          <div v-if="!small" class="chat-composer__menu-wrap">
            <button type="button" class="chat-composer__icon" aria-label="Inserir emoji" :aria-expanded="emojiOpen" @click="emojiOpen = !emojiOpen; attachOpen = false"><Smile :size="20" aria-hidden="true" /></button>
            <transition name="ds-menu">
              <div v-if="emojiOpen" class="chat-composer__popover chat-composer__emoji" role="dialog" aria-label="Emojis" style="--ds-menu-shift: 8px">
                <button v-for="e in EMOJIS" :key="e" type="button" :aria-label="`Inserir ${e}`" @click="addEmoji(e)">{{ e }}</button>
              </div>
            </transition>
          </div>
          <button v-if="!small" type="button" class="chat-composer__icon" aria-label="Respostas rápidas" title="Respostas rápidas (digite /)" @click="text = '/'; field?.focus()"><Zap :size="20" aria-hidden="true" /></button>
        </div>
        <div class="chat-composer__field">
          <AppTextarea
            ref="field"
            v-model="text"
            bare
            :rows="1" :max-rows="6"
            :maxlength="4096"
            :placeholder="attachment ? 'Use a legenda acima ou envie' : 'Digite uma mensagem'"
            aria-label="Mensagem"
            :disabled="!!attachment"
            :input-attrs="{ autocapitalize: 'sentences', enterkeyhint: 'send', 'aria-autocomplete': 'list', 'aria-expanded': quickOpen ? 'true' : 'false' }"
            @keydown="onKeydown"
            @paste="onPaste"
          />
        </div>
        <button v-if="canSend" type="button" class="chat-composer__send" aria-label="Enviar" @click="send"><Send :size="18" aria-hidden="true" /></button>
        <button
          v-else-if="recSupported"
          type="button"
          class="chat-composer__send is-mic"
          aria-label="Gravar áudio. Clique para gravar ou segure e solte para enviar"
          @pointerdown="onMicDown"
          @pointermove="onMicMove"
          @pointerup="onMicUp"
          @pointercancel="stopRecording(true)"
          @keydown="onMicKey"
        ><Mic :size="20" aria-hidden="true" /></button>
      </div>
      <p v-if="recError" class="chat-composer__rec-error" role="alert">{{ recError }}</p>
    </template>
    <input ref="fileInput" type="file" class="sr-only" tabindex="-1" aria-hidden="true" @change="onFile" />
  </div>
</template>

<style scoped>
.chat-composer { position: relative; padding: var(--ds-space-2) var(--ds-space-4); background: var(--ds-chat-bar); }
.chat-composer.is-compact { padding: var(--ds-space-2) var(--ds-space-3); }
.chat-composer__bar { display: flex; align-items: flex-end; gap: var(--ds-space-2); }
.chat-composer__tools { display: flex; align-items: center; gap: 2px; padding-bottom: 2px; }
.chat-composer__field {
  flex: 1;
  min-width: 0;
  padding: 0 var(--ds-space-3);
  border: 1px solid transparent;
  border-radius: 22px;
  background: var(--ds-surface);
  transition: border-color var(--ds-duration-base) ease, box-shadow var(--ds-duration-base) ease;
}
.chat-composer__field:focus-within { border-color: var(--ds-border-focus); box-shadow: var(--ds-ring); }
.chat-composer__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: var(--ds-radius-full);
  background: transparent;
  color: var(--ds-text-muted);
  cursor: pointer;
}
.chat-composer__icon:hover { background: var(--ds-surface); color: var(--ds-text); }
.chat-composer__icon:focus-visible, .chat-composer__send:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.chat-composer__icon.is-danger { color: var(--ds-text-danger); }
.chat-composer__send {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: var(--ds-radius-full);
  background: var(--ds-chat-accent);
  color: var(--branco);
  cursor: pointer;
  touch-action: none;
  transition: transform var(--ds-duration-fast) var(--ds-ease);
}
.chat-composer__send:active { transform: scale(0.94); }
.chat-composer__send.is-mic { background: transparent; color: var(--ds-text-muted); }
.chat-composer__send.is-mic:hover { background: var(--ds-surface); color: var(--ds-text); }
.chat-composer__menu-wrap { position: relative; }
.chat-composer__popover {
  position: absolute;
  bottom: calc(100% + var(--ds-space-2));
  left: 0;
  z-index: 20;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface);
  box-shadow: var(--ds-shadow-lg);
}
.chat-composer__menu { display: flex; flex-direction: column; min-width: 190px; padding: var(--ds-space-1); }
.chat-composer__menu button { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 40px; padding: 0 var(--ds-space-3); border: 0; border-radius: var(--ds-radius-sm); background: transparent; color: var(--ds-text); font: inherit; font-size: var(--ds-font-base); text-align: left; cursor: pointer; }
.chat-composer__menu button:hover, .chat-composer__menu button:focus-visible { background: var(--ds-surface-subtle); outline: none; }
.chat-composer__emoji { display: grid; grid-template-columns: repeat(8, 36px); gap: 2px; padding: var(--ds-space-2); }
.chat-composer__emoji button { width: 36px; height: 36px; border: 0; border-radius: var(--ds-radius-sm); background: transparent; font-size: 20px; cursor: pointer; }
.chat-composer__emoji button:hover, .chat-composer__emoji button:focus-visible { background: var(--ds-surface-subtle); outline: none; }
.chat-composer__quick { left: var(--ds-space-4); right: var(--ds-space-4); bottom: calc(100% - var(--ds-space-1)); max-height: 280px; padding: var(--ds-space-1); }
.chat-composer__quick-item { display: flex; flex-direction: column; gap: 2px; width: 100%; padding: var(--ds-space-2) var(--ds-space-3); border: 0; border-radius: var(--ds-radius-sm); background: transparent; text-align: left; font: inherit; cursor: pointer; }
.chat-composer__quick-item.is-active, .chat-composer__quick-item:hover { background: var(--ds-surface-brand); }
.chat-composer__quick-top { display: flex; align-items: center; gap: var(--ds-space-1); font-size: var(--ds-font-sm); font-weight: 700; color: var(--azul-principal); }
.chat-composer__quick-top em { font-style: normal; font-weight: 500; color: var(--ds-text-secondary); }
.chat-composer__quick-text { font-size: var(--ds-font-sm); color: var(--ds-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-composer__hint { margin: 0; padding: var(--ds-space-3); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.chat-composer__reply, .chat-composer__attach {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  margin-bottom: var(--ds-space-2);
  padding: var(--ds-space-2) var(--ds-space-3);
  border-left: 3px solid var(--ds-chat-accent);
  border-radius: var(--ds-radius-sm);
  background: var(--ds-surface);
}
.chat-composer__reply-body { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: var(--ds-font-sm); }
.chat-composer__reply-body strong { font-size: var(--ds-font-xs); color: var(--ds-chat-accent-text); }
.chat-composer__reply-body span { color: var(--ds-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-composer__attach { align-items: flex-start; border-left-color: var(--ds-border-control-hover); }
.chat-composer__attach.has-error { border-left-color: var(--ds-border-danger); background: var(--ds-danger-bg); }
.chat-composer__attach-preview { flex-shrink: 0; width: 64px; height: 64px; overflow: hidden; border-radius: var(--ds-radius-sm); background: var(--ds-surface-muted); }
.chat-composer__attach-preview img, .chat-composer__attach-preview video { width: 100%; height: 100%; object-fit: cover; }
.chat-composer__attach-icon { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; color: var(--azul-principal); }
.chat-composer__attach-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; font-size: var(--ds-font-sm); }
.chat-composer__attach-info strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-composer__attach-info > span { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-composer__attach-error { color: var(--ds-text-danger) !important; font-size: var(--ds-font-sm) !important; font-weight: 600; }
.chat-composer__rec { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 44px; }
.chat-composer__rec.is-cancel { color: var(--ds-text-danger); }
.chat-composer__rec-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ds-red-500); animation: chat-rec 1s infinite; }
@keyframes chat-rec { 50% { opacity: 0.3; } }
.chat-composer__rec-time { font-variant-numeric: tabular-nums; font-weight: 700; min-width: 40px; }
.chat-composer__rec-wave { flex: 1; display: flex; align-items: center; gap: 3px; height: 28px; }
.chat-composer__rec-wave i { flex: 1; max-width: 4px; height: 100%; border-radius: 2px; background: var(--azul-principal); transform-origin: center; transition: transform 90ms linear; }
.chat-composer__rec-hint { font-size: var(--ds-font-sm); color: var(--ds-text-muted); white-space: nowrap; }
.is-cancel .chat-composer__rec-hint { color: var(--ds-text-danger); font-weight: 600; }
.chat-composer__rec-error { margin: var(--ds-space-2) 0 0; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.chat-composer__lock { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--ds-space-2) var(--ds-space-3); min-height: 44px; padding: var(--ds-space-2) var(--ds-space-3); border-radius: var(--ds-radius-md); background: var(--ds-surface-subtle); color: var(--ds-text-secondary); font-size: var(--ds-font-sm); text-align: center; }
@media (max-width: 768px) {
  .chat-composer { padding: var(--ds-space-2); padding-bottom: max(var(--ds-space-2), env(safe-area-inset-bottom)); }
  .chat-composer__rec-hint { display: none; }
  .chat-composer__emoji { grid-template-columns: repeat(6, 40px); }
  .chat-composer__emoji button { width: 40px; height: 40px; }
}
@media (prefers-reduced-motion: reduce) {
  .chat-composer__rec-dot { animation: none; }
  .chat-composer__rec-wave i { transition: none; }
}
</style>
