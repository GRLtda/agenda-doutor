<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { version } from '../../../package.json'
import { useAuthStore } from '@/stores/auth'
import { useCrmStore } from '@/stores/crm'
import { usePlanAccess } from '@/composables/usePlanAccess'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import UserDropdown from '@/components/global/UserDropdown.vue'
import SecurityAlertDot from '@/components/auth/SecurityAlertDot.vue'
import ClinicDropdown from '@/components/global/ClinicDropdown.vue'
import AppIcon from '@/components/global/AppIcon.vue'
import {
  MoreHorizontal,
  X,
  ChevronDown
} from 'lucide-vue-next'

const props = defineProps({
  isCollapsed: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close', 'toggle-collapse'])

const authStore = useAuthStore()
const crmStore = useCrmStore()
const route = useRoute()
const router = useRouter()
const { hasAccess } = usePlanAccess()
const isUserDropdownOpen = ref(false)
const isClinicDropdownOpen = ref(false)

const planStatus = computed(() => authStore.user?.planStatus)
const showTrialAlert = computed(() => {
  const trial = planStatus.value?.trial
  const subscriptionStatus = authStore.user?.clinic?.subscriptionStatus
  return Boolean(
    trial?.isActive &&
    Number(trial.daysRemaining || 0) > 0 &&
    !['active', 'lifetime'].includes(subscriptionStatus)
  )
})

const hasWhatsappConnectionError = computed(() => {
  if (crmStore.status === 'connected') return false

  return (
    crmStore.status === 'api_error' ||
    Boolean(crmStore.connectionError) ||
    Boolean(authStore.user?.telemetry?.whatsapp?.requiresAttention)
  )
})

// Estado para controlar quais menus estão expandidos
const expandedItems = ref([])

const toggleExpand = (key) => {
  if (props.isCollapsed) return
  const index = expandedItems.value.indexOf(key)
  if (index === -1) {
    expandedItems.value.push(key)
  } else {
    expandedItems.value.splice(index, 1)
  }
}

const isExpanded = (key) => expandedItems.value.includes(key)

const isMobileViewport = () => {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 1024px)').matches
}

const isSettingsModalOpen = computed(() => {
  const value = route.query.settings
  const normalized = Array.isArray(value) ? value[0] : value
  return normalized === '1' || normalized === 'true'
})

const isResumoActive = computed(() => route.name === 'resumo-dashboard')

const closeSidebarOnMobile = () => {
  if (!isMobileViewport()) return
  isClinicDropdownOpen.value = false
  isUserDropdownOpen.value = false
  emit('close')
}

const openSettingsModal = (tab = 'identidade') => {
  router.replace({
    query: {
      ...route.query,
      settings: '1',
      tab,
    },
  })
  closeSidebarOnMobile()
}

// Verifica se um item pai está ativo (se a rota atual é filha dele)
const isParentActive = (children) => {
  return children.some(child => route.path.startsWith(child.to))
}

// Submenu flutuante: com a sidebar recolhida não há espaço para expandir os
// subitens na lista, então eles aparecem num painel ao lado do item (hover,
// foco por teclado ou toque). O painel vai para o <body> (Teleport) porque a
// sidebar tem overflow e cortaria o painel.
const sidebarEl = ref(null)
const flyoutEl = ref(null)
const flyout = ref({ key: null, top: 0, left: 0 })
let flyoutTrigger = null
let flyoutCloseTimer = null

const FLYOUT_CLOSE_DELAY = 150
const FLYOUT_VIEWPORT_MARGIN = 12

const flyoutLink = computed(() => {
  if (!flyout.value.key) return null
  return sidebarSections.value
    .flatMap(section => section.links)
    .find(link => link.key === flyout.value.key) || null
})

const cancelFlyoutClose = () => {
  clearTimeout(flyoutCloseTimer)
  flyoutCloseTimer = null
}

const closeFlyout = () => {
  cancelFlyoutClose()
  flyout.value = { ...flyout.value, key: null }
  flyoutTrigger = null
}

const scheduleFlyoutClose = () => {
  cancelFlyoutClose()
  flyoutCloseTimer = setTimeout(closeFlyout, FLYOUT_CLOSE_DELAY)
}

const openFlyout = (link, event) => {
  if (!props.isCollapsed || isMobileViewport() || !link.children?.length) return
  cancelFlyoutClose()
  flyoutTrigger = event.currentTarget
  const triggerRect = flyoutTrigger.getBoundingClientRect()
  const sidebarRect = sidebarEl.value.getBoundingClientRect()
  flyout.value = { key: link.key, top: triggerRect.top, left: sidebarRect.right }

  // Depois de renderizar, sobe o painel se ele passaria do fim da tela.
  nextTick(() => {
    const height = flyoutEl.value?.offsetHeight
    if (!height) return
    const maxTop = window.innerHeight - height - FLYOUT_VIEWPORT_MARGIN
    flyout.value.top = Math.max(FLYOUT_VIEWPORT_MARGIN, Math.min(triggerRect.top, maxTop))
  })
}

const onParentClick = (link, event) => {
  if (props.isCollapsed) openFlyout(link, event)
  else toggleExpand(link.key)
}

// Enter/Espaço no item recolhido abre o painel e leva o foco ao primeiro subitem.
const onParentKeydown = (link, event) => {
  if (!props.isCollapsed) {
    toggleExpand(link.key)
    return
  }
  openFlyout(link, event)
  nextTick(() => flyoutEl.value?.querySelector('a')?.focus())
}

const onFlyoutKeydown = (event) => {
  if (event.key === 'Escape') {
    const trigger = flyoutTrigger
    closeFlyout()
    trigger?.focus()
  }
}

const onDocumentPointerDown = (event) => {
  if (!flyout.value.key) return
  if (flyoutEl.value?.contains(event.target) || flyoutTrigger?.contains(event.target)) return
  closeFlyout()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  window.addEventListener('resize', closeFlyout)
})

onBeforeUnmount(() => {
  cancelFlyoutClose()
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  window.removeEventListener('resize', closeFlyout)
})

watch(() => props.isCollapsed, (collapsed) => {
  if (!collapsed) closeFlyout()
})

// A barra azul do item ativo é um ::before do próprio item (CSS), como na
// sidebar do atendimento: acompanha o layout sem medir posição nem atrasar.
watch(() => route.path, () => {
  closeFlyout()
  closeSidebarOnMobile()
}, { immediate: true })

// Computed para organizar links por seções/módulos
const sidebarSections = computed(() => {
  // Seção Principal
  const principalSection = {
    title: null, // Sem título para a primeira seção
    links: [
      { icon: 'dashboard', text: 'Resumo', to: '/' },
      { icon: 'calendar-search', text: 'Calendário', to: '/calendario' },
      { icon: 'calendar', text: 'Atendimentos', to: '/atendimentos' },
    ]
  }

  // Seção Gestão
  const gestaoLinks = [
    { icon: 'users', text: 'Pacientes', to: '/pacientes' },
    {
      icon: 'clipboard-list',
      text: 'Prontuário',
      key: 'prontuario',
      children: [
        { text: 'Anamneses', to: '/anamneses', icon: 'clipboard-list' },
        { text: 'Termos', to: '/termos', icon: 'template' },
        { text: 'Galeria', to: '/galeria', icon: 'image' },
      ],
    },
    { icon: 'stethoscope', text: 'Procedimentos', to: '/procedimentos' },
  ]

  // Adiciona Financeiro apenas se tiver acesso
  if (hasAccess('finance')) {
    gestaoLinks.push({
      icon: 'dollar',
      text: 'Financeiro',
      key: 'financeiro',
      children: [
        { text: 'Resumo', to: '/financeiro', icon: 'dashboard' },
        { text: 'Receber', to: '/financeiro/receber', icon: 'dollar' },
        { text: 'Pagar', to: '/financeiro/pagar', icon: 'clipboard-list' },
        { text: 'Caixa', to: '/financeiro/caixa', icon: 'history' },
      ],
    })
  }

  const gestaoSection = {
    title: 'Gestão',
    links: gestaoLinks
  }

  // Seção Marketing - com subitens
  const allMarketingChildren = [
    { text: 'Chat', to: '/marketing/chat', icon: 'chat', feature: 'marketing_chat' },
    { text: 'Mensagens', to: '/marketing/mensagens', icon: 'message', feature: 'marketing_messages' },
    { text: 'Modelos', to: '/marketing/modelos', icon: 'template', feature: 'marketing_templates' },
    { text: 'Conexão', to: '/marketing/conexao', icon: 'link', feature: 'marketing_connection' },
    { text: 'Histórico', to: '/marketing/logs', icon: 'history', feature: 'marketing_logs' },
  ]

  const filteredMarketingChildren = allMarketingChildren.filter(child => hasAccess(child.feature))

  const marketingLinks = [
    {
      icon: 'megaphone',
      text: 'Marketing',
      key: 'marketing',
      hasAlert: hasWhatsappConnectionError.value,
      children: filteredMarketingChildren
    }
  ]

  // Adiciona Workflows se tiver acesso
  if (hasAccess('workflows')) {
    marketingLinks.push({ icon: 'workflow', text: 'Workflows', to: '/workflows' })
  }

  const marketingSection = {
    title: 'Automação',
    links: marketingLinks
  }

  // Seção Configurações
  const configSection = {
    title: 'Sistema',
    links: [
      { icon: 'settings', text: 'Configurações', action: 'open-settings' },
      { icon: 'support', text: 'Suporte', to: '/suporte' },
    ]
  }

  // Seção Operações — Estoque
  const estoqueSection = {
    title: 'Operações',
    links: [
      {
        icon: 'inventory',
        text: 'Estoque',
        key: 'estoque',
        children: [
          { text: 'Visão Geral',    to: '/estoque',               icon: 'dashboard'  },
          { text: 'Produtos',       to: '/estoque/produtos',       icon: 'box'        },
          { text: 'Lotes',          to: '/estoque/lotes',          icon: 'layers'     },
          { text: 'Movimentações',  to: '/estoque/movimentacoes',  icon: 'history'    },
          { text: 'Kits',           to: '/estoque/kits',           icon: 'kit'        },
        ]
      }
    ]
  }

  const learningSection = {
    title: 'Aprender',
    links: [{ icon: 'video', text: 'Tutoriais', to: '/ajuda' }],
  }
  return [principalSection, gestaoSection, marketingSection, estoqueSection, learningSection]
})

</script>

<template>
  <aside ref="sidebarEl" class="sidebar" :class="{ 'is-collapsed': isCollapsed }">
    <div class="sidebar-header-wrapper" v-click-outside="() => (isClinicDropdownOpen = false)">
      <ClinicDropdown v-if="isClinicDropdownOpen && !isCollapsed" />
      <div class="sidebar-header" @click="!isCollapsed && (isClinicDropdownOpen = !isClinicDropdownOpen)">
        <div class="clinic-logo">
          <img
            v-if="authStore.user?.clinic?.logoUrl"
            :src="authStore.user.clinic.logoUrl"
            alt="Logo da Clínica"
            class="clinic-logo-img"
          />
          <span v-else>{{ authStore.user?.clinic?.name?.charAt(0) || 'C' }}</span>
        </div>
        <h1 v-show="!isCollapsed" class="clinic-name">{{ authStore.user?.clinic?.name || 'Sua Clínica' }}</h1>
        <MoreHorizontal v-show="!isCollapsed" :size="20" class="options-icon" />
        <button
          type="button"
          class="mobile-close-button"
          aria-label="Fechar menu"
          @click.stop="emit('close')"
        >
          <X :size="18" />
        </button>
      </div>
    </div>

    <nav class="sidebar-nav" @scroll.passive="closeFlyout">
      <div v-for="(section, sectionIndex) in sidebarSections" :key="sectionIndex" class="nav-section">
        <!-- Título da seção -->
        <div v-if="section.title && !isCollapsed" class="section-title">
          {{ section.title }}
        </div>
        <div v-else-if="section.title && isCollapsed" class="section-divider"></div>

        <ul class="nav-links">
          <li v-for="link in section.links" :key="link.text" class="nav-item">
            <!-- Item com Submenu -->
            <div v-if="link.children" class="nav-item-wrapper">
              <div
                class="nav-link parent-link"
                :class="{
                  'active': isParentActive(link.children),
                  'expanded': isExpanded(link.key),
                  'flyout-open': isCollapsed && flyout.key === link.key,
                }"
                role="button"
                tabindex="0"
                :aria-label="isCollapsed ? link.text : undefined"
                :aria-haspopup="isCollapsed ? 'menu' : undefined"
                :aria-expanded="isCollapsed ? flyout.key === link.key : isExpanded(link.key)"
                @click="onParentClick(link, $event)"
                @keydown.enter.prevent="onParentKeydown(link, $event)"
                @keydown.space.prevent="onParentKeydown(link, $event)"
                @mouseenter="openFlyout(link, $event)"
                @mouseleave="scheduleFlyoutClose"
              >
                <AppIcon :name="link.icon" :size="20" />
                <span v-show="!isCollapsed" class="nav-text">{{ link.text }}</span>
                <span v-if="link.hasAlert" class="nav-alert-dot" aria-label="Erro no WhatsApp"></span>
                <ChevronDown
                  v-show="!isCollapsed"
                  :size="16"
                  class="chevron-icon"
                  :class="{ 'rotate': isExpanded(link.key) }"
                />
              </div>

              <!-- Submenu -->
              <div
                class="submenu-wrapper"
                :class="{ 'is-open': isExpanded(link.key) && !isCollapsed }"
              >
                <ul class="submenu">
                  <li v-for="child in link.children" :key="child.text">
                    <RouterLink
                      :to="child.to"
                      class="submenu-link"
                      active-class="active-child"
                      @click="closeSidebarOnMobile"
                    >
                      <AppIcon :name="child.icon" :size="18" class="submenu-icon" />
                      <span class="submenu-text">{{ child.text }}</span>
                    </RouterLink>
                  </li>
                </ul>
              </div>
            </div>

            <button
              v-else-if="link.action === 'open-settings'"
              type="button"
              class="nav-link"
              :class="{ 'active-link': isSettingsModalOpen }"
              :title="isCollapsed ? link.text : ''"
              @click="openSettingsModal()"
            >
              <AppIcon :name="link.icon" :size="20" />
              <span v-if="link.hasAlert" class="nav-alert-dot" aria-label="Erro no WhatsApp"></span>
              <span v-show="!isCollapsed" class="nav-text">{{ link.text }}</span>
            </button>

            <!-- Item Simples -->
            <RouterLink
              v-else
              :to="link.to"
              class="nav-link"
              :class="{ 'active-link': link.to === '/' && isResumoActive }"
              :title="isCollapsed ? link.text : ''"
              :active-class="link.to === '/' ? '' : 'active-link'"
              :exact-active-class="link.to === '/' ? 'active-link' : ''"
              @click="closeSidebarOnMobile"
            >
              <AppIcon :name="link.icon" :size="20" />
              <span v-if="link.hasAlert" class="nav-alert-dot" aria-label="Erro no WhatsApp"></span>
              <span v-show="!isCollapsed" class="nav-text">{{ link.text }}</span>
            </RouterLink>
          </li>
        </ul>
      </div>
    </nav>

    <div class="sidebar-branding" :class="{ 'is-collapsed': isCollapsed }">
      <img src="@/assets/logo_brand.svg" alt="Agenda Doutor" class="branding-logo" />
      <div v-show="!isCollapsed" class="branding-info">
        <span class="brand-name">Agenda Doutor</span>
        <span class="version-text">v{{ version }}</span>
      </div>
    </div>

    <div v-if="showTrialAlert && !isCollapsed" class="trial-alert success">
      <div class="trial-content">
        <div class="trial-icon-wrapper">
          <AppIcon name="check" :size="16" class="trial-icon" />
        </div>
        <div class="trial-info">
          <span class="trial-title">Período de Avaliação</span>
          <span class="trial-days">
            {{ planStatus.trial.daysRemaining }} dias restantes
          </span>
        </div>
      </div>
    </div>

    <div class="sidebar-footer">
      <div
        class="user-profile"
        @click="!isCollapsed && (isUserDropdownOpen = !isUserDropdownOpen)"
        v-click-outside="() => (isUserDropdownOpen = false)"
      >
        <UserDropdown v-if="isUserDropdownOpen && !isCollapsed" />
        <span class="avatar-wrap">
          <div class="user-avatar">
            {{ authStore.user?.name.charAt(0) || 'U' }}
          </div>
          <SecurityAlertDot :alerts="authStore.securityAlerts" class="avatar-alert-dot" />
        </span>
        <div v-show="!isCollapsed" class="user-details">
          <span class="user-name">{{ authStore.user?.name || 'Usuário' }}</span>
          <span class="user-email">{{ authStore.user?.email || 'email@exemplo.com' }}</span>
        </div>
        <MoreHorizontal v-show="!isCollapsed" :size="20" class="options-icon" />
      </div>
    </div>

    <!-- Submenu flutuante da sidebar recolhida (fica dentro da raiz para o
         class/atributos repassados pelo layout continuarem valendo) -->
    <Teleport to="body">
      <Transition name="flyout">
        <div
          v-if="flyoutLink"
          ref="flyoutEl"
          class="sidebar-flyout"
          role="menu"
          :aria-label="flyoutLink.text"
          :style="{ top: `${flyout.top}px`, left: `${flyout.left}px` }"
          @mouseenter="cancelFlyoutClose"
          @mouseleave="scheduleFlyoutClose"
          @keydown="onFlyoutKeydown"
        >
          <div class="sidebar-flyout-card">
            <div class="flyout-title">
              <span>{{ flyoutLink.text }}</span>
              <span v-if="flyoutLink.hasAlert" class="nav-alert-dot" aria-label="Erro no WhatsApp"></span>
            </div>
            <RouterLink
              v-for="child in flyoutLink.children"
              :key="child.text"
              :to="child.to"
              class="flyout-link"
              active-class="is-active"
              role="menuitem"
              @click="closeFlyout"
            >
              <AppIcon :name="child.icon" :size="18" class="flyout-icon" />
              <span>{{ child.text }}</span>
            </RouterLink>
          </div>
        </div>
      </Transition>
    </Teleport>
  </aside>
</template>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  width: 240px;
  padding: 1rem 1rem calc(0.75rem + env(safe-area-inset-bottom, 0px));
  background-color: var(--branco);
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1), padding 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow-x: hidden;
  border-top-right-radius: 1rem;
  height: 100dvh;
}

.sidebar.is-collapsed {
  width: 72px;
  padding: 1rem 0.5rem;
}

/* Cabeçalho */
.sidebar-header-wrapper {
  position: relative;
  margin-bottom: 1.5rem;
}
.sidebar-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem;
  border-radius: 0.5rem;
  cursor: pointer;
  transition: background-color 0.2s ease;
}
.sidebar:not(.is-collapsed) .sidebar-header:hover {
  background-color: var(--ds-slate-100);
}
.sidebar.is-collapsed .sidebar-header {
  justify-content: center;
  padding: 0.5rem;
  cursor: default;
}
.mobile-close-button {
  display: none;
  margin-left: auto;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 1px solid var(--ds-slate-200);
  background-color: var(--branco);
  color: var(--ds-slate-500);
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
}
.mobile-close-button:active {
  transform: scale(0.96);
}
.clinic-logo {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border-radius: 0.375rem;
  background-color: var(--ds-indigo-50);
  color: var(--azul-principal);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1.1rem;
  border: 1px solid var(--ds-slate-200);
  overflow: hidden;
}
.clinic-logo-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.clinic-name {
  font-family: var(--fonte-titulo);
  font-size: 1rem;
  font-weight: 600;
  color: var(--preto);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-grow: 1;
  transition: opacity 0.25s ease;
}
.sidebar.is-collapsed .clinic-name {
  opacity: 0;
}

/* Navegação */
.sidebar-nav {
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  gap: 0;
  overflow-y: auto;
}

/* Esconde a barra de rolagem */
.sidebar-nav::-webkit-scrollbar {
  width: 4px;
}
.sidebar-nav::-webkit-scrollbar-thumb {
  background-color: var(--ds-slate-200);
  border-radius: 4px;
}

/* Seções */
.nav-section {
  margin-bottom: 0.25rem;
}

.nav-section:first-child {
  margin-top: 0;
}

.section-title {
  font-size: 0.6875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ds-slate-400);
  padding: 0.5rem 0.75rem 0.375rem 0.75rem;
  margin-top: 0.25rem;
}

.section-divider {
  height: 1px;
  background-color: var(--ds-slate-200);
  margin: 0.5rem 0.5rem;
}

.nav-links {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.nav-item {
  width: 100%;
}

.nav-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  text-decoration: none;
  color: var(--ds-slate-600);
  font-weight: 500;
  font-size: 0.875rem;
  position: relative;
  overflow: hidden;
  cursor: pointer;
  user-select: none;
  border: 1px solid transparent;
  transition: background-color 0.25s cubic-bezier(0.4, 0, 0.2, 1),
              color 0.2s ease,
              padding-left 0.2s cubic-bezier(0.4, 0, 0.2, 1),
              transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.nav-link:active {
  transform: scale(0.985);
}

.nav-link svg {
  transition: color 0.2s ease, transform 0.2s ease;
}

.sidebar.is-collapsed .nav-link {
  justify-content: center;
  padding: 0.625rem;
}

.nav-text {
  transition: opacity 0.25s ease;
  white-space: nowrap;
  flex-grow: 1;
}

.nav-alert-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background-color: var(--ds-red-600);
  box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.14);
  flex-shrink: 0;
}

.sidebar.is-collapsed .nav-alert-dot {
  position: absolute;
  top: 0.45rem;
  right: 0.45rem;
}
.sidebar.is-collapsed .nav-text {
  opacity: 0;
  width: 0;
  display: none;
}

/* Hover suave */
.nav-link:hover {
  background-color: var(--ds-slate-100);
  color: var(--azul-principal);
  padding-left: 0.875rem;
}

.nav-link:hover svg {
  color: var(--azul-principal);
}

/* Estado ativo com animação */
.active-link, .nav-link.active {
  background-color: var(--ds-indigo-50);
  color: var(--azul-principal);
  font-weight: 600;
  border: 1px solid transparent;
}

/* Barra azul presa ao item ativo (mesmo desenho do .att-nav-link.is-active) */
.active-link::before, .nav-link.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 20%;
  height: 60%;
  width: 3px;
  background: var(--azul-principal);
  border-radius: 0 2px 2px 0;
  pointer-events: none;
}

.active-link svg, .nav-link.active svg {
  color: var(--azul-principal);
  transform: scale(1);
}

/* Chevron Icon */
.chevron-icon {
  transition: transform 0.3s ease;
  color: var(--ds-slate-400);
}
.chevron-icon.rotate {
  transform: rotate(180deg);
}

/* Submenu */
.submenu-wrapper {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.3s ease-out;
}

.submenu-wrapper.is-open {
  grid-template-rows: 1fr;
}

.submenu {
  overflow: hidden;
  list-style: none;
  padding: 0;
  margin: 0 0 0 1.5rem; /* Alinhado com o ícone do pai */
  border-left: 1px solid var(--ds-slate-200); /* Linha guia vertical */
}

.submenu-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem 0.5rem 1rem; /* Ajustado para a linha */
  text-decoration: none;
  color: var(--ds-slate-500);
  font-size: 0.8125rem;
  transition: all 0.2s ease;
  position: relative;
  margin-left: -1px; /* Para sobrepor a borda no active */
  border-left: 2px solid transparent; /* Prepara para o estado ativo */
}

.submenu-link:hover {
  color: var(--preto);
}

.submenu-icon {
  color: var(--ds-slate-400);
  transition: color 0.2s ease;
}

.submenu-link:hover .submenu-icon,
.active-child .submenu-icon {
  color: var(--azul-principal);
}

.active-child {
  color: var(--azul-principal);
  font-weight: 500;
  background-color: var(--ds-slate-50); /* Fundo sutil no ativo */
  border-left-color: var(--azul-principal); /* Linha ativa colorida */
}

/* Item pai mantém o destaque de hover enquanto o painel flutuante está aberto */
.nav-link.flyout-open {
  background-color: var(--ds-slate-100);
  color: var(--azul-principal);
}
.nav-link.active.flyout-open {
  background-color: var(--ds-indigo-50);
}
.nav-link.parent-link:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: -2px;
}

/* Submenu flutuante (sidebar recolhida). O padding esquerdo transparente é a
   "ponte" que mantém o hover ao mover o mouse do ícone até o painel. */
.sidebar-flyout {
  position: fixed;
  z-index: 1000;
  padding-left: 0.5rem;
  min-width: 13rem;
  max-width: 18rem;
}
.sidebar-flyout-card {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.375rem;
  max-height: calc(100dvh - 1.5rem);
  overflow-y: auto;
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: var(--ds-radius-md);
  box-shadow: var(--ds-shadow-lg);
}
.flyout-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem 0.375rem;
  font-size: 0.6875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ds-slate-400);
}
.flyout-link {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.5rem 0.625rem;
  border-radius: 0.5rem;
  text-decoration: none;
  white-space: nowrap;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ds-slate-600);
  transition: background-color 0.2s ease, color 0.2s ease;
}
.flyout-icon {
  flex-shrink: 0;
  color: var(--ds-slate-400);
  transition: color 0.2s ease;
}
.flyout-link:hover,
.flyout-link:focus-visible {
  background-color: var(--ds-slate-100);
  color: var(--azul-principal);
  outline: none;
}
.flyout-link:hover .flyout-icon,
.flyout-link:focus-visible .flyout-icon,
.flyout-link.is-active .flyout-icon {
  color: var(--azul-principal);
}
.flyout-link.is-active {
  background-color: var(--ds-indigo-50);
  color: var(--azul-principal);
  font-weight: 600;
}

.flyout-enter-active,
.flyout-leave-active {
  transition: opacity 0.15s ease, transform 0.15s cubic-bezier(0.22, 1, 0.36, 1);
}
.flyout-enter-from,
.flyout-leave-to {
  opacity: 0;
  transform: translateX(-6px);
}
@media (prefers-reduced-motion: reduce) {
  .flyout-enter-active,
  .flyout-leave-active {
    transition: none;
  }
}

/* Rodapé */
.sidebar-footer {
  position: relative;
  border-top: 1px solid var(--ds-slate-100);
  display: none;
}
.user-profile {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem;
  border-radius: 0.5rem;
  cursor: pointer;
  transition: background-color 0.2s ease;
}
.sidebar.is-collapsed .user-profile {
  justify-content: center;
  padding: 0.5rem;
  cursor: default;
}
.sidebar:not(.is-collapsed) .user-profile:hover {
  background-color: var(--ds-slate-100);
}
.avatar-wrap {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
}
/* Centro da bolinha sobre a borda do avatar (45°); vale com foto, inicial e sidebar recolhida. */
.avatar-alert-dot {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 1;
  pointer-events: none;
}

.user-avatar {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 50%;
  background-color: var(--ds-indigo-50);
  color: var(--azul-principal);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 0.875rem;
}
.user-details {
  flex-grow: 1;
  overflow: hidden;
  transition: opacity 0.25s ease;
}
.sidebar.is-collapsed .user-details {
  opacity: 0;
}
.user-name {
  display: block;
  font-weight: 600;
  font-size: 0.8125rem;
  color: var(--preto);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-email {
  display: block;
  font-size: 0.6875rem;
  color: var(--cinza-texto);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.options-icon {
  color: var(--cinza-texto);
  flex-shrink: 0;
  transition: opacity 0.25s ease;
}
.sidebar.is-collapsed .options-icon {
  opacity: 0;
}

/* Branding */
.sidebar-branding {
  padding: 0.75rem 1rem;
  display: flex;
  justify-content: flex-start; /* Alinhado ao início */
  align-items: center;
  gap: 0.75rem;
  transition: opacity 0.25s ease;
}

.branding-info {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.branding-logo {
  height: 24px;
  width: auto;
  opacity: 1;
  filter: none;
  transition: opacity 0.2s ease;
}

.branding-logo:hover {
  opacity: 0.9;
}

.brand-name {
  font-weight: 700;
  color: var(--ds-slate-700);
  font-size: 0.85rem;
  line-height: 1.1;
  letter-spacing: -0.01em;
}

.version-text {
  font-size: 0.65rem;
  color: var(--ds-slate-400);
  font-weight: 500;
}

@media (max-width: 1024px) {
  .sidebar {
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    border-radius: 0;
    padding: calc(0.625rem + env(safe-area-inset-top, 0px)) 0.9rem
      calc(0.9rem + env(safe-area-inset-bottom, 0px));
    background-color: var(--branco);
  }
  .sidebar-header-wrapper {
    margin-bottom: 0.75rem;
  }
  .sidebar-header {
    min-height: 52px;
    border-radius: 0.75rem;
    padding: 0.5rem 0.625rem;
    background-color: var(--ds-slate-50);
    border: 1px solid var(--ds-slate-200);
  }
  .sidebar:not(.is-collapsed) .sidebar-header:hover {
    background-color: var(--ds-slate-100);
  }
  .mobile-close-button {
    display: inline-flex;
    width: 32px;
    height: 32px;
  }
  .mobile-close-button:hover {
    background-color: var(--ds-slate-100);
    color: var(--ds-slate-900);
  }
  .clinic-logo {
    width: 36px;
    height: 36px;
    border-radius: 0.625rem;
  }
  .clinic-name {
    font-size: 0.95rem;
  }
  .sidebar-nav {
    padding-right: 0.125rem;
  }
  .active-link::before, .nav-link.active::before {
    left: 4px;
    width: 4px;
    border-radius: 999px;
  }
  .section-title {
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    padding: 0.72rem 0.72rem 0.36rem;
  }
  .nav-links {
    gap: 0.25rem;
  }
  .nav-link {
    min-height: 46px;
    border-radius: 0.75rem;
    padding: 0.625rem 0.75rem;
    font-size: 0.9rem;
    gap: 0.75rem;
  }
  .nav-link:hover {
    padding-left: 0.75rem;
  }
  .submenu {
    margin: 0.2rem 0 0.3rem 1.2rem;
  }
  .submenu-link {
    min-height: 40px;
    border-radius: 0.65rem 0 0 0.65rem;
    padding: 0.5rem 0.65rem 0.5rem 0.85rem;
    font-size: 0.84rem;
  }
  .sidebar-branding {
    display: none ;
    margin-top: 0.35rem;
    padding: 0.62rem 0.65rem;
    border-radius: 0.75rem;
    border: 1px solid var(--ds-slate-100);
    background-color: var(--ds-slate-50);
  }
  .trial-alert {
    margin-top: 0.75rem;
  }
  .sidebar-footer {
    display: block;
    margin-top: auto;
    padding-top: 0.5rem;
  }
  .sidebar.is-collapsed {
    width: 100vw;
    max-width: 100vw;
    padding: calc(0.625rem + env(safe-area-inset-top, 0px)) 0.9rem
      calc(0.9rem + env(safe-area-inset-bottom, 0px));
  }
  .sidebar.is-collapsed .nav-link {
    justify-content: flex-start;
    padding: 0.625rem 0.75rem;
  }
  .user-profile {
    min-height: 52px;
    border-radius: 0.75rem;
    padding: 0.5rem 0.45rem;
  }
  .user-avatar {
    width: 38px;
    height: 38px;
    font-size: 0.88rem;
  }
  .user-name {
    font-size: 0.84rem;
  }
  .user-email {
    font-size: 0.67rem;
  }
  .sidebar.is-collapsed .nav-text,
  .sidebar.is-collapsed .user-details,
  .sidebar.is-collapsed .options-icon,
  .sidebar.is-collapsed .clinic-name {
    opacity: 1;
    width: auto;
    display: block;
  }
  .sidebar.is-collapsed .sidebar-header {
    justify-content: flex-start;
  }
}

/* Trial Alert Styles */
.trial-alert {
  margin: 0.5rem 0;
  padding: 0.75rem;
  border-radius: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.trial-alert.success {
  background-color: var(--ds-green-50); /* Green 50 */
  border: 1px solid var(--ds-green-200); /* Green 200 */
}

.trial-content {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.trial-icon-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background-color: var(--ds-green-100); /* Green 100 */
  flex-shrink: 0;
}

.trial-icon {
  color: var(--ds-green-600); /* Green 600 */
}

.trial-info {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.trial-title {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--ds-green-700); /* Green 700 */
}

.trial-days {
  font-size: 0.75rem;
  color: var(--ds-green-600); /* Green 600 */
}
</style>
