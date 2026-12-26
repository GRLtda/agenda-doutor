<script setup lang="ts">
// A conversa do WhatsApp do lado do paciente: a clínica no alto e os balões dela chegando à esquerda.
import { nextTick, onMounted, ref, watch } from 'vue'
import { formatText } from '@/features/chat/chatFormat'
import { initials } from '@/utils/patientSituation'

interface Bubble { key: string; day?: string; time?: string; title?: string; content: string; footer?: string; buttons?: string[]; isOff?: boolean }
const props = defineProps<{ clinic: { name?: string; logoUrl?: string }; bubbles: Bubble[]; current?: string; offText?: string }>()
const brokenLogo = ref('')
const body = ref<HTMLElement | null>(null)

/** Leva até o balão escolhido, sem mexer na página. */
async function reach(behavior: ScrollBehavior) {
  await nextTick()
  const bubble = body.value?.querySelector<HTMLElement>('.is-current')
  if (!bubble || !body.value?.scrollTo) return
  const spare = (body.value.clientHeight - bubble.offsetHeight) / 2
  body.value.scrollTo({ top: bubble.offsetTop - Math.max(40, spare), behavior })
}
onMounted(() => reach('auto'))
watch(() => props.current, () => reach('smooth'))
</script>

<template>
  <div class="phone-chat">
    <header>
      <img v-if="clinic.logoUrl && brokenLogo !== clinic.logoUrl" :src="clinic.logoUrl" alt="" @error="brokenLogo = clinic.logoUrl" />
      <span v-else aria-hidden="true">{{ initials(clinic.name) }}</span>
      <strong>{{ clinic.name || 'Sua clínica' }}</strong>
    </header>
    <div ref="body" class="body" tabindex="0" role="region" aria-label="Como a mensagem chega no WhatsApp">
      <TransitionGroup name="bubble">
        <div v-for="bubble in bubbles" :key="bubble.key" class="message" :class="{ 'is-current': bubble.key === current, 'is-off': bubble.isOff }">
          <small v-if="bubble.day" class="day">{{ bubble.day }}</small>
          <div class="bubble">
            <p v-if="bubble.title" class="title">{{ bubble.title }}</p>
            <p class="text"><template v-for="(part, i) in formatText(bubble.content)" :key="i"><span :class="{ bold: part.bold, italic: part.italic, strike: part.strike, link: part.type === 'link' }">{{ part.value }}</span></template></p>
            <p v-if="bubble.footer" class="footer">{{ bubble.footer }}</p>
            <time v-if="bubble.time">{{ bubble.time }}</time>
            <ul v-if="bubble.buttons?.length"><li v-for="button in bubble.buttons" :key="button">{{ button }}</li></ul>
          </div>
          <small v-if="bubble.isOff" class="off">{{ offText || 'Desligada: não chega ao paciente' }}</small>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
.phone-chat { flex: 1 1 0; display: flex; flex-direction: column; min-height: 0; font-family: var(--fonte-principal); color: var(--ds-text); }
header { display: flex; flex: none; align-items: center; gap: var(--ds-space-3); padding: 10px var(--ds-space-4); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface); }
header :is(img, span) { flex: none; width: 36px; height: 36px; border-radius: 50%; }
header img { object-fit: cover; }
header span { display: grid; place-items: center; background: var(--ds-surface-brand); font-size: var(--ds-font-sm); font-weight: 600; color: var(--azul-principal); }
header strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-base); font-weight: 600; }

/* Mesmo papel de parede do chat da clínica. */
.body { position: relative; flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: var(--ds-space-4) var(--ds-space-4) var(--ds-space-6) var(--ds-space-5); background: var(--ds-chat-bg); }
.body:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.message { display: flex; flex-direction: column; align-items: flex-start; }
.message + .message { margin-top: var(--ds-space-5); }
.day { align-self: center; margin-bottom: var(--ds-space-3); padding: 4px var(--ds-space-3); border-radius: var(--ds-radius-sm); background: var(--ds-surface); font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-muted); box-shadow: 0 1px 1px rgb(11 20 26 / .08); }
.bubble { position: relative; box-sizing: border-box; min-width: 96px; max-width: min(88%, 420px); padding: 8px 10px; border: 1px solid transparent; border-radius: 0 10px 10px; background: var(--ds-chat-in-bg); box-shadow: 0 1px 1px rgb(11 20 26 / .13); transition: box-shadow var(--ds-duration-base) ease; }
.bubble::before { content: ''; position: absolute; top: -1px; left: -9px; width: 9px; height: 13px; background: inherit; clip-path: polygon(100% 0, 0 0, 100% 100%); }
.message.is-current:not(:only-child, .is-off) .bubble { border-radius: 10px; box-shadow: 0 0 0 2px var(--azul-principal); }
.message.is-off .bubble { border-radius: 10px; border: 1px dashed var(--ds-text-subtle); box-shadow: none; }
:is(.is-off, .is-current:not(:only-child)) .bubble::before { display: none; }
.off { margin-top: 6px; font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-muted); }
p { margin: 0; overflow-wrap: anywhere; }
.title { margin-bottom: 2px; font-size: var(--ds-font-base); font-weight: 700; }
.text { white-space: pre-wrap; font-size: var(--ds-font-base); line-height: 1.45; }
.bold { font-weight: 700; }
.italic { font-style: italic; }
.strike { text-decoration: line-through; }
.link { color: var(--azul-principal); }
.footer { margin-top: 4px; font-size: var(--ds-font-xs); color: var(--ds-chat-meta); }
time { display: block; margin-top: 2px; font-size: 11px; line-height: 1.3; text-align: right; font-variant-numeric: tabular-nums; color: var(--ds-chat-meta); }
ul { margin: 6px -10px -8px; padding: 0; list-style: none; }
li { display: grid; place-items: center; min-height: 40px; padding: 6px var(--ds-space-3); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-base); font-weight: 500; text-align: center; color: var(--azul-principal); }

.bubble-enter-active { transition: opacity var(--ds-duration-slow) var(--ds-ease-out), transform var(--ds-duration-slow) var(--ds-ease-out); }
.bubble-leave-active { transition: opacity var(--ds-duration-fast) ease; }
.bubble-enter-from { opacity: 0; transform: translate(-14px, 10px) scale(.94); transform-origin: left top; }
.bubble-leave-to { opacity: 0; }
@container (max-width: 620px) { .phone-chat, .body { flex: none; } .body { overflow: visible; } }
@media (prefers-reduced-motion: reduce) { .bubble-enter-active, .bubble-leave-active { transition: none; } }
</style>
