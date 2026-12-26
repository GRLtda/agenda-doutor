<script setup>
// Balão flutuante do chat (todas as telas, menos Marketing → Chat). Fechado: botão com badge de
// não lidas e pulso suave. Aberto: painel compacto com lista → conversa. O painel só é baixado
// quando abre (componentes assíncronos), para não pesar a primeira carga do CRM.
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessageCircle, Maximize2, Volume2, VolumeX, WifiOff, X } from 'lucide-vue-next'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import ChatAvatar from './ChatAvatar.vue'
import { chatIcon } from '../chatIcons'
import { useChatStore } from '@/stores/chat'
import { useLiaStore } from '@/stores/lia'
import { useAuthStore } from '@/stores/auth'

const ChatConversationList = defineAsyncComponent(() => import('./ChatConversationList.vue'))
const ChatConversation = defineAsyncComponent(() => import('./ChatConversation.vue'))

const chat = useChatStore()
const lia = useLiaStore()
const route = useRoute()
const router = useRouter()

const open = ref(false)
const convId = ref(null)
const pulse = ref(false)
const panel = ref(null)
const trigger = ref(null)

const auth = useAuthStore()
// O chat nunca disputa a primeira pintura do CRM: começa quando o navegador está ocioso (no máximo 4 s depois)
// e, se a API do chat demorar, só o balão espera: nenhuma outra tela depende dele.
let startHandle = null
onMounted(() => {
  const start = () => { startHandle = null; if (auth.isAuthenticated) chat.init() }
  startHandle = typeof window.requestIdleCallback === 'function'
    ? { idle: window.requestIdleCallback(start, { timeout: 4000 }) }
    : { timer: setTimeout(start, 1500) }
})
onBeforeUnmount(() => {
  if (startHandle?.idle) window.cancelIdleCallback?.(startHandle.idle)
  if (startHandle?.timer) clearTimeout(startHandle.timer)
})
// Saiu da conta: fecha o socket e limpa conversas, contatos e notas da memória.
watch(() => auth.isAuthenticated, ok => {
  if (!ok) { open.value = false; convId.value = null; chat.teardown() } else chat.init()
})

const total = computed(() => {
  const s = chat.summary
  return s ? (s.mine || 0) + (s.unassigned || 0) + (s.unreadConversations || 0) : 0
})
const visible = computed(() => {
  if (!chat.enabled || route.name === 'marketing-chat' || route.meta?.layout?.fullscreen) return false
  // Sem WhatsApp e sem nenhuma conversa: o balão não tem o que mostrar.
  return chat.whatsappConnected || total.value > 0
})
const badge = computed(() => chat.unreadBadge)
const badgeText = computed(() => (badge.value > 99 ? '99+' : String(badge.value)))
const label = computed(() => (badge.value ? `Conversas do WhatsApp, ${badge.value} ${badge.value === 1 ? 'mensagem não lida' : 'mensagens não lidas'}` : 'Conversas do WhatsApp'))

// Pulso quando chega mensagem nova (a animação some com prefers-reduced-motion no CSS).
let pulseTimer = null
watch(badge, (now, before) => {
  if (now > (before || 0) && !open.value) {
    pulse.value = false
    requestAnimationFrame(() => { pulse.value = true })
    clearTimeout(pulseTimer)
    pulseTimer = setTimeout(() => { pulse.value = false }, 1600)
  }
})

// Aviso animado de mensagem nova: abrir leva direto para aquela conversa.
function openNotice(notice) {
  chat.dismissIncoming(notice.key)
  open.value = true
  select(notice.conversationId)
}

function toggle() {
  open.value = !open.value
}
function close() {
  open.value = false
  trigger.value?.focus()
}
function select(id) {
  convId.value = id
  chat.open(id)
}
function back() {
  convId.value = null
  chat.open(null)
}
function expand() {
  const id = convId.value
  open.value = false
  router.push({ name: 'marketing-chat', query: id ? { c: id } : {} })
}
watch(open, value => {
  document.body.classList.toggle('chat-widget-open', value) // esconde o botão da Lia
  if (!value) { chat.open(null); return }
  if (convId.value) chat.open(convId.value)
})
watch(() => route.fullPath, () => { if (open.value && window.innerWidth <= 768) open.value = false })

function onKey(event) {
  if (event.key === 'Escape' && open.value && !document.querySelector('dialog[open], .side-drawer')) close()
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.classList.remove('chat-widget-open')
  clearTimeout(pulseTimer)
})
</script>

<template>
  <div v-if="visible" class="chat-widget" :class="{ 'has-lia': lia.isAvailable, 'is-open': open }">
    <transition name="chat-widget-panel">
      <section v-if="open" ref="panel" class="chat-widget__panel" role="dialog" aria-label="Conversas do WhatsApp">
        <template v-if="!convId">
          <header class="chat-widget__head">
            <h2>Conversas</h2>
            <button type="button" class="chat-widget__icon" :aria-label="chat.soundOn ? 'Desligar o som de novas mensagens' : 'Ligar o som de novas mensagens'" :title="chat.soundOn ? 'Som ligado' : 'Som desligado'" @click="chat.setSound(!chat.soundOn)">
              <Volume2 v-if="chat.soundOn" :size="18" aria-hidden="true" /><VolumeX v-else :size="18" aria-hidden="true" />
            </button>
            <button type="button" class="chat-widget__icon" aria-label="Abrir em tela cheia" title="Abrir em tela cheia" @click="expand"><Maximize2 :size="18" aria-hidden="true" /></button>
            <button type="button" class="chat-widget__icon" aria-label="Fechar conversas" @click="close"><X :size="18" aria-hidden="true" /></button>
          </header>
          <div v-if="!chat.whatsappConnected" class="chat-widget__warn" role="status">
            <WifiOff :size="16" aria-hidden="true" />
            <span>O WhatsApp da clínica está desconectado.</span>
            <RouterLink to="/marketing/conexao" @click="open = false">Conectar em Marketing → Conexão</RouterLink>
          </div>
          <ChatConversationList compact class="chat-widget__list" @select="select" />
        </template>
        <ChatConversation
          v-else
          :key="convId"
          :conversation-id="convId"
          compact
          show-back
          :show-panel-toggle="false"
          @back="back"
          @close="close"
          @expand="expand"
          @toggle-panel="expand"
        />
      </section>
    </transition>

    <transition-group v-if="!open" name="chat-notice" tag="div" class="chat-widget__notices" role="status" aria-live="polite">
      <div v-for="n in chat.incoming" :key="n.key" class="chat-notice">
        <button type="button" class="chat-notice__main" :aria-label="`Nova mensagem de ${n.name}: ${n.text}. Abrir conversa`" @click="openNotice(n)">
          <span class="chat-notice__avatar"><ChatAvatar :name="n.name" :photo-url="n.photoUrl" :size="46" /></span>
          <span class="chat-notice__body">
            <strong class="chat-notice__name">{{ n.name }}</strong>
            <span class="chat-notice__text">
              <AnimatedIcon v-if="chatIcon(n.icon)" :name="chatIcon(n.icon)" :size="14" />
              <span>{{ n.text }}</span>
            </span>
          </span>
        </button>
        <button type="button" class="chat-notice__close" aria-label="Dispensar aviso" @click="chat.dismissIncoming(n.key)"><X :size="14" aria-hidden="true" /></button>
        <span class="chat-notice__bar" aria-hidden="true" />
      </div>
    </transition-group>

    <button
      ref="trigger"
      type="button"
      class="chat-widget__button"
      :class="{ 'is-pulse': pulse }"
      :aria-label="open ? 'Fechar conversas do WhatsApp' : label"
      :aria-expanded="open"
      @click="toggle"
    >
      <X v-if="open" :size="24" aria-hidden="true" />
      <MessageCircle v-else :size="26" aria-hidden="true" />
      <span v-if="badge && !open" class="chat-widget__badge" aria-hidden="true">{{ badgeText }}</span>
    </button>
    <span class="sr-only" aria-live="polite">{{ !open && badge ? label : '' }}</span>
  </div>
</template>

<style scoped>
.chat-widget { position: fixed; right: 1.5rem; bottom: 1.5rem; z-index: 3001; display: flex; flex-direction: column; align-items: flex-end; gap: var(--ds-space-3); pointer-events: none; }
/* Fica acima do botão da Lia, que mora no mesmo canto. */
/* Com a conversa aberta a Lia some e a janela usa o canto inteiro. */
.chat-widget.has-lia:not(.is-open) { bottom: 6rem; }
/* Formulário com botões presos embaixo: sobe para não cobrir o Salvar. */
@media (min-width: 769px) {
  :global(body:has(.main-content .takes-bottom) .chat-widget:not(.is-open)) { bottom: 5.5rem; }
  :global(body:has(.main-content .takes-bottom) .chat-widget.has-lia:not(.is-open)) { bottom: 10rem; }
}
:global(body.chat-widget-open .lia-launcher-area) { display: none; }
.chat-widget > * { pointer-events: auto; }
.chat-widget__button {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border: 0;
  border-radius: var(--ds-radius-full);
  background: var(--azul-principal);
  color: var(--branco);
  box-shadow: var(--ds-shadow-lg);
  cursor: pointer;
  transition: transform var(--ds-duration-fast) var(--ds-ease), box-shadow var(--ds-duration-base) ease;
}
.chat-widget__button:hover { transform: translateY(-2px); box-shadow: var(--ds-shadow-xl); }
.chat-widget__button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 3px; }
.chat-widget__button.is-pulse::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: 0 0 0 0 var(--azul-principal);
  animation: chat-widget-pulse 1.4s var(--ds-ease-out) 1;
}
@keyframes chat-widget-pulse { from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--azul-principal) 55%, transparent); } to { box-shadow: 0 0 0 18px transparent; } }
.chat-widget__badge {
  position: absolute;
  top: -2px;
  right: -2px;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border: 2px solid var(--ds-surface);
  border-radius: var(--ds-radius-full);
  background: var(--ds-red-500);
  color: var(--branco);
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}
.chat-widget__panel {
  display: flex;
  flex-direction: column;
  width: 400px;
  height: min(640px, calc(100dvh - 9rem));
  overflow: hidden;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-xl);
  background: var(--ds-surface);
  box-shadow: var(--ds-shadow-xl);
  transform-origin: bottom right;
}
.chat-widget__head { display: flex; align-items: center; gap: var(--ds-space-1); padding: var(--ds-space-3) var(--ds-space-2) 0 var(--ds-space-4); }
.chat-widget__head h2 { flex: 1; margin: 0; font-size: var(--ds-font-lg); font-weight: 700; color: var(--ds-text); }
.chat-widget__icon { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.chat-widget__icon:hover { background: var(--ds-surface-subtle); color: var(--ds-text); }
.chat-widget__icon:focus-visible { outline: 2px solid var(--ds-border-focus); }
.chat-widget__warn { display: flex; flex-wrap: wrap; align-items: center; gap: 4px var(--ds-space-2); margin: var(--ds-space-3) var(--ds-space-3) 0; padding: var(--ds-space-2) var(--ds-space-3); border: 1px solid var(--ds-warning-border); border-radius: var(--ds-radius-md); background: var(--ds-warning-bg); color: var(--ds-warning-text); font-size: var(--ds-font-sm); }
.chat-widget__warn a { color: inherit; font-weight: 700; }
.chat-widget__list { flex: 1; min-height: 0; }
.chat-widget__notices { position: relative; display: flex; flex-direction: column; align-items: flex-end; gap: var(--ds-space-2); width: min(340px, calc(100vw - 2rem)); }
.chat-notice {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-xl);
  background: var(--ds-surface);
  box-shadow: var(--ds-shadow-xl);
  transform-origin: bottom right;
}
.chat-notice__main { flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3) 0 var(--ds-space-3) var(--ds-space-3); border: 0; background: transparent; font: inherit; color: var(--ds-text); text-align: left; cursor: pointer; }
.chat-notice__main:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; border-radius: var(--ds-radius-xl); }
.chat-notice__avatar { position: relative; flex-shrink: 0; display: inline-flex; border-radius: var(--ds-radius-full); }
.chat-notice__avatar::after { content: ''; position: absolute; inset: -3px; border-radius: inherit; border: 2px solid var(--azul-principal); opacity: 0; animation: chat-notice-ring 1.2s var(--ds-ease-out) 0.15s 2; }
.chat-notice__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.chat-notice__name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-base); font-weight: 700; }
.chat-notice__text { display: flex; align-items: center; gap: 4px; min-width: 0; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.chat-notice__text span { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
.chat-notice__text svg { flex-shrink: 0; }
.chat-notice__close { align-self: flex-start; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; margin: 4px; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.chat-notice__close:hover { background: var(--ds-surface-subtle); color: var(--ds-text); }
.chat-notice__bar { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: var(--azul-principal); transform-origin: left; animation: chat-notice-bar 6s linear forwards; }
.chat-notice:hover .chat-notice__bar { animation-play-state: paused; }
.chat-notice-enter-active { transition: opacity 0.2s ease; animation: chat-notice-in 0.55s var(--ds-ease-out) both; }
.chat-notice-leave-active { position: absolute; right: 0; transition: opacity var(--ds-duration-fast) ease, transform var(--ds-duration-fast) ease; }
.chat-notice-leave-to { opacity: 0; transform: translateX(24px) scale(0.96); }
.chat-notice-move { transition: transform var(--ds-duration-base) var(--ds-ease-out); }
@keyframes chat-notice-in { 0% { opacity: 0; transform: translate(40px, 12px) scale(0.85); } 55% { opacity: 1; transform: translate(-4px, 0) scale(1.03); } 100% { opacity: 1; transform: none; } }
@keyframes chat-notice-ring { 0% { opacity: 0.8; transform: scale(0.9); } 100% { opacity: 0; transform: scale(1.35); } }
@keyframes chat-notice-bar { from { transform: scaleX(1); } to { transform: scaleX(0); } }
.chat-widget-panel-enter-active { transition: opacity var(--ds-duration-base) var(--ds-ease-out), transform var(--ds-duration-base) var(--ds-ease-out); }
.chat-widget-panel-leave-active { transition: opacity var(--ds-duration-fast) ease, transform var(--ds-duration-fast) ease; }
.chat-widget-panel-enter-from, .chat-widget-panel-leave-to { opacity: 0; transform: translateY(8px) scale(0.98); }

@media (max-width: 768px) {
  .chat-widget { right: 1rem; bottom: 1rem; }
  .chat-widget.has-lia:not(.is-open) { bottom: 5rem; }
  /* Tudo dentro do :global(): o que fica fora é descartado e a regra vira do body inteiro. */
  :global(body.has-floating-toolbar .chat-widget:not(.is-open)) { bottom: calc(var(--lia-toolbar-offset, 4.5rem) + 4rem); }
  .chat-widget__notices { width: calc(100vw - 2rem); }
  .chat-widget.is-open { inset: 0; right: 0; bottom: 0; gap: 0; }
  .chat-widget.is-open .chat-widget__button { display: none; }
  /* iPhone: sem esta folga o topo (voltar e fechar) fica atrás da hora e da câmera. */
  .chat-widget__panel { width: 100vw; height: 100dvh; padding-top: env(safe-area-inset-top, 0px); border: 0; border-radius: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .chat-widget__button, .chat-widget-panel-enter-active, .chat-widget-panel-leave-active { transition: none; }
  .chat-widget__button.is-pulse::after { animation: none; }
  .chat-notice-enter-active, .chat-notice__avatar::after { animation: none; }
  .chat-notice__bar { animation-duration: 6s; }
}
</style>
