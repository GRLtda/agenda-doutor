<script setup>
// Marketing → Chat: três blocos (conversas · conversa · dados do cliente) que terminam na mesma linha. No celular:
// lista → conversa em tela cheia → dados do cliente em BottomSheet. ?c=<id> abre uma conversa.
// Docs: docs/chat-whatsapp.md
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useElementSize } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'
import ChatConversationList from '@/features/chat/components/ChatConversationList.vue'
import ChatConversation from '@/features/chat/components/ChatConversation.vue'
import ChatEmpty from '@/features/chat/components/ChatEmpty.vue'
import { useChatStore } from '@/stores/chat'
import { useMedia } from '@/features/chat/useMedia'

const ChatContactPanel = defineAsyncComponent(() => import('@/features/chat/components/ChatContactPanel.vue'))
const ChatNewConversationDrawer = defineAsyncComponent(() => import('@/features/chat/components/ChatNewConversationDrawer.vue'))
const ChatTagsDrawer = defineAsyncComponent(() => import('@/features/chat/components/ChatTagsDrawer.vue'))
const ChatQuickRepliesDrawer = defineAsyncComponent(() => import('@/features/chat/components/ChatQuickRepliesDrawer.vue'))

const chat = useChatStore()
const route = useRoute()
const router = useRouter()
const mobile = useMedia('(max-width: 768px)')
// Os dados do cliente viram a terceira coluna quando sobra lugar para a conversa; antes disso abrem por cima dela.
const root = ref(null)
const { width } = useElementSize(root)
const wide = computed(() => width.value >= 1060)

const PANEL_KEY = 'chat:panel-open'
const panelPref = ref(localStorage.getItem(PANEL_KEY) === '1') // fechado até a pessoa abrir, como no WhatsApp
// No celular a folha vai no endereço: o voltar do aparelho fecha só ela.
const sheetOpen = computed(() => mobile.value && !!route.query.dados)
const overlayOpen = ref(false) // por cima da conversa só quando a pessoa pede: a preferência vale para a coluna
const panelOpen = computed(() => (mobile.value ? sheetOpen.value : wide.value ? panelPref.value : overlayOpen.value))
const drawer = ref('') // new | tags | quick
const conversationRef = ref(null)

const activeId = computed(() => (typeof route.query.c === 'string' ? route.query.c : null))
const active = computed(() => (activeId.value ? chat.conversations.find(c => c.id === activeId.value) || chat.active : null))

// No celular a conversa conta como uma tela: o voltar do aparelho fecha ela e mostra a lista.
let entered = false
function select(id) {
  if (id === activeId.value) return
  entered = mobile.value && !activeId.value
  const { dados, ...rest } = route.query
  router[entered ? 'push' : 'replace']({ query: { ...rest, c: id } })
}
function back() {
  if (entered) { router.back(); return }
  const { c, dados, ...rest } = route.query
  router.replace({ query: rest })
}
let sheetPushed = false
function openSheet() {
  sheetPushed = true
  router.push({ query: { ...route.query, dados: '1' } })
}
function closeSheet() {
  if (!sheetOpen.value) return
  if (sheetPushed) { sheetPushed = false; router.back(); return }
  const { dados, ...rest } = route.query
  router.replace({ query: rest })
}
function togglePanel() {
  if (mobile.value) { if (!sheetOpen.value) openSheet(); return }
  if (!wide.value) { overlayOpen.value = !overlayOpen.value; return }
  panelPref.value = !panelPref.value
  localStorage.setItem(PANEL_KEY, panelPref.value ? '1' : '0')
}

watch(activeId, id => {
  if (!id) entered = false
  overlayOpen.value = false
  chat.open(id)
}, { immediate: true })

// Esc fecha o painel que está por cima; se há menu, lateral ou aviso aberto, o Esc é deles. A folha do celular já cuida do seu.
const BUSY = '.side-drawer, dialog[open], .confirm-overlay, .chat-viewer, .chat-composer__popover, .chat-composer__reply, [role="listbox"], .chat-page [aria-expanded="true"]:not(.chat-panel__link)'
function onKey(event) {
  if (event.key !== 'Escape' || event.defaultPrevented || drawer.value || document.querySelector(BUSY)) return
  overlayOpen.value = false
}
onMounted(() => {
  chat.init()
  document.addEventListener('keydown', onKey)
  document.body.classList.add('chat-page-open')
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.classList.remove('chat-page-open')
  chat.open(null)
})

function openMediaFromPanel(message) {
  closeSheet()
  conversationRef.value?.openMedia?.(message)
}
const nothingYet = computed(() => chat.list.loaded && !chat.conversations.length)
// Desconectado e sem conversa: um bloco só, com o convite para conectar.
const alone = computed(() => {
  const { search, tagId, status, unread, assigned } = chat.filters
  return nothingYet.value && !chat.list.error && !chat.whatsappConnected && !activeId.value && !search.trim() && !tagId && !unread && status === 'active' && assigned === 'all'
})
const chooseText = computed(() => {
  if (!nothingYet.value) return 'Escolha uma na lista para ler e responder.'
  return chat.can('chat.send') ? 'Use Nova conversa para mandar a primeira mensagem.' : 'As mensagens que chegarem aparecem aqui.'
})
const subtitle = computed(() => {
  if (!chat.summary) return 'As mensagens do WhatsApp da clínica.'
  if (!chat.whatsappConnected) return 'O WhatsApp da clínica está desconectado.'
  const unread = chat.summary.unreadConversations || 0
  return unread ? `${unread} ${unread === 1 ? 'conversa' : 'conversas'} para ler.` : 'Nenhuma mensagem para ler.'
})
</script>

<template>
  <div ref="root" class="chat-page" :class="{ 'has-active': !!activeId }">
    <div v-if="chat.denied" class="chat-page__blocked">
      <ChatEmpty title="Chat indisponível" text="Seu perfil não tem acesso às conversas do WhatsApp. Peça ao gerente da clínica para liberar." illustration="conversations" />
    </div>

    <template v-else>
      <header class="chat-page__header">
        <div><h1>Chat</h1><p>{{ subtitle }}</p></div>
        <div class="chat-page__tools">
          <AppDropdownActions v-if="chat.can('chat.read')" boxed menu-width="200px">
            <template #icon><AnimatedIcon name="more" :size="18" /></template>
            <template #default="{ close }">
              <button type="button" class="dropdown-item" @click="close(); drawer = 'tags'"><AnimatedIcon name="tag" :size="16" />Tags</button>
              <button type="button" class="dropdown-item" @click="close(); drawer = 'quick'"><AnimatedIcon name="flash" :size="16" />Respostas rápidas</button>
            </template>
          </AppDropdownActions>
          <AppButton v-if="chat.can('chat.send') && !alone" class="chat-page__new" size="sm" variant="primary" aria-label="Nova conversa" @click="drawer = 'new'"><AnimatedIcon name="add" :size="16" /><span>Nova<span class="chat-page__rest"> conversa</span></span></AppButton>
        </div>
      </header>

      <div class="chat-page__columns" :class="{ 'is-alone': alone }">
        <ChatConversationList class="chat-page__list" :active-id="activeId" @select="select" />

        <div v-if="!alone" class="chat-page__main">
          <ChatConversation
            v-if="activeId && active"
            ref="conversationRef"
            :key="activeId"
            :conversation-id="activeId"
            :show-back="mobile"
            :panel-open="panelOpen"
            :show-panel-toggle="!mobile"
            @back="back"
            @toggle-panel="togglePanel"
          />
          <div v-else-if="activeId || !mobile" class="chat-page__center" :aria-busy="!!activeId && !chat.thread(activeId).error">
            <ChatEmpty v-if="activeId && chat.thread(activeId).error" title="Conversa não encontrada" :text="chat.thread(activeId).error" illustration="select">
              <AppButton size="sm" variant="outline" @click="back">Ver todas as conversas</AppButton>
            </ChatEmpty>
            <p v-else-if="activeId">Abrindo a conversa…</p>
            <ChatEmpty v-else title="Nenhuma conversa aberta" :text="chooseText" illustration="select" />
          </div>
        </div>

        <transition name="chat-panel">
          <div v-if="!mobile && activeId && active && panelOpen" class="chat-page__side" :class="{ 'is-floating': !wide }">
            <ChatContactPanel :conversation="active" @schedule="conversationRef?.schedule()" @close="togglePanel" @open-media="openMediaFromPanel" @manage-tags="drawer = 'tags'" />
          </div>
        </transition>
      </div>
    </template>

    <BottomSheet v-if="mobile && sheetOpen && active" title="Dados do cliente" @close="closeSheet">
      <ChatContactPanel :conversation="active" :show-close="false" @schedule="closeSheet(); conversationRef?.schedule()" @open-media="openMediaFromPanel" @manage-tags="closeSheet(); drawer = 'tags'" />
    </BottomSheet>

    <ChatNewConversationDrawer v-if="drawer === 'new'" @close="drawer = ''" @created="select" />
    <ChatTagsDrawer v-if="drawer === 'tags'" @close="drawer = ''" />
    <ChatQuickRepliesDrawer v-if="drawer === 'quick'" @close="drawer = ''" />
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.chat-page)) { overflow: hidden; background-color: var(--ds-surface); }
.chat-page { display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; min-height: 0; padding: 1.5rem; font-family: var(--fonte-principal); color: var(--ds-text); }
.chat-page__header { display: flex; flex: none; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
.chat-page__header h1 { margin: 0 0 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.chat-page__header p { margin: 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.chat-page__tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); }
/* Três blocos com a mesma altura: cada um rola por dentro. */
.chat-page__columns { position: relative; display: flex; flex: 1; gap: var(--ds-space-4); min-height: 0; }
.chat-page__list { flex: 0 0 clamp(290px, 31%, 380px); min-width: 0; }
.is-alone .chat-page__list { flex: 1; }
.chat-page__main { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
.chat-page__side { flex: 0 0 320px; min-height: 0; }
.chat-page__side.is-floating { position: absolute; z-index: 30; top: 0; right: 0; bottom: 0; width: 320px; border-radius: 16px; box-shadow: var(--ds-shadow-xl); }
.chat-page__center { display: flex; flex: 1; align-items: center; justify-content: center; min-height: 0; border-radius: 16px; background: var(--ds-surface-subtle); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.chat-page__blocked { display: flex; flex: 1; align-items: center; justify-content: center; }
.chat-panel-enter-active, .chat-panel-leave-active { transition: transform var(--ds-duration-base) var(--ds-ease-out), opacity var(--ds-duration-base) ease; }
.chat-panel-enter-from, .chat-panel-leave-to { transform: translateX(16px); opacity: 0; }

/* O botão da Lia cobria o campo de digitar e o enviar: some enquanto o chat está na tela. */
:global(body.chat-page-open .lia-launcher-area) { display: none; }

@media (max-width: 1024px) { .chat-page { padding: var(--ds-space-4); } }
/* Celular: a lista e a conversa ocupam a tela inteira, uma de cada vez. */
@media (max-width: 768px) {
  /* A lista passa por trás da barra de vidro; a folga dela fica no fim da rolagem. */
  :global(.app-layout .main-content.has-tab-bar:has(.chat-page)) { padding-bottom: 0; }
  .chat-page { gap: var(--ds-space-2); padding: 0; }
  .chat-page__header { padding: 1.25rem var(--ds-space-4) 0; }
  .chat-page__new { height: var(--ds-control-height-md); }
  .chat-page__rest { display: none; }
  .chat-page__list { flex: 1; }
  .chat-page:not(.has-active) .chat-page__main, .has-active .chat-page__header, .has-active .chat-page__list { display: none; }
}
@media (prefers-reduced-motion: reduce) { .chat-panel-enter-active, .chat-panel-leave-active { transition: none; } }
</style>
