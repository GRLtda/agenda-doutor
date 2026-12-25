<script setup lang="ts">
/**
 * Menu do sistema: faixa fixa com as áreas (Clínica e CRM) e, ao lado, a Sidebar da área.
 * Minimizado, só a faixa fica; o menu abre por cima da tela com o mouse ou o clique na faixa.
 * Docs: docs/Design System/componentes.md#menu-em-duas-areas
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/global/AppIcon.vue'
import Sidebar from './Sidebar.vue'
import { areaOfPath } from './sidebarSections'
import type { SidebarArea } from './sidebarSections'
import { useSidebarSections } from './useSidebarSections'
import { useChatStore } from '@/stores/chat'
import { usePermissionsStore } from '@/stores/permissions'

const props = defineProps<{ collapsed?: boolean; mobileOpen?: boolean }>()
const emit = defineEmits<{ close: [] }>()

const OPEN_DELAY = 100
const CLOSE_DELAY = 200
const UNREAD_INTERVAL = 60_000

const route = useRoute()
const router = useRouter()
const chat = useChatStore()
const permissions = usePermissionsStore()
const { sections, hasWhatsappAlert } = useSidebarSections()

const root = ref<HTMLElement | null>(null)
const current = computed<SidebarArea>(() => areaOfPath(route.path))
// Área que o menu mostra: a da tela ou, enquanto a pessoa espia, a que ela apontou na faixa.
const shown = ref<SidebarArea>(current.value)
const peek = ref(false)
const last = reactive<Partial<Record<SidebarArea, string>>>({})

const areas = computed(() => ([
  { key: 'clinica', label: 'Clínica', icon: 'stethoscope' },
  { key: 'crm', label: 'CRM', icon: 'chat' },
] as const).filter(item => sections.value.some(section => section.area === item.key)))

const unread = computed(() => (permissions.can('chat.read') ? Number(chat.unreadBadge) || 0 : 0))
const crmLabel = computed(() => {
  if (unread.value) return `CRM, ${unread.value} ${unread.value === 1 ? 'mensagem não lida' : 'mensagens não lidas'}`
  return hasWhatsappAlert.value ? 'CRM, WhatsApp com problema' : 'CRM'
})

const isMobile = () => window.matchMedia('(max-width: 1024px)').matches

let timer: ReturnType<typeof setTimeout> | undefined
let keepOpen = false

function closePeek() {
  clearTimeout(timer)
  peek.value = false
  shown.value = current.value
}
function openPeek(area: SidebarArea) {
  clearTimeout(timer)
  shown.value = area
  peek.value = true
}
function onHover(area: SidebarArea) {
  if (!props.collapsed || isMobile()) return
  clearTimeout(timer)
  if (peek.value) shown.value = area
  else timer = setTimeout(() => openPeek(area), OPEN_DELAY)
}
function onLeave() {
  clearTimeout(timer)
  if (peek.value) timer = setTimeout(closePeek, CLOSE_DELAY)
}

function firstPath(area: SidebarArea) {
  const link = sections.value.find(section => section.area === area)?.links[0]
  return link?.to ?? link?.children?.[0]?.to ?? '/'
}
function choose(area: SidebarArea) {
  // No celular o menu ocupa a tela: tocar na área só troca a lista.
  if (isMobile()) { shown.value = area; return }
  if (props.collapsed) openPeek(area)
  if (area === current.value) return
  keepOpen = Boolean(props.collapsed)
  void router.push(last[area] ?? firstPath(area))
}

watch(() => route.path, path => {
  last[current.value] = path
  if (keepOpen) { keepOpen = false; shown.value = current.value; return }
  closePeek()
}, { immediate: true })
watch(() => [props.collapsed, props.mobileOpen], closePeek)

function onPointerDown(event: PointerEvent) {
  if (peek.value && !root.value?.contains(event.target as Node)) closePeek()
}
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !peek.value) return
  const active = document.activeElement
  if (active?.closest('.app-menu__slot')) root.value?.querySelector<HTMLElement>(`[data-area="${shown.value}"]`)?.focus()
  closePeek()
}

// Fora do chat o tempo real fica desligado: aqui só se consulta o total de não lidas, com a aba visível.
let unreadTimer: ReturnType<typeof setInterval> | undefined
function refreshUnread() {
  if (!document.hidden && permissions.can('chat.read')) void chat.refreshUnread()
}
watch(() => permissions.can('chat.read'), allowed => { if (allowed) refreshUnread() })

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('visibilitychange', refreshUnread)
  refreshUnread()
  unreadTimer = setInterval(refreshUnread, UNREAD_INTERVAL)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearInterval(unreadTimer)
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('visibilitychange', refreshUnread)
})
</script>

<template>
  <div ref="root" class="app-menu" :class="{ 'is-collapsed': collapsed, 'is-peek': peek }" @mouseleave="onLeave">
    <nav class="app-menu__rail" aria-label="Áreas do sistema">
      <button
        v-for="item in areas"
        :key="item.key"
        type="button"
        class="app-menu__area"
        :class="{ 'is-active': current === item.key, 'is-shown': shown === item.key }"
        :data-area="item.key"
        :aria-current="current === item.key || undefined"
        :aria-expanded="collapsed ? peek && shown === item.key : undefined"
        :aria-label="item.key === 'crm' ? crmLabel : item.label"
        :title="item.label"
        @mouseenter="onHover(item.key)"
        @click="choose(item.key)"
      >
        <AppIcon :name="item.icon" :size="20" />
        <span v-if="item.key === 'crm' && unread" class="app-menu__badge" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span>
        <span v-else-if="item.key === 'crm' && hasWhatsappAlert" class="app-menu__alert" aria-hidden="true"></span>
      </button>
    </nav>
    <div class="app-menu__slot" @mouseenter="peek && openPeek(shown)">
      <Sidebar class="app-menu__sidebar" :area="shown" @close="emit('close')" />
    </div>
  </div>
</template>

<style scoped>
.app-menu { display: flex; flex-shrink: 0; min-height: 0; background: var(--ds-surface); }
.app-menu__rail { position: relative; z-index: 1; display: flex; flex-shrink: 0; flex-direction: column; align-items: center; gap: 0.5rem; width: 60px; padding: 1.25rem 0 1rem; border-right: 1px solid var(--ds-slate-200); background: var(--ds-surface); }
.app-menu__area { position: relative; display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: 0; border-radius: 0.625rem; background: none; color: var(--ds-slate-500); cursor: pointer; transition: background-color 0.2s ease, color 0.2s ease; }
.app-menu__area:hover { background: var(--ds-slate-100); color: var(--azul-principal); }
.app-menu__area.is-active { background: var(--ds-indigo-50); color: var(--azul-principal); }
.app-menu__area:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.app-menu__badge { position: absolute; top: -4px; right: -6px; min-width: 20px; height: 20px; padding: 0 5px; border: 2px solid var(--ds-surface); border-radius: 999px; background: var(--ds-red-500); font-size: 0.65rem; font-weight: 700; line-height: 16px; text-align: center; color: var(--branco); }
.app-menu__alert { position: absolute; top: 4px; right: 4px; width: 8px; height: 8px; border-radius: 50%; background: var(--ds-red-500); }
.app-menu__slot { position: relative; width: 240px; }
.app-menu__slot .app-menu__sidebar { height: 100%; }

@media (min-width: 1025px) {
  .app-menu { position: relative; z-index: 20; }
  .app-menu__slot { transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1); }
  .app-menu__slot .app-menu__sidebar { position: absolute; inset: 0 auto 0 0; transition: opacity 0.16s ease, transform 0.16s ease, visibility 0.16s; }
  .is-collapsed .app-menu__slot { width: 0; }
  .is-collapsed .app-menu__sidebar { border-radius: 0 1rem 1rem 0; box-shadow: var(--ds-shadow-lg); visibility: hidden; opacity: 0; transform: translateX(-12px); }
  .is-collapsed.is-peek .app-menu__sidebar { visibility: visible; opacity: 1; transform: none; }
}
@media (max-width: 1024px) {
  .app-menu__rail { padding-top: calc(1.25rem + env(safe-area-inset-top, 0px)); }
  .app-menu__slot { flex: 1; width: auto; min-width: 0; }
  .app-menu__slot .app-menu__sidebar { width: 100%; }
  /* O menu mostra a lista escolhida; a tela de trás continua a mesma. */
  .app-menu__area.is-active:not(.is-shown) { background: none; color: var(--ds-slate-500); }
  .app-menu__area.is-shown { background: var(--ds-indigo-50); color: var(--azul-principal); }
}
@media (prefers-reduced-motion: reduce) {
  .app-menu__slot, .app-menu__slot .app-menu__sidebar { transition: none; }
}
</style>
