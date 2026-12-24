<script setup>
// Marketing → Chat: 3 colunas (conversas · conversa · dados do cliente). No celular: lista → conversa
// em tela cheia → dados do cliente em BottomSheet. ?c=<id> abre uma conversa (vindo do balão).
// Docs: docs/chat-whatsapp.md
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bug, MessageSquarePlus, Tag, WifiOff, Zap } from 'lucide-vue-next'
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
const wide = useMedia('(min-width: 1280px)')

const PANEL_KEY = 'chat:panel-open'
const panelPref = ref(localStorage.getItem(PANEL_KEY) === '1') // fechado até a pessoa abrir, como no WhatsApp
const panelOpen = computed(() => (mobile.value ? sheetOpen.value : panelPref.value))
const sheetOpen = ref(false)
const drawer = ref('') // new | tags | quick
const conversationRef = ref(null)

const activeId = computed(() => (typeof route.query.c === 'string' ? route.query.c : null))
const active = computed(() => (activeId.value ? chat.conversations.find(c => c.id === activeId.value) || chat.active : null))

function select(id) {
  if (id === activeId.value) return
  router.replace({ query: { ...route.query, c: id } })
}
function back() {
  const { c, ...rest } = route.query
  router.replace({ query: rest })
}
function togglePanel() {
  if (mobile.value) { sheetOpen.value = !sheetOpen.value; return }
  panelPref.value = !panelPref.value
  localStorage.setItem(PANEL_KEY, panelPref.value ? '1' : '0')
}

watch(activeId, id => {
  sheetOpen.value = false
  chat.open(id)
}, { immediate: true })

// Esc fecha o painel do cliente/folha no celular.
function onKey(event) {
  if (event.key !== 'Escape' || drawer.value) return
  if (sheetOpen.value) sheetOpen.value = false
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
  sheetOpen.value = false
  conversationRef.value?.openMedia?.(message)
}
const canManageAny = computed(() => chat.can('chat.read'))
</script>

<template>
  <div class="chat-page" :class="{ 'has-active': !!activeId, 'is-mobile': mobile }">
    <div v-if="chat.denied" class="chat-page__blocked">
      <ChatEmpty title="Chat indisponível" text="Seu perfil não tem acesso às conversas do WhatsApp. Peça ao gerente da clínica para liberar." illustration="conversations" />
    </div>

    <template v-else>
      <div class="chat-page__col chat-page__list">
        <div class="chat-page__title">
          <div>
            <h1>Conversas</h1>
            <p v-if="!chat.whatsappConnected" class="chat-page__status is-off"><WifiOff :size="13" aria-hidden="true" /> WhatsApp desconectado</p>
          </div>
          <div class="chat-page__tools">
          <button v-if="chat.can('chat.send')" type="button" class="chat-page__icon" aria-label="Nova conversa" title="Nova conversa" @click="drawer = 'new'"><MessageSquarePlus :size="20" aria-hidden="true" /></button>
          <AppDropdownActions v-if="canManageAny" menu-width="220px">
            <template #default="{ close }">
              <button type="button" class="dropdown-item" @click="close(); drawer = 'tags'"><Tag :size="14" />Tags</button>
              <button type="button" class="dropdown-item" @click="close(); drawer = 'quick'"><Zap :size="14" />Respostas rápidas</button>
              <button v-if="chat.can('chat.debug')" type="button" class="dropdown-item" @click="close(); router.push({ name: 'marketing-chat-debug' })"><Bug :size="14" />Depuração</button>
            </template>
          </AppDropdownActions>
          </div>
        </div>
        <ChatConversationList :active-id="activeId" @select="select" />
      </div>

      <div class="chat-page__col chat-page__main">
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
        <div v-else-if="activeId && chat.thread(activeId).error" class="chat-page__center">
          <ChatEmpty title="Conversa não encontrada" :text="chat.thread(activeId).error" illustration="select" />
        </div>
        <div v-else-if="activeId" class="chat-page__center" aria-busy="true">
          <p class="chat-page__loading">Abrindo a conversa…</p>
        </div>
        <div v-else-if="!mobile" class="chat-page__center">
          <ChatEmpty title="WhatsApp da clínica" text="Escolha uma conversa para ler e responder sem sair do Agenda Doutor." illustration="select" />
        </div>
      </div>

      <transition name="chat-panel">
        <div v-if="!mobile && activeId && active && panelOpen" class="chat-page__col chat-page__side" :class="{ 'is-overlay': !wide }">
          <ChatContactPanel :conversation="active" @schedule="conversationRef?.schedule()" @close="togglePanel" @open-media="openMediaFromPanel" @manage-tags="drawer = 'tags'" />
        </div>
      </transition>
    </template>

    <BottomSheet v-if="mobile && sheetOpen && active" title="Dados do cliente" @close="sheetOpen = false">
      <ChatContactPanel :conversation="active" :show-close="false" @schedule="sheetOpen = false; conversationRef?.schedule()" @open-media="openMediaFromPanel" @manage-tags="sheetOpen = false; drawer = 'tags'" />
    </BottomSheet>

    <ChatNewConversationDrawer v-if="drawer === 'new'" @close="drawer = ''" @created="select" />
    <ChatTagsDrawer v-if="drawer === 'tags'" @close="drawer = ''" />
    <ChatQuickRepliesDrawer v-if="drawer === 'quick'" @close="drawer = ''" />
  </div>
</template>

<style scoped>
.chat-page { position: relative; display: flex; height: 100%; min-height: 0; overflow: hidden; background: var(--ds-surface); }
.chat-page__col { min-height: 0; min-width: 0; display: flex; flex-direction: column; }
.chat-page__list { flex: 0 0 400px; width: 400px; border-right: 1px solid var(--ds-border); }
.chat-page__main { flex: 1; min-width: 0; }
.chat-page__side { flex: 0 0 320px; width: 320px; border-left: 1px solid var(--ds-border); }
.chat-page__side.is-overlay { position: absolute; top: 0; right: 0; bottom: 0; width: 320px; z-index: 30; box-shadow: var(--ds-shadow-xl); background: var(--ds-surface); }
.chat-page__tools { display: flex; align-items: center; gap: var(--ds-space-1); }
.chat-page__icon { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-secondary); cursor: pointer; }
.chat-page__icon:hover { background: var(--ds-surface-subtle); }
.chat-page__icon:focus-visible { outline: 2px solid var(--ds-border-focus); }
.chat-page__title { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); padding: var(--ds-space-4) var(--ds-space-4) 0; }
.chat-page__title h1 { margin: 0; font-size: var(--ds-font-xl); font-weight: 700; color: var(--ds-text); }
.chat-page__status { display: flex; align-items: center; gap: 4px; margin: 2px 0 0; font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-page__status.is-off { color: var(--ds-warning-text); font-weight: 600; }
.chat-page__center { flex: 1; display: flex; align-items: center; justify-content: center; background: var(--ds-chat-bar); }
.chat-page__loading { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.chat-page__blocked { flex: 1; display: flex; align-items: center; justify-content: center; }
.chat-panel-enter-active, .chat-panel-leave-active { transition: transform var(--ds-duration-base) var(--ds-ease-out), opacity var(--ds-duration-base) ease; }
.chat-panel-enter-from, .chat-panel-leave-to { transform: translateX(16px); opacity: 0; }

/* Lia sobe acima da barra de digitação enquanto o chat está aberto em tela cheia. */
:global(body.chat-page-open .lia-launcher-area) { bottom: 6.5rem; }

@media (max-width: 1279px) {
  .chat-page__list { flex-basis: 360px; width: 360px; }
}
@media (max-width: 1024px) {
  .chat-page__list { flex-basis: 320px; width: 320px; }
}
@media (max-width: 768px) {
  .chat-page__list { flex: 1 1 auto; width: auto; border-right: 0; }
  .chat-page__main { display: none; }
  .chat-page.has-active .chat-page__list { display: none; }
  .chat-page.has-active .chat-page__main { display: flex; }
  :global(body.chat-page-open .lia-launcher-area) { bottom: 5.5rem; }
}
@media (prefers-reduced-motion: reduce) {
  .chat-panel-enter-active, .chat-panel-leave-active { transition: none; }
}
</style>
