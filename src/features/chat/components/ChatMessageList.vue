<script setup>
// Mensagens da conversa: grupos por dia, rolagem infinita para cima mantendo a posição,
// botão "novas mensagens" com contador e anúncio aria-live das recebidas.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowDown, RefreshCw } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ChatMessage from './ChatMessage.vue'
import { dayKey, dayLabel } from '../chatFormat'

const props = defineProps({
  conversationId: { type: String, required: true },
  thread: { type: Object, required: true },
  typingName: { type: String, default: '' },
  canReply: { type: Boolean, default: true },
  meId: { type: String, default: null },
})
const emit = defineEmits(['load-older', 'ask-phone', 'reload', 'reply', 'retry', 'open-media', 'at-bottom'])

const scroller = ref(null)
const atBottom = ref(true)
const unseen = ref(0)
const announce = ref('')
const GAP_MS = 5 * 60 * 1000

// Mensagens que chegaram com a conversa já aberta entram com animação de balão (as do histórico não).
// Cada mensagem anima uma única vez: "vista" guarda id e clientMessageId, então a troca da otimista pela
// resposta do servidor (id novo, mesmo clientMessageId) não repete a animação.
const seen = new Set()
let armed = false
const fresh = ref(new Set())
const markFresh = key => {
  fresh.value = new Set(fresh.value).add(key)
  setTimeout(() => { const next = new Set(fresh.value); next.delete(key); fresh.value = next }, 900)
}

const groups = computed(() => {
  const out = []
  let current = null
  let prev = null
  for (const m of props.thread.items) {
    const key = m._local ? dayKey(new Date().toISOString()) : dayKey(m.sentAt)
    if (!current || current.key !== key) {
      current = { key, label: dayLabel(m.sentAt || new Date().toISOString()), items: [] }
      out.push(current)
      prev = null
    }
    const first = !prev
      || prev.direction !== m.direction
      || (m.direction === 'outbound' && (prev.source !== m.source || prev.sentBy?.id !== m.sentBy?.id))
      || new Date(m.sentAt) - new Date(prev.sentAt) > GAP_MS
    current.items.push({ m, first, key: m.clientMessageId || m.id })
    prev = m
  }
  return out
})

function isNearBottom() {
  const el = scroller.value
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80
}
function scrollToBottom(smooth = false) {
  const el = scroller.value
  if (!el) return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduce ? 'smooth' : 'auto' })
  unseen.value = 0
}

let ticking = false
function onScroll() {
  if (ticking) return
  ticking = true
  requestAnimationFrame(() => {
    ticking = false
    const el = scroller.value
    if (!el) return
    atBottom.value = isNearBottom()
    if (atBottom.value) unseen.value = 0
    emit('at-bottom', atBottom.value)
    if (el.scrollTop < 120 && props.thread.nextBefore && !props.thread.loadingOlder) loadOlder()
    else if (el.scrollTop < 120 && !atBottom.value && !props.thread.nextBefore && props.thread.phone === 'idle') emit('ask-phone')
  })
}

let loadingPage = false
async function loadOlder() {
  loadingPage = true
  const el = scroller.value
  const before = el.scrollHeight
  const top = el.scrollTop
  const loaded = await new Promise(resolve => emit('load-older', resolve))
  if (loaded) {
    await nextTick()
    el.scrollTop = top + (el.scrollHeight - before)
  }
  loadingPage = false
}

// Mensagens antigas chegando em tempo real entram acima: a que a pessoa está lendo não sai do lugar.
watch(() => props.thread.items.length, async () => {
  const el = scroller.value
  if (!el || atBottom.value || loadingPage) return
  const top = el.getBoundingClientRect().top
  const reading = [...el.querySelectorAll('[data-id]')].find(node => node.getBoundingClientRect().bottom > top)
  if (!reading) return
  const offset = reading.getBoundingClientRect().top
  await nextTick()
  if (reading.isConnected) el.scrollTop += reading.getBoundingClientRect().top - offset
})

// Novas mensagens no fim: rola se já estava embaixo ou se fui eu que enviei.
watch(() => props.thread.items[props.thread.items.length - 1], async (last, previous) => {
  if (!last || last === previous || last.id === previous?.id) return
  const mine = last.direction === 'outbound'
  const isNew = !seen.has(last.id) && !(last.clientMessageId && seen.has(last.clientMessageId))
  seen.add(last.id)
  if (last.clientMessageId) seen.add(last.clientMessageId)
  if (isNew && armed && previous && props.thread.loaded) markFresh(last.clientMessageId || last.id)
  const stick = atBottom.value || (mine && last._local)
  if (last.direction === 'inbound' && last.id !== previous?.id) announce.value = 'Nova mensagem recebida.'
  await nextTick()
  if (stick) scrollToBottom(!!previous)
  else if (!mine) unseen.value += 1
})

// Primeira carga e troca de conversa: vai para o fim.
watch(() => [props.conversationId, props.thread.loaded], async ([, loaded], old) => {
  if (old && old[0] !== props.conversationId) armed = false // só anima de novo depois do histórico carregar
  if (!loaded) return
  if (old && old[0] === props.conversationId && old[1]) return
  unseen.value = 0
  seen.clear()
  for (const m of props.thread.items) { seen.add(m.id); if (m.clientMessageId) seen.add(m.clientMessageId) }
  await nextTick()
  scrollToBottom()
  armed = true
}, { immediate: true })


const typingVisible = computed(() => !!props.typingName)
watch(typingVisible, async v => { if (v && atBottom.value) { await nextTick(); scrollToBottom(true) } })

function jumpTo(id) {
  const el = scroller.value?.querySelector(`[data-id="${CSS.escape(id)}"]`)
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el.classList.add('is-flash')
  setTimeout(() => el.classList.remove('is-flash'), 1400)
}

// Imagens carregando depois mudam a altura: mantém colado embaixo se estava embaixo.
let resizeObserver = null
onMounted(() => {
  if (typeof ResizeObserver === 'undefined') return
  let lastHeight = 0
  resizeObserver = new ResizeObserver(() => {
    const el = scroller.value
    if (!el) return
    if (atBottom.value && el.scrollHeight !== lastHeight) el.scrollTop = el.scrollHeight
    lastHeight = el.scrollHeight
  })
  const inner = scroller.value?.firstElementChild
  if (inner) resizeObserver.observe(inner)
})
onBeforeUnmount(() => resizeObserver?.disconnect())

defineExpose({ scrollToBottom })
</script>

<template>
  <div class="chat-messages">
    <div ref="scroller" class="chat-messages__scroll ds-scroll" tabindex="0" role="log" aria-label="Mensagens da conversa" @scroll.passive="onScroll">
      <div class="chat-messages__inner">
        <div v-if="thread.loading && !thread.items.length" class="chat-messages__skeleton" aria-busy="true" aria-label="Carregando mensagens">
          <div v-for="n in 6" :key="n" class="chat-messages__sk" :class="{ 'is-out': n % 2 === 0 }">
            <AppSkeleton :width="`${40 + ((n * 17) % 35)}%`" height="44px" border-radius="14px" />
          </div>
        </div>

        <div v-else-if="thread.error && !thread.items.length" class="chat-messages__state" role="alert">
          <RefreshCw :size="22" aria-hidden="true" />
          <p>{{ thread.error }}</p>
          <AppButton variant="outline" @click="emit('reload')">Tentar de novo</AppButton>
        </div>

        <template v-else>
          <div v-if="thread.loadingOlder" class="chat-messages__older">Carregando mensagens antigas…</div>
          <div v-else-if="!thread.nextBefore && thread.items.length" class="chat-messages__start" role="status">
            <template v-if="thread.phone === 'asking'">Buscando mensagens antigas no celular da clínica…</template>
            <template v-else>
              <span v-if="thread.phone === 'empty'">Não chegou nada mais antigo. Se faltar algo, abra o WhatsApp no celular da clínica.</span>
              <button type="button" class="chat-messages__more" @click="emit('ask-phone')">{{ thread.phone === 'empty' ? 'Buscar de novo' : 'Carregar mensagens antigas' }}</button>
            </template>
          </div>
          <p v-if="!thread.items.length && thread.loaded" class="chat-messages__start">Nenhuma mensagem ainda. Escreva a primeira abaixo.</p>

          <section v-for="g in groups" :key="g.key" class="chat-messages__day" :aria-label="g.label">
            <div class="chat-messages__day-label"><span>{{ g.label }}</span></div>
            <ChatMessage
              v-for="{ m, first, key } in g.items"
              :key="key"
              :message="m"
              :first="first"
              :fresh="fresh.has(key)"
              :can-reply="canReply"
              :me-id="meId"
              @reply="emit('reply', $event)"
              @retry="emit('retry', $event)"
              @open-media="emit('open-media', $event)"
              @jump="jumpTo"
            />
          </section>

          <div v-if="typingName" class="chat-messages__typing" role="status">
            <span class="chat-messages__dots" aria-hidden="true"><i /><i /><i /></span>
            <span class="chat-messages__typing-text">{{ typingName }} está digitando…</span>
          </div>
        </template>
      </div>
    </div>

    <transition name="ds-fade">
      <button v-if="!atBottom && thread.items.length" type="button" class="chat-messages__new" :aria-label="unseen ? `${unseen} novas mensagens. Ir para o fim` : 'Ir para o fim da conversa'" @click="scrollToBottom(true)">
        <ArrowDown :size="16" aria-hidden="true" />
        <span v-if="unseen">{{ unseen > 99 ? '99+' : unseen }} {{ unseen === 1 ? 'nova' : 'novas' }}</span>
      </button>
    </transition>
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </div>
</template>

<style scoped>
.chat-messages { position: relative; isolation: isolate; flex: 1; min-height: 0; display: flex; flex-direction: column; background: var(--ds-chat-bg); }
/* Papel de parede estilo WhatsApp: ícones e a marca repetidos sem fim. É uma máscara, então a cor vem do token (claro e escuro). */
.chat-messages::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background-color: var(--ds-chat-doodle);
  -webkit-mask: url('@/assets/chat/chat-doodle.svg') 0 0 / 384px 384px repeat;
  mask: url('@/assets/chat/chat-doodle.svg') 0 0 / 384px 384px repeat;
  pointer-events: none;
}
.chat-messages__scroll { flex: 1; min-height: 0; overflow-x: hidden; overflow-y: auto; overflow-anchor: none; }
.chat-messages__scroll:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.chat-messages__inner { display: flex; min-width: 0; flex-direction: column; padding: var(--ds-space-4) clamp(var(--ds-space-5), 6%, 72px) var(--ds-space-3); min-height: 100%; justify-content: flex-end; }
.chat-messages__day-label { position: sticky; top: var(--ds-space-2); z-index: 2; display: flex; justify-content: center; margin: var(--ds-space-3) 0 var(--ds-space-1); pointer-events: none; }
.chat-messages__day-label span { padding: 5px var(--ds-space-3); border-radius: var(--ds-radius-sm); background: var(--ds-surface); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-secondary); box-shadow: var(--ds-shadow-xs); }
.chat-messages__older, .chat-messages__start { margin: var(--ds-space-2) 0; text-align: center; font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-messages__more { display: block; min-height: 36px; margin: var(--ds-space-1) auto 0; padding: 0 var(--ds-space-3); border: 0; border-radius: var(--ds-radius-full); background: var(--ds-surface); color: var(--azul-principal); font: inherit; font-weight: 600; cursor: pointer; box-shadow: var(--ds-shadow-xs); }
.chat-messages__more:focus-visible { outline: 2px solid var(--ds-border-focus); }
.chat-messages__skeleton { display: flex; flex-direction: column; gap: var(--ds-space-3); }
.chat-messages__sk { display: flex; }
.chat-messages__sk.is-out { justify-content: flex-end; }
.chat-messages__state { margin: auto; display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-3); max-width: 320px; text-align: center; color: var(--ds-text-muted); font-size: var(--ds-font-sm); }
.chat-messages__state p { margin: 0; }
.chat-messages__typing { display: flex; align-items: center; gap: var(--ds-space-2); margin-top: var(--ds-space-2); font-size: var(--ds-font-xs); color: var(--ds-text-secondary); animation: chat-typing-in 0.22s var(--ds-ease-out) both; }
.chat-messages__typing-text { padding: 2px var(--ds-space-2); border-radius: var(--ds-radius-full); background: var(--ds-surface); box-shadow: var(--ds-shadow-xs); }
.chat-messages__dots { position: relative; display: inline-flex; gap: 4px; padding: 11px 13px; border-radius: var(--ds-radius-lg); border-top-left-radius: var(--ds-radius-xs); background: var(--ds-chat-in-bg); border: 1px solid var(--ds-chat-in-border); box-shadow: var(--ds-shadow-xs); }
@keyframes chat-typing-in { from { opacity: 0; transform: translateY(6px) scale(0.96); } to { opacity: 1; transform: none; } }
.chat-messages__dots i { width: 6px; height: 6px; border-radius: 50%; background: var(--ds-text-subtle); animation: chat-dot 1.2s infinite ease-in-out; }
.chat-messages__dots i:nth-child(2) { animation-delay: 0.15s; }
.chat-messages__dots i:nth-child(3) { animation-delay: 0.3s; }
@keyframes chat-dot { 0%, 80%, 100% { opacity: 0.3; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-3px); } }
.chat-messages__new {
  position: absolute;
  right: var(--ds-space-5);
  bottom: var(--ds-space-4);
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  min-height: 36px;
  padding: 0 var(--ds-space-3);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-full);
  background: var(--ds-surface);
  color: var(--azul-principal);
  font: inherit;
  font-size: var(--ds-font-sm);
  font-weight: 700;
  box-shadow: var(--ds-shadow-md);
  cursor: pointer;
}
:deep(.chat-msg.is-flash .chat-msg__bubble) { box-shadow: var(--ds-ring); }
@media (max-width: 768px) { .chat-messages__inner { padding: var(--ds-space-3); } }
@media (prefers-reduced-motion: reduce) { .chat-messages__dots i { animation: none; opacity: 0.6; } .chat-messages__typing { animation: none; } }
</style>
