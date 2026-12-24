<script setup>
// Conversa aberta: cabeçalho, avisos (WhatsApp, reconexão, finalizada), mensagens e barra de digitação.
// Usada na coluna do meio da tela cheia e dentro do balão flutuante (compact).
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useToast } from 'vue-toastification'
import { WifiOff, Loader2, CheckCircle2 } from 'lucide-vue-next'
import GalleryDialog from '@/components/global/GalleryDialog.vue'
import ChatConversationHeader from './ChatConversationHeader.vue'
import ChatMessageList from './ChatMessageList.vue'
import ChatComposer from './ChatComposer.vue'
import { useChatStore } from '@/stores/chat'
import { chatErrorCode, chatErrorMessage, contactName, plainText } from '../chatFormat'
import { mediaUrl } from '../chatMedia'
import { usePermissions } from '@/composables/usePermissions'

const ChatInteractiveDrawer = defineAsyncComponent(() => import('./ChatInteractiveDrawer.vue'))
const ChatLinkPatientDrawer = defineAsyncComponent(() => import('./ChatLinkPatientDrawer.vue'))
const CreateAppointmentModal = defineAsyncComponent(() => import('@/components/pages/dashboard/CreateAppointmentModal.vue'))
const ChatTransferDrawer = defineAsyncComponent(() => import('./ChatTransferDrawer.vue'))

const props = defineProps({
  conversationId: { type: String, required: true },
  compact: { type: Boolean, default: false },
  showBack: { type: Boolean, default: false },
  panelOpen: { type: Boolean, default: false },
  showPanelToggle: { type: Boolean, default: true },
})
const emit = defineEmits(['back', 'toggle-panel', 'expand', 'close'])
const chat = useChatStore()
const toast = useToast()

const conversation = computed(() => chat.conversations.find(c => c.id === props.conversationId) || chat.active)
const thread = computed(() => chat.thread(props.conversationId))
const typingName = computed(() => chat.typing[props.conversationId]?.name || '')
const replyTo = ref(null)
const busy = ref('')
const transferOpen = ref(false)
const interactiveOpen = ref(false)
// Atalhos do paciente: agendar já com ele escolhido e vincular o contato a um cadastro.
const { can: canCrm } = usePermissions()
const scheduling = ref(null)
const linking = ref(false)
function schedule() {
  const patient = conversation.value?.contact?.patient
  if (patient) scheduling.value = { patient: { _id: patient.id, name: patient.name || contactName(conversation.value.contact) } }
}
function onScheduled() {
  const contactId = conversation.value?.contact?.id
  if (contactId) chat.loadContact(contactId, { force: true })
}
watch(() => props.conversationId, () => { replyTo.value = null; transferOpen.value = false })

const assignee = computed(() => conversation.value?.assignedTo || null)
const lock = computed(() => {
  const c = conversation.value
  if (!c) return null
  if (!chat.can('chat.send')) return { kind: 'readonly' }
  if (c.contact?.blocked) return { kind: 'blocked' }
  if (!chat.whatsappConnected) return { kind: 'disconnected' }
  if (chat.teamMode && assignee.value && assignee.value.id !== chat.meId) return { kind: 'other', name: assignee.value.name }
  return null
})
const closed = computed(() => (chat.teamMode ? ['resolved', 'archived'] : ['archived']).includes(conversation.value?.status))

function fail(error, fallback) {
  const message = chatErrorMessage(error, fallback)
  if (message) toast.error(message)
  // Posse mudou enquanto a pessoa olhava: recarrega para mostrar quem está atendendo agora.
  if (['CHAT_ASSIGNED_TO_OTHER', 'CHAT_ASSIGNMENT_CONFLICT'].includes(chatErrorCode(error))) chat.refreshConversation(props.conversationId)
}

async function runAction(action) {
  busy.value = action
  const done = {
    assume: 'Agora você está atendendo esta conversa.',
    release: 'Conversa liberada. Ela foi para “Sem responsável”.',
    resolve: 'Conversa finalizada.',
    reopen: 'Conversa reaberta.',
  }
  try {
    await chat.runConversationAction(props.conversationId, action)
    toast.success(done[action])
  } catch (error) {
    fail(error, 'Não conseguimos atualizar a conversa. Tente de novo.')
  } finally {
    busy.value = ''
  }
}

async function setFlags(patch) {
  try {
    await chat.updateFlags(props.conversationId, patch)
    if (patch.status === 'open') toast.success('Conversa desarquivada.')
    if (patch.status === 'archived') toast.success('Conversa arquivada. Ela volta sozinha se o contato escrever de novo.')
  } catch (error) {
    fail(error, 'Não conseguimos salvar essa alteração. Tente de novo.')
  }
}

async function takeOver() {
  busy.value = 'take'
  try {
    await chat.transfer(props.conversationId, chat.meId)
    toast.success('A conversa agora está com você.')
  } catch (error) {
    fail(error, 'Não conseguimos transferir a conversa para você. Tente de novo.')
  } finally {
    busy.value = ''
  }
}

async function sendText(text) {
  const reply = replyTo.value
  replyTo.value = null
  const result = await chat.sendText(props.conversationId, text, reply)
  if (!result.ok && ['CHAT_ASSIGNED_TO_OTHER', 'CHAT_ASSIGNMENT_CONFLICT'].includes(chatErrorCode(result.error))) chat.refreshConversation(props.conversationId)
}
async function sendMedia(payload) {
  const reply = replyTo.value
  replyTo.value = null
  await chat.sendMedia(props.conversationId, { ...payload, replyTo: reply })
}
async function retry(message) {
  const result = await chat.retry(props.conversationId, message)
  if (result && !result.ok) fail(result.error, 'Não conseguimos reenviar. Tente de novo em instantes.')
}

function loadOlder(resolve) {
  chat.loadOlder(props.conversationId).then(resolve)
}
function onAtBottom(value) {
  if (value) chat.markRead(props.conversationId)
}

// --- Foto e vídeo em tela cheia ---
const viewer = ref({ open: false, message: null, url: '', loading: false, error: '' })
async function openMedia(message) {
  viewer.value = { open: true, message, url: message._preview || '', loading: !message._preview, error: '' }
  if (message._preview) return
  try {
    const { url } = await mediaUrl(message.id)
    if (viewer.value.message === message) viewer.value = { ...viewer.value, url, loading: false }
  } catch (error) {
    if (viewer.value.message === message) viewer.value = { ...viewer.value, loading: false, error: error.friendly }
  }
}
defineExpose({ openMedia, schedule })
const viewerTitle = computed(() => {
  const m = viewer.value.message
  if (!m) return 'Arquivo'
  return `${m.type === 'video' ? 'Vídeo' : 'Foto'} de ${m.direction === 'outbound' ? 'clínica' : contactName(conversation.value?.contact)}`
})
</script>

<template>
  <section v-if="conversation" class="chat-conv" :aria-label="`Conversa com ${contactName(conversation.contact)}`">
    <ChatConversationHeader
      :conversation="conversation"
      :me-id="chat.meId"
      :can="chat.can"
      :busy="busy"
      :show-back="showBack"
      :compact="compact"
      :panel-open="panelOpen"
      :show-panel-toggle="showPanelToggle"
      :team-mode="chat.teamMode"
      :typing-name="typingName"
      :can-schedule="canCrm('atendimentos.create')"
      @schedule="schedule"
      @link-patient="linking = true"
      @back="emit('back')"
      @action="runAction"
      @transfer="transferOpen = true"
      @flags="setFlags"
      @toggle-panel="emit('toggle-panel')"
      @expand="emit('expand')"
      @close="emit('close')"
    />

    <div v-if="!chat.whatsappConnected" class="chat-conv__banner is-warning" role="status">
      <WifiOff :size="16" aria-hidden="true" />
      <span>O WhatsApp da clínica está desconectado. As mensagens não serão enviadas até conectar de novo.</span>
      <RouterLink to="/marketing/conexao">Conectar</RouterLink>
    </div>
    <div v-else-if="chat.realtimeState === 'reconnecting' || chat.realtimeState === 'offline'" class="chat-conv__banner" role="status">
      <Loader2 :size="14" class="chat-conv__spin" aria-hidden="true" />
      <span>Reconectando… as mensagens novas aparecem assim que a conexão voltar.</span>
    </div>
    <div v-if="closed" class="chat-conv__banner is-info" role="status">
      <CheckCircle2 :size="16" aria-hidden="true" />
      <span>{{ conversation.status === 'archived' ? 'Conversa arquivada.' : 'Conversa finalizada.' }} Se o contato escrever, ela é reaberta sozinha.</span>
    </div>

    <ChatMessageList
      :conversation-id="conversationId"
      :thread="thread"
      :typing-name="typingName"
      :can-reply="!lock"
      :me-id="chat.meId"
      @load-older="loadOlder"
      @ask-phone="chat.askPhone(conversationId)"
      @reload="chat.loadThread(conversationId)"
      @reply="m => (replyTo = m)"
      @retry="retry"
      @open-media="openMedia"
      @at-bottom="onAtBottom"
    />

    <ChatComposer
      :conversation-id="conversationId"
      :lock="lock"
      :can-take-over="chat.can('chat.transfer')"
      :taking-over="busy === 'take'"
      :reply-to="replyTo"
      :quick-replies="chat.quickReplies"
      :compact="compact"
      @send-text="sendText"
      @send-media="sendMedia"
      @open-interactive="interactiveOpen = true"
      @typing="chat.notifyTyping(conversationId)"
      @cancel-reply="replyTo = null"
      @take-over="takeOver"
      @need-quick-replies="chat.loadQuickReplies().catch(() => {})"
    />

    <GalleryDialog :open="viewer.open" :title="viewerTitle" wide @close="viewer.open = false">
      <div class="chat-conv__viewer">
        <p v-if="viewer.loading" class="chat-conv__viewer-msg">Abrindo…</p>
        <p v-else-if="viewer.error" class="chat-conv__viewer-msg" role="alert">{{ viewer.error }}</p>
        <video v-else-if="viewer.message?.type === 'video'" :src="viewer.url" controls autoplay playsinline />
        <img v-else :src="viewer.url" :alt="viewer.message?.text || viewerTitle" />
        <p v-if="viewer.message?.text" class="chat-conv__caption">{{ plainText(viewer.message.text) }}</p>
      </div>
    </GalleryDialog>

    <ChatInteractiveDrawer v-if="interactiveOpen" :conversation="conversation" @close="interactiveOpen = false" />

    <ChatLinkPatientDrawer v-if="linking" :contact="conversation.contact" @close="linking = false" />
    <CreateAppointmentModal v-if="scheduling" :initial-data="scheduling" @close="scheduling = null" @saved="onScheduled" />

    <ChatTransferDrawer
      v-if="transferOpen"
      :conversation="conversation"
      @close="transferOpen = false"
    />
  </section>
</template>

<style scoped>
.chat-conv { display: flex; flex-direction: column; min-height: 0; height: 100%; min-width: 0; background: var(--ds-surface); }
.chat-conv__banner { display: flex; align-items: center; gap: var(--ds-space-2); padding: var(--ds-space-2) var(--ds-space-4); font-size: var(--ds-font-sm); background: var(--ds-surface-subtle); color: var(--ds-text-secondary); border-bottom: 1px solid var(--ds-border-subtle); }
.chat-conv__banner.is-warning { background: var(--ds-warning-bg); color: var(--ds-warning-text); border-color: var(--ds-warning-border); }
.chat-conv__banner.is-info { background: var(--ds-success-bg); color: var(--ds-success-text); border-color: var(--ds-success-border); }
.chat-conv__banner a { margin-left: auto; color: inherit; font-weight: 700; white-space: nowrap; }
.chat-conv__spin { animation: chat-conv-spin 1s linear infinite; }
@keyframes chat-conv-spin { to { transform: rotate(360deg); } }
.chat-conv__viewer { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-3); }
.chat-conv__viewer img, .chat-conv__viewer video { max-width: 100%; max-height: 72vh; border-radius: var(--ds-radius-md); background: var(--ds-surface-muted); }
.chat-conv__viewer-msg { padding: var(--ds-space-8); color: var(--ds-text-muted); }
.chat-conv__caption { margin: 0; color: var(--ds-text-secondary); white-space: pre-wrap; }
@media (prefers-reduced-motion: reduce) { .chat-conv__spin { animation: none; } }
</style>
