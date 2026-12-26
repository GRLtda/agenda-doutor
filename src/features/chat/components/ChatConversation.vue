<script setup>
// Conversa aberta: cabeçalho, avisos (WhatsApp, reconexão, finalizada), mensagens e barra de digitação.
// Usada na coluna do meio da tela cheia e dentro do balão flutuante (compact).
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import ChatConversationHeader from './ChatConversationHeader.vue'
import ChatMessageList from './ChatMessageList.vue'
import ChatComposer from './ChatComposer.vue'
import { useChatStore } from '@/stores/chat'
import { chatErrorCode, chatErrorMessage, contactName } from '../chatFormat'
import { usePermissions } from '@/composables/usePermissions'

const ChatInteractiveDrawer = defineAsyncComponent(() => import('./ChatInteractiveDrawer.vue'))
const ChatLinkPatientDrawer = defineAsyncComponent(() => import('./ChatLinkPatientDrawer.vue'))
const CreateAppointmentModal = defineAsyncComponent(() => import('@/components/pages/dashboard/CreateAppointmentModal.vue'))
const ChatMediaViewer = defineAsyncComponent(() => import('./ChatMediaViewer.vue'))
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
const viewerId = ref(null) // foto ou vídeo aberto na galeria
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
watch(() => props.conversationId, () => { replyTo.value = null; transferOpen.value = false; viewerId.value = null })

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

// --- Galeria de fotos e vídeos da conversa ---
const gallery = computed(() => thread.value.items.filter(m => ['image', 'video'].includes(m.type) && !m.viewOnce && (m._preview || (m.media && !['failed', 'skipped'].includes(m.media.status)))))
function openMedia(message) { viewerId.value = message.id }
defineExpose({ openMedia, schedule })
</script>

<template>
  <section v-if="conversation" class="chat-conv" :class="{ 'is-compact': compact }" :aria-label="`Conversa com ${contactName(conversation.contact)}`">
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

    <div class="chat-conv__card">
      <!-- Quem pode enviar já vê o aviso no lugar da caixa de escrever. -->
      <div v-if="!chat.whatsappConnected && lock?.kind !== 'disconnected'" class="chat-conv__banner is-warning" role="status">
        <AnimatedIcon name="offline" :size="16" />
        <span>O WhatsApp da clínica está desconectado.</span>
        <RouterLink to="/marketing/conexao">Conectar</RouterLink>
      </div>
      <div v-else-if="chat.realtimeState === 'reconnecting' || chat.realtimeState === 'offline'" class="chat-conv__banner" role="status">
        <span class="chat-conv__spin" aria-hidden="true" />
        <span>Reconectando… as mensagens novas aparecem assim que a conexão voltar.</span>
      </div>
      <div v-if="closed" class="chat-conv__banner is-info" role="status">
        <AnimatedIcon :name="conversation.status === 'archived' ? 'archive' : 'tickCircle'" :size="16" />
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
    </div>

    <ChatMediaViewer
      v-if="viewerId && gallery.some(m => m.id === viewerId)"
      :items="gallery"
      :start-id="viewerId"
      :contact-name="contactName(conversation.contact)"
      :has-older="!!thread.nextBefore"
      @older="chat.loadOlder(conversationId)"
      @close="viewerId = null"
    />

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
.chat-conv { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.chat-conv__card { display: flex; flex: 1; flex-direction: column; min-height: 0; overflow: hidden; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.chat-conv.is-compact { padding: 0; border-radius: 0; background: var(--ds-surface); }
.is-compact .chat-conv__card { border-width: 1px 0 0; border-radius: 0; }
.chat-conv__banner { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); padding: var(--ds-space-2) var(--ds-space-4); border-bottom: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.chat-conv__banner.is-warning { border-color: var(--ds-warning-border); background: var(--ds-warning-bg); color: var(--ds-warning-text); }
.chat-conv__banner a { margin-left: auto; font-weight: 600; white-space: nowrap; color: inherit; }
.chat-conv__spin { flex: none; width: 14px; height: 14px; border: 2px solid var(--ds-border); border-top-color: var(--azul-principal); border-radius: 50%; animation: chat-conv-spin 1s linear infinite; }
@keyframes chat-conv-spin { to { transform: rotate(360deg); } }
@media (max-width: 768px) {
  .chat-conv { padding: 0; border-radius: 0; background: var(--ds-surface); }
  .chat-conv__card, .is-compact .chat-conv__card { border: 0; border-radius: 0; }
}
@media (prefers-reduced-motion: reduce) { .chat-conv__spin { animation: none; } }
</style>
