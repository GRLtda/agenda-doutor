<script setup>
import { BRAND_MARK } from '@/utils/brand'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Info,
  MessageCircle,
  Share,
  X,
} from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import { useAuthStore } from '@/stores/auth'
import { formatNotificationTime, notificationIconKey } from '@/utils/notifications'

// Caixa de entrada do sino da TopBar. Contrato visual/comportamental em
// docs/notificacoes.md; agrupamento em utils/notifications.js.
const router = useRouter()
const authStore = useAuthStore()

const isOpen = ref(false)
const markingAll = ref(false)
const actionError = ref('')
const permissionState = ref('default')
const enablingPush = ref(false)
const isIPhonePwaNoticeVisible = ref(false)

const groups = computed(() => authStore.notificationGroups)
const unreadCount = computed(() => authStore.unreadCount)
const badgeText = computed(() => (unreadCount.value > 9 ? '9+' : String(unreadCount.value)))
const bellLabel = computed(() =>
  unreadCount.value > 0
    ? `Notificações, ${unreadCount.value} ${unreadCount.value === 1 ? 'não lida' : 'não lidas'}`
    : 'Notificações',
)
const subtitle = computed(() => {
  if (!groups.value.length) return ''
  if (unreadCount.value === 0) return 'Nenhuma não lida'
  return `${unreadCount.value} ${unreadCount.value === 1 ? 'não lida' : 'não lidas'}`
})
const permissionHint = computed(() => {
  if (permissionState.value === 'denied') {
    return 'As notificações do navegador estão bloqueadas: os avisos continuam aparecendo aqui no sino, mas não chegam com o Agenda fechado. Libere o aviso nas configurações do navegador para recebê-los também fora do sistema.'
  }
  if (permissionState.value === 'default') {
    return 'Receba os avisos também com o Agenda fechado, direto neste aparelho.'
  }
  return ''
})

const ICONS = {
  whatsapp: MessageCircle,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
  info: Info,
}

function iconFor(notif) {
  return ICONS[notificationIconKey(notif)]
}

function repeatedText(group) {
  const first = formatNotificationTime(group.firstTime)
  if (!first) return 'avisos iguais'
  return `primeiro aviso ${first.charAt(0).toLowerCase()}${first.slice(1)}`
}

function refreshPermissionState() {
  permissionState.value = 'Notification' in window ? Notification.permission : 'unsupported'
}

function close() {
  isOpen.value = false
}

function toggle() {
  isOpen.value = !isOpen.value
  if (isOpen.value) {
    actionError.value = ''
    refreshPermissionState()
  }
}

async function enablePush() {
  enablingPush.value = true
  try {
    await authStore.requestPushPermission()
  } finally {
    enablingPush.value = false
    refreshPermissionState()
  }
}

const MARK_READ_ERROR = 'Não foi possível concluir porque a conexão falhou. Confira sua internet e tente de novo.'

async function handleMarkAll() {
  if (markingAll.value) return
  markingAll.value = true
  actionError.value = ''
  try {
    const ok = await authStore.markAllNotificationsAsRead()
    if (!ok) actionError.value = `Não foi possível marcar todas como lidas. ${MARK_READ_ERROR}`
  } finally {
    markingAll.value = false
  }
}

function navigateTo(url) {
  if (url.startsWith('http')) {
    window.open(url, '_blank', 'noopener')
  } else {
    router.push(url)
  }
}

// Clicar num aviso marca o grupo inteiro como lido; se o aviso tem destino,
// navega em seguida (a marcação é melhor esforço nesse caminho).
async function handleGroupClick(group) {
  actionError.value = ''
  const url = group.notification?.data?.url
  const ids = group.ids.filter(Boolean)
  const ok = ids.length ? await authStore.markNotificationsAsReadByIds(ids) : true
  if (!ok && !url) {
    actionError.value = `Não foi possível marcar este aviso como lido. ${MARK_READ_ERROR}`
    return
  }
  if (url) {
    close()
    navigateTo(url)
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape' && isOpen.value) close()
}

function checkIfIPhonePwa() {
  const isIPhone = /iPhone/.test(navigator.userAgent) && !window.MSStream
  const isPwa = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone
  if (isIPhone && !isPwa) isIPhonePwaNoticeVisible.value = true
}

watch(isOpen, (open) => {
  if (open) document.addEventListener('keydown', handleKeydown)
  else document.removeEventListener('keydown', handleKeydown)
})

onMounted(() => {
  refreshPermissionState()
  checkIfIPhonePwa()
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="nd-container" v-click-outside="close">
    <button
      type="button"
      class="nd-btn"
      :class="{ 'is-active': isOpen }"
      :aria-expanded="isOpen"
      aria-haspopup="dialog"
      aria-controls="notifications-panel"
      :aria-label="bellLabel"
      @click="toggle"
    >
      <Bell :size="20" aria-hidden="true" />
      <span v-if="unreadCount > 0" class="nd-badge" aria-hidden="true">{{ badgeText }}</span>
    </button>

    <Transition name="ds-pop">
      <section
        v-if="isOpen"
        id="notifications-panel"
        class="nd-panel"
        role="dialog"
        aria-label="Notificações"
      >
        <header class="nd-header">
          <div class="nd-heading">
            <h3>Notificações</h3>
            <p v-if="subtitle">{{ subtitle }}</p>
          </div>
          <AppButton
            v-if="unreadCount > 0"
            variant="ghost"
            size="sm"
            :loading="markingAll"
            :disabled="markingAll"
            @click="handleMarkAll"
          >
            <CheckCircle2 :size="14" aria-hidden="true" />
            Marcar todas como lidas
          </AppButton>
        </header>

        <p v-if="actionError" class="nd-error" role="alert">
          <AlertCircle :size="14" aria-hidden="true" />
          <span>{{ actionError }}</span>
        </p>

        <div v-if="permissionHint" class="nd-permission">
          <p>{{ permissionHint }}</p>
          <AppButton
            v-if="permissionState === 'default'"
            variant="outline"
            size="sm"
            :loading="enablingPush"
            :disabled="enablingPush"
            @click="enablePush"
          >
            Ativar notificações
          </AppButton>
        </div>

        <div v-if="isIPhonePwaNoticeVisible" class="nd-pwa">
          <div class="nd-pwa-icon">
            <img :src="BRAND_MARK" alt="" aria-hidden="true" />
          </div>
          <div class="nd-pwa-text">
            <strong>Instale em seu iPhone</strong>
            <span>Tenha uma experiência nativa e acesse mais rápido: toque em <Share :size="14" aria-hidden="true" /> e depois em “Adicionar à Tela de Início”.</span>
          </div>
          <button type="button" class="nd-pwa-close" aria-label="Fechar aviso de instalação" @click="isIPhonePwaNoticeVisible = false">
            <X :size="14" aria-hidden="true" />
          </button>
        </div>

        <ul v-if="groups.length" class="nd-list ds-scroll">
          <li v-for="group in groups" :key="`${group.key}:${group.ids[0]}`">
            <button
              type="button"
              class="nd-item"
              :class="{ 'is-unread': group.isUnread }"
              @click="handleGroupClick(group)"
            >
              <span class="nd-icon" :class="`is-${group.notification.type || 'info'}`">
                <component :is="iconFor(group.notification)" :size="18" aria-hidden="true" />
              </span>
              <span class="nd-content">
                <span class="nd-title-row">
                  <span class="nd-title">
                    <span v-if="group.isUnread" class="nd-sr-only">Não lida: </span>{{ group.notification.title }}
                  </span>
                  <time class="nd-time">{{ formatNotificationTime(group.lastTime) }}</time>
                </span>
                <span v-if="group.notification.message" class="nd-message">{{ group.notification.message }}</span>
                <span v-if="group.count > 1" class="nd-meta">
                  <span class="nd-count">×{{ group.count }}</span>
                  {{ repeatedText(group) }}
                </span>
              </span>
              <span v-if="group.isUnread" class="nd-dot" aria-hidden="true"></span>
            </button>
          </li>
        </ul>

        <div v-else class="nd-empty">
          <span class="nd-empty-icon"><BellOff :size="20" aria-hidden="true" /></span>
          <strong>Nenhuma notificação</strong>
          <p>Quando algo importante acontecer, o aviso aparece aqui.</p>
        </div>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.nd-container {
  position: relative;
}

.nd-btn {
  align-items: center;
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-control);
  color: var(--ds-text-muted);
  cursor: pointer;
  display: flex;
  height: 38px;
  justify-content: center;
  position: relative;
  transition: background-color var(--ds-duration-base) var(--ds-ease), color var(--ds-duration-base) var(--ds-ease);
  width: 38px;
}

.nd-btn:hover,
.nd-btn.is-active {
  background: var(--ds-surface-muted);
  color: var(--ds-text-secondary);
}

.nd-btn:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: 2px;
}

.nd-badge {
  align-items: center;
  background: var(--ds-red-500);
  border: 2px solid var(--ds-surface);
  border-radius: var(--ds-radius-full);
  color: var(--ds-surface);
  display: flex;
  font-size: var(--ds-font-xs);
  font-weight: 700;
  height: 18px;
  justify-content: center;
  line-height: 1;
  min-width: 18px;
  padding: 0 4px;
  pointer-events: none;
  position: absolute;
  right: -5px;
  top: -5px;
}

.nd-panel {
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  box-shadow: var(--ds-shadow-md);
  max-width: calc(100vw - 24px);
  overflow: hidden;
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  transform-origin: top right;
  width: 380px;
  z-index: 1000;
}

.nd-header {
  align-items: flex-start;
  display: flex;
  gap: var(--ds-space-2);
  justify-content: space-between;
  padding: var(--ds-space-4) var(--ds-space-4) var(--ds-space-3);
}

.nd-heading h3 {
  color: var(--ds-text);
  font-size: var(--ds-font-lg);
  font-weight: 600;
  line-height: var(--ds-leading-tight);
  margin: 0;
}

.nd-heading p {
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  margin: var(--ds-space-1) 0 0;
}

.nd-error {
  align-items: flex-start;
  background: var(--ds-danger-bg);
  border: 1px solid var(--ds-danger-border);
  border-radius: var(--ds-radius-sm);
  color: var(--ds-danger-text);
  display: flex;
  font-size: var(--ds-font-sm);
  gap: var(--ds-space-2);
  line-height: var(--ds-leading-normal);
  margin: 0 var(--ds-space-4) var(--ds-space-3);
  padding: var(--ds-space-2) var(--ds-space-3);
}

.nd-error svg {
  flex-shrink: 0;
  margin-top: 2px;
}

.nd-permission {
  align-items: center;
  background: var(--ds-surface-brand);
  border-radius: var(--ds-radius-sm);
  display: flex;
  gap: var(--ds-space-3);
  justify-content: space-between;
  margin: 0 var(--ds-space-4) var(--ds-space-3);
  padding: var(--ds-space-2) var(--ds-space-3);
}

.nd-permission p {
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-sm);
  line-height: var(--ds-leading-normal);
  margin: 0;
}

.nd-pwa {
  align-items: flex-start;
  background: var(--ds-surface-subtle);
  border: 1px solid var(--ds-border-subtle);
  border-radius: var(--ds-radius-sm);
  display: flex;
  gap: var(--ds-space-3);
  margin: 0 var(--ds-space-4) var(--ds-space-3);
  padding: var(--ds-space-3);
  position: relative;
}

.nd-pwa-icon {
  align-items: center;
  background: var(--ds-surface);
  border: 1px solid var(--ds-border-subtle);
  border-radius: var(--ds-radius-sm);
  display: flex;
  flex-shrink: 0;
  height: 32px;
  justify-content: center;
  width: 32px;
}

.nd-pwa-icon img {
  height: 20px;
  width: 20px;
}

.nd-pwa-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: var(--ds-space-4);
}

.nd-pwa-text strong {
  color: var(--ds-text);
  font-size: var(--ds-font-sm);
  font-weight: 600;
}

.nd-pwa-text span {
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-sm);
  line-height: var(--ds-leading-normal);
}

.nd-pwa-text svg {
  display: inline;
  vertical-align: -2px;
}

.nd-pwa-close {
  align-items: center;
  background: transparent;
  border: none;
  border-radius: var(--ds-radius-xs);
  color: var(--ds-text-muted);
  cursor: pointer;
  display: flex;
  height: 24px;
  justify-content: center;
  position: absolute;
  right: var(--ds-space-2);
  top: var(--ds-space-2);
  width: 24px;
}

.nd-pwa-close:hover {
  background: var(--ds-surface-muted);
  color: var(--ds-text);
}

.nd-list {
  list-style: none;
  margin: 0;
  max-height: min(380px, calc(100vh - 190px));
  overflow-y: auto;
  padding: 0;
}

.nd-item {
  align-items: flex-start;
  background: transparent;
  border: none;
  border-top: 1px solid var(--ds-border-subtle);
  color: inherit;
  cursor: pointer;
  display: flex;
  font: inherit;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3) var(--ds-space-4);
  text-align: left;
  transition: background-color var(--ds-duration-fast) var(--ds-ease);
  width: 100%;
}

.nd-item:hover {
  background: var(--ds-surface-subtle);
}

.nd-item:focus-visible {
  box-shadow: inset var(--ds-ring);
  outline: none;
}

.nd-item.is-unread {
  background: var(--ds-surface-brand);
}

.nd-item.is-unread:hover {
  background: var(--ds-border-subtle);
}

.nd-icon {
  align-items: center;
  border-radius: var(--ds-radius-sm);
  display: inline-flex;
  flex-shrink: 0;
  height: 36px;
  justify-content: center;
  width: 36px;
}

.nd-icon.is-success {
  background: var(--ds-success-bg);
  color: var(--ds-success-text);
}

.nd-icon.is-warning {
  background: var(--ds-warning-bg);
  color: var(--ds-warning-text);
}

.nd-icon.is-error {
  background: var(--ds-danger-bg);
  color: var(--ds-danger-text);
}

.nd-icon.is-info {
  background: var(--ds-surface-brand);
  color: var(--azul-principal);
}

.nd-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--ds-space-1);
  min-width: 0;
}

.nd-title-row {
  align-items: baseline;
  display: flex;
  gap: var(--ds-space-2);
  justify-content: space-between;
}

.nd-title {
  color: var(--ds-text);
  font-size: var(--ds-font-base);
  font-weight: 600;
  line-height: var(--ds-leading-tight);
}

.nd-item:not(.is-unread) .nd-title {
  font-weight: 500;
}

.nd-time {
  color: var(--ds-text-muted);
  flex-shrink: 0;
  font-size: var(--ds-font-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.nd-message {
  color: var(--ds-text-secondary);
  display: -webkit-box;
  font-size: var(--ds-font-sm);
  line-height: var(--ds-leading-normal);
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.nd-meta {
  align-items: center;
  color: var(--ds-text-muted);
  display: flex;
  font-size: var(--ds-font-xs);
  gap: var(--ds-space-2);
}

.nd-count {
  background: var(--ds-surface-muted);
  border-radius: var(--ds-radius-full);
  color: var(--ds-text-secondary);
  font-weight: 700;
  padding: 1px 7px;
}

.nd-dot {
  background: var(--azul-principal);
  border-radius: var(--ds-radius-full);
  flex-shrink: 0;
  height: 7px;
  margin-top: 6px;
  width: 7px;
}

.nd-empty {
  align-items: center;
  display: flex;
  flex-direction: column;
  padding: var(--ds-space-8) var(--ds-space-4);
  text-align: center;
}

.nd-empty-icon {
  align-items: center;
  background: var(--ds-surface-brand);
  border-radius: var(--ds-radius-full);
  color: var(--azul-principal);
  display: inline-flex;
  height: 44px;
  justify-content: center;
  margin-bottom: var(--ds-space-3);
  width: 44px;
}

.nd-empty strong {
  color: var(--ds-text);
  font-size: var(--ds-font-base);
  font-weight: 600;
}

.nd-empty p {
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  line-height: var(--ds-leading-normal);
  margin: var(--ds-space-1) 0 0;
  max-width: 240px;
}

.nd-sr-only {
  border: 0;
  clip: rect(0, 0, 0, 0);
  height: 1px;
  margin: -1px;
  overflow: hidden;
  padding: 0;
  position: absolute;
  white-space: nowrap;
  width: 1px;
}

@media (max-width: 480px) {
  .nd-panel {
    position: fixed;
    right: 12px;
    top: 64px;
    width: calc(100vw - 24px);
  }
}
</style>
