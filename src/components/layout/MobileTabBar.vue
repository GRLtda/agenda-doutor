<script setup>
// Barra de vidro do celular (até 768px): telas principais, menu e o "+". Ver docs/barra-celular.md.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Ban, CalendarPlus, Menu, Plus, UserPlus } from 'lucide-vue-next'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import LiquidGlass from '@/components/global/LiquidGlass.vue'
import { useCrmStore } from '@/stores/crm'
import { useAuthStore } from '@/stores/auth'
import { usePermissionsStore } from '@/stores/permissions'
import { buildSidebarSections } from './sidebarSections'
import { activeTabIndex, buildMobileTabs } from './mobileTabs'

defineProps({ menuOpen: Boolean })
const emit = defineEmits(['menu', 'schedule', 'travel'])

const route = useRoute()
const router = useRouter()
const crm = useCrmStore()
const auth = useAuthStore()
const permissions = usePermissionsStore()
const can = key => permissions.can(key)

const tabs = computed(() => buildMobileTabs(buildSidebarSections({ can, canAny: keys => permissions.canAny(keys) })))
const active = computed(() => activeTabIndex(tabs.value, route.path))
// O mesmo aviso do item Marketing do menu, que no celular fica escondido.
const hasAlert = computed(() => permissions.canAny(['marketing.view', 'marketing.conexao']) && crm.status !== 'connected'
  && (crm.status === 'api_error' || Boolean(crm.connectionError) || Boolean(auth.user?.telemetry?.whatsapp?.requiresAttention)))

// --- Lente: fica na aba aberta, cresce no toque e segue o dedo ---
const row = ref(null)
const lens = ref(null)
const isPressed = ref(false)
const dragAt = ref(null) // centro da lente (px) enquanto o dedo arrasta
const slots = ref([]) // cada aba tem a largura do próprio nome, e a lente acompanha
let start = null
let swallowClick = false

const center = ({ x, width }) => x + width / 2
function measure() {
  slots.value = [...(row.value?.querySelectorAll('.tab') ?? [])].map(tab => ({ x: tab.offsetLeft, width: tab.offsetWidth }))
}
const lit = computed(() => (dragAt.value === null ? active.value
  : slots.value.reduce((best, item, i) => (Math.abs(center(item) - dragAt.value) < Math.abs(center(slots.value[best]) - dragAt.value) ? i : best), 0)))
const lensStyle = computed(() => {
  const item = slots.value[lit.value]
  return item && { width: `${item.width}px`, transform: `translateX(${dragAt.value === null ? item.x : dragAt.value - item.width / 2}px)` }
})
const at = event => Math.min(center(slots.value.at(-1)), Math.max(center(slots.value[0]), event.clientX - row.value.getBoundingClientRect().left))
function press(event) {
  if (event.button) return
  start = event.clientX
  swallowClick = false
  isPressed.value = true
}
function drag(event) {
  if (start === null) return
  if (dragAt.value === null && Math.abs(event.clientX - start) < 8) return
  if (dragAt.value === null) row.value.setPointerCapture(event.pointerId)
  dragAt.value = at(event)
}
function release(event) {
  if (dragAt.value !== null && event.type === 'pointerup') {
    swallowClick = true
    choose(lit.value)
  }
  start = null
  dragAt.value = null
  isPressed.value = false
}
function choose(index) {
  if (index === tabs.value.length) emit('menu')
  else router.push(tabs.value[index].to)
}
// Depois de arrastar, o navegador ainda dispara um clique na aba onde o dedo começou.
function guardClick(event) {
  if (!swallowClick) return
  swallowClick = false
  event.preventDefault()
  event.stopPropagation()
}
// No caminho ela estica, como uma gota.
watch(active, () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  lens.value?.animate?.([{ scale: '1' }, { scale: '1.16 .9', offset: 0.35 }, { scale: '.97 1.04', offset: 0.75 }, { scale: '1' }], { duration: 460, easing: 'ease-out' })
})

// A página entra pelo lado da aba escolhida; fora da barra, sobe de leve.
let last = active.value
watch(() => route.name, () => {
  emit('travel', Math.sign(active.value - last))
  last = active.value
}, { flush: 'post' })
watch(tabs, () => nextTick(measure))

// --- O "+" ---
const isAdding = ref(false)
const addButton = ref(null)
const actions = computed(() => [
  { text: 'Novo agendamento', icon: CalendarPlus, show: can('atendimentos.create'), run: () => emit('schedule') },
  { text: 'Novo paciente', icon: UserPlus, show: can('pacientes.create'), run: () => router.push('/pacientes/novo') },
  { text: 'Bloquear horário', icon: Ban, tone: 'danger', show: can('agenda.view') && can('agenda.bloqueios_manage'), run: () => router.push('/calendario?newBlock=1') },
].filter(({ show }) => show))
function pick(action) {
  isAdding.value = false
  action.run()
}
function onKey(event) {
  if (event.key !== 'Escape' || !isAdding.value) return
  isAdding.value = false
  addButton.value?.focus()
}
watch(() => route.fullPath, () => { isAdding.value = false })

// --- Espaço: o botão da Lia, o do chat e o fim da página sobem para não ficar atrás ---
const bar = ref(null)
const isTyping = ref(false) // com o teclado aberto a barra sairia em cima do campo
const isField = element => element?.matches?.('textarea, select, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="button"], [type="file"])')
const onFocus = event => { isTyping.value = isField(event.target) }
const onBlur = event => { isTyping.value = isField(event.relatedTarget) }
function reserve() {
  if (bar.value) document.body.style.setProperty('--lia-toolbar-offset', `${Math.round(bar.value.offsetHeight + parseFloat(getComputedStyle(bar.value).bottom))}px`)
}
let sizes
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined') {
    // O nome muda de largura quando a fonte termina de carregar.
    sizes = new ResizeObserver(measure)
    for (const element of [row.value, ...row.value.querySelectorAll('.tab')]) sizes.observe(element)
  }
  document.body.classList.add('has-floating-toolbar', 'has-tab-bar')
  reserve()
  addEventListener('resize', reserve)
  document.addEventListener('focusin', onFocus)
  document.addEventListener('focusout', onBlur)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  document.body.classList.remove('has-floating-toolbar', 'has-tab-bar')
  document.body.style.removeProperty('--lia-toolbar-offset')
  removeEventListener('resize', reserve)
  document.removeEventListener('focusin', onFocus)
  document.removeEventListener('focusout', onBlur)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <Transition name="veil"><div v-if="isAdding" class="veil" @click="isAdding = false"></div></Transition>
  <div ref="bar" class="tab-bar" :class="{ 'is-away': isTyping }" :inert="isTyping">
    <LiquidGlass class="capsule" :class="{ 'is-pressed': isPressed }">
      <nav
        ref="row" class="row" aria-label="Telas principais"
        @pointerdown="press" @pointermove="drag" @pointerup="release" @pointercancel="release" @click.capture="guardClick"
      >
        <span ref="lens" class="lens" :class="{ 'is-up': isPressed, 'is-dragged': dragAt !== null }" aria-hidden="true" :style="lensStyle"></span>
        <RouterLink v-for="(tab, index) in tabs" :key="tab.to" :to="tab.to" class="tab" :class="{ 'is-on': lit === index }" :aria-current="active === index ? 'page' : undefined" active-class="" exact-active-class="" draggable="false">
          <span class="icon"><AnimatedIcon :name="tab.icon" :size="23" /><i v-if="tab.to === '/' && auth.unreadCount" role="img" aria-label="Aviso novo"></i></span><span>{{ tab.text }}</span>
        </RouterLink>
        <button type="button" class="tab" :class="{ 'is-on': lit === tabs.length }" data-notice-anchor="mobile-menu" aria-haspopup="menu" :aria-expanded="menuOpen" @click="emit('menu')">
          <span class="icon"><Menu :size="23" :stroke-width="1.8" /><i v-if="hasAlert" role="img" aria-label="Erro no WhatsApp"></i></span><span>Menu</span>
        </button>
      </nav>
    </LiquidGlass>

    <div v-if="actions.length" class="add">
      <Transition name="grow">
        <LiquidGlass v-if="isAdding" frosted :radius="24" class="options" role="menu" aria-label="Adicionar">
          <button v-for="action in actions" :key="action.text" type="button" role="menuitem" :class="action.tone" @click="pick(action)">
            <component :is="action.icon" :size="20" /> {{ action.text }}
          </button>
        </LiquidGlass>
      </Transition>
      <button ref="addButton" type="button" class="plus" :class="{ 'is-open': isAdding }" :aria-label="isAdding ? 'Fechar' : 'Adicionar'" aria-haspopup="menu" :aria-expanded="isAdding" @click="isAdding = !isAdding"><Plus :size="26" /></button>
    </div>
  </div>
</template>

<style scoped>
/* Acima da página e abaixo de gavetas, menus, Lia e chat. */
.tab-bar { position: fixed; z-index: 950; left: 12px; right: 12px; bottom: max(12px, calc(env(safe-area-inset-bottom, 0px) - 8px)); display: flex; align-items: center; gap: 10px; max-width: 460px; margin: 0 auto; font-family: var(--fonte-principal); transition: transform 280ms var(--ds-ease-out), opacity 200ms ease; }
.tab-bar.is-away { transform: translateY(140%); opacity: 0; }
/* Formulário com os próprios botões embaixo (classe takes-bottom): a barra sai e eles ocupam o lugar dela. */
:global(body:has(.main-content .takes-bottom) .tab-bar) { visibility: hidden; transform: translateY(140%); opacity: 0; }

.capsule { flex: 1; min-width: 0; height: 64px; transition: transform 320ms cubic-bezier(.34, 1.5, .5, 1); }
.capsule.is-pressed { transform: scale(1.02); }
.row { position: relative; display: flex; height: 100%; margin: 0 5px; touch-action: none; user-select: none; -webkit-user-select: none; }

.lens { position: absolute; top: 5px; bottom: 5px; left: 0; border-radius: 99px; background: color-mix(in srgb, var(--azul-principal) 10%, transparent); transition: transform 440ms cubic-bezier(.34, 1.3, .5, 1), width 300ms var(--ds-ease-out), inset 260ms cubic-bezier(.34, 1.5, .5, 1), background-color 200ms ease, box-shadow 200ms ease; }
/* Levantada: vira vidro claro, com brilho na borda, e passa um pouco da barra. */
.lens.is-up { top: -4px; bottom: -4px; background: color-mix(in srgb, var(--branco) 45%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--branco) 90%, transparent), inset 0 -6px 12px -6px color-mix(in srgb, var(--azul-principal) 30%, transparent), 0 0 0 .5px color-mix(in srgb, var(--ds-slate-900) 14%, transparent), 0 8px 20px -6px color-mix(in srgb, var(--ds-slate-900) 26%, transparent); }
.lens.is-dragged { transition-duration: 90ms, 200ms, 260ms, 200ms, 200ms; transition-timing-function: ease-out; }

.tab { position: relative; display: flex; flex: 1 1 auto; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 56px; padding: 0 4px; border: 0; border-radius: 99px; background: none; font: inherit; font-size: 10.5px; font-weight: 500; line-height: 1.1; letter-spacing: -.01em; white-space: nowrap; text-decoration: none; color: var(--ds-slate-700); cursor: pointer; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; transition: color 200ms ease; }
.tab :deep(svg) { transition: transform 320ms cubic-bezier(.34, 1.5, .5, 1); }
.tab.is-on { color: var(--azul-principal); }
.tab.is-on :deep(svg) { transform: scale(1.06); }
.tab:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -5px; }
.icon { position: relative; display: grid; }
.icon i { position: absolute; top: -2px; right: -4px; width: 9px; height: 9px; border: 2px solid var(--branco); border-radius: 50%; background: var(--ds-red-500); }

.add { position: relative; flex-shrink: 0; }
.plus { display: grid; place-items: center; width: 58px; height: 58px; padding: 0; border: 0; border-radius: 50%; background: linear-gradient(180deg, var(--ds-brand-400), var(--azul-principal)); box-shadow: inset 0 1.5px 1px color-mix(in srgb, var(--branco) 55%, transparent), inset 0 -2px 4px color-mix(in srgb, var(--branco) 20%, transparent), 0 10px 24px -6px color-mix(in srgb, var(--azul-principal) 60%, transparent); color: var(--branco); cursor: pointer; -webkit-tap-highlight-color: transparent; transition: transform 320ms cubic-bezier(.34, 1.5, .5, 1); }
.plus:active { transform: scale(1.1); }
.plus:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 3px; }
.plus svg { transition: transform 320ms cubic-bezier(.34, 1.5, .5, 1); }
.plus.is-open svg { transform: rotate(135deg); }

.options { position: absolute; right: 0; bottom: calc(100% + 12px); display: grid; width: 232px; padding: 8px; transform-origin: calc(100% - 29px) calc(100% + 40px); }
.options button { position: relative; display: flex; align-items: center; gap: 12px; height: 50px; padding: 0 14px; border: 0; border-radius: 16px; background: none; font: inherit; font-size: 15px; font-weight: 500; text-align: left; color: var(--ds-text); cursor: pointer; -webkit-tap-highlight-color: transparent; }
.options button:active { background: color-mix(in srgb, var(--ds-slate-900) 7%, transparent); }
.options button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.options svg { color: var(--azul-principal); }
.options .danger svg { color: var(--ds-red-500); }

.veil { position: fixed; inset: 0; z-index: 940; background: color-mix(in srgb, var(--ds-slate-900) 16%, transparent); }
.veil-enter-active, .veil-leave-active { transition: opacity 200ms ease; }
.veil-enter-from, .veil-leave-to { opacity: 0; }
.grow-enter-active { transition: transform 380ms cubic-bezier(.34, 1.35, .5, 1), opacity 160ms ease; }
.grow-leave-active { transition: transform 180ms ease-in, opacity 160ms ease; }
.grow-enter-from, .grow-leave-to { opacity: 0; transform: scale(.3); }

@media (max-width: 359px) { .tab { min-width: 0; padding: 0; font-size: 9px; } .tab-bar { left: 8px; right: 8px; gap: 6px; } }
@media (prefers-reduced-motion: reduce) { .tab-bar, .capsule, .lens, .tab :deep(svg), .plus, .plus svg, .grow-enter-active, .grow-leave-active { transition: none; } }
</style>
