<script setup>
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import Sidebar from '@/components/layout/Sidebar.vue'
import TopBar from '@/components/layout/TopBar.vue'
import MobileTabBar from '@/components/layout/MobileTabBar.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import SubscriptionModal from '@/components/global/SubscriptionModal.vue'
import { lazyComponent } from '@/utils/lazyComponent'
const SettingsView = lazyComponent(() => import('@/views/pages/configuracoes/SettingsView.vue'), { overlay: true })
const ProfileModal = lazyComponent(() => import('@/views/pages/profile/ProfileModal.vue'), { overlay: true })
import PaymentErrorBanner from '@/components/layout/PaymentErrorBanner.vue'
import LiaChatDrawer from '@/components/lia/LiaChatDrawer.vue'
import LiaLauncher from '@/components/lia/LiaLauncher.vue'
import RetrospectiveOverlay from '@/features/retrospective/components/RetrospectiveOverlay.vue'
import AttendanceHost from '@/components/pages/atendimentos/session/AttendanceHost.vue'
import FeatureNoticeHost from '@/features/feature-notices/FeatureNoticeHost.vue'
import { useAttendanceSessionStore } from '@/stores/attendanceSession'
import { useRealtimeSession } from '@/composables/useRealtimeSession'
import { useRetrospectiveOpener } from '@/features/retrospective/composables/useRetrospectiveOpener'
import { useLayoutStore } from '@/stores/layout'
import { useAuthStore } from '@/stores/auth'
import { usePermissionsStore } from '@/stores/permissions'
import { useClinicStore } from '@/stores/clinic'
import { useLiaStore } from '@/stores/lia'
import { useToast } from '@/lib/toast'

useRealtimeSession()
const route = useRoute()
const router = useRouter()
const layoutStore = useLayoutStore()
const authStore = useAuthStore()
const clinicStore = useClinicStore()
const liaStore = useLiaStore()
const toast = useToast()
const retrospective = useRetrospectiveOpener()
const attendanceSession = useAttendanceSessionStore()

// Saiu da área logada (logout, sessão expirada): o atendimento minimizado não pode sobreviver.
onBeforeUnmount(() => attendanceSession.close())

const isMobileSidebarOpen = ref(false)
const isAppointmentModalOpen = ref(false)
const isOpeningPaymentPortal = ref(false)

// Barra do celular: some na tela cheia e dentro de uma conversa, onde fica o campo de escrever.
const isPhone = useMediaQuery('(max-width: 768px)')
const hasTabBar = computed(() => isPhone.value && !route.meta.layout?.fullscreen && !(route.name === 'marketing-chat' && route.query.c))
// No celular a TopBar some; o Resumo abre a mesma busca por aqui.
const topBar = ref(null)
provide('openSearch', () => topBar.value?.openSearch())
const main = ref(null)
function animatePage(side) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  main.value?.animate?.([{ opacity: 0, transform: side ? `translateX(${side * 28}px)` : 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
}
// Estas telas abrem a própria gaveta (com o dia escolhido) e se atualizam depois de salvar.
const ownSchedule = ['resumo-dashboard', 'calendario', 'atendimentos']
function openSchedule() {
  if (ownSchedule.includes(route.name)) router.replace({ query: { ...route.query, create: '1' } })
  else isAppointmentModalOpen.value = true
}
const dismissedUntil = ref(0)

const paymentBannerStorageKey = computed(() => {
  const userId = authStore.user?._id || authStore.user?.id
  const clinicId = authStore.user?.clinic?._id || authStore.user?.clinic?.id
  if (!userId || !clinicId) return null
  return `payment-error-banner-dismissed:${clinicId}:${userId}`
})

const hasActivePaymentError = computed(() => Boolean(clinicStore.subscriptionStatus?.paymentError))
// Aviso de pagamento e status da assinatura: só para quem gerencia a assinatura.
const permissionsStore = usePermissionsStore()
const isOwner = computed(() => permissionsStore.can('assinatura.manage'))
// Mesma condição do LiaLauncher: sem o botão na tela, não há o que desviar.
const hasLiaLauncher = computed(() => liaStore.isAvailable && permissionsStore.can('lia.use'))
const isDismissed = computed(() => dismissedUntil.value > Date.now())
const shouldShowPaymentErrorBanner = computed(
  () => isOwner.value && hasActivePaymentError.value && !isDismissed.value
)

const isSettingsModalOpen = computed(() => {
  const queryValue = route.query.settings
  const normalized = Array.isArray(queryValue) ? queryValue[0] : queryValue
  return normalized === '1' || normalized === 'true'
})

const isProfileModalOpen = computed(() => {
  const queryValue = route.query.profile
  const normalized = Array.isArray(queryValue) ? queryValue[0] : queryValue
  return normalized === '1' || normalized === 'true'
})

const closeSettingsModal = () => {
  router.replace({
    query: {
      ...route.query,
      settings: undefined,
      tab: undefined,
    },
  })
}

const closeProfileModal = () => {
  router.replace({
    query: {
      ...route.query,
      profile: undefined,
      profileTab: undefined,
    },
  })
}

const loadDismissal = () => {
  if (!paymentBannerStorageKey.value) return
  const stored = Number(localStorage.getItem(paymentBannerStorageKey.value) || 0)
  dismissedUntil.value = Number.isFinite(stored) ? stored : 0
}

const dismissPaymentErrorBanner = () => {
  if (!paymentBannerStorageKey.value) return
  const nextVisibleAt = Date.now() + 24 * 60 * 60 * 1000
  dismissedUntil.value = nextVisibleAt
  localStorage.setItem(paymentBannerStorageKey.value, String(nextVisibleAt))
}

const openPaymentPortal = async () => {
  isOpeningPaymentPortal.value = true
  const response = await clinicStore.createPortalSession()
  isOpeningPaymentPortal.value = false

  if (response.success && response.data.url) {
    window.location.href = response.data.url
    return
  }

  toast.error(response.error || 'Erro ao acessar portal de pagamento.')
}

onMounted(async () => {
  loadDismissal()
  if (isOwner.value) {
    await clinicStore.getSubscriptionStatus()
  }
})

watch(() => authStore.user, () => { void liaStore.initialize() }, { deep: true, immediate: true })

watch(paymentBannerStorageKey, () => {
  loadDismissal()
})

watch(
  () => clinicStore.subscriptionStatus?.paymentError,
  (paymentError) => {
    if (!paymentError && paymentBannerStorageKey.value) {
      dismissedUntil.value = 0
      localStorage.removeItem(paymentBannerStorageKey.value)
    }
  }
)

watch(
  () => route.query,
  (query) => {
    if (query.success === 'true') {
      toast.success('Assinatura realizada com sucesso!')
      router.replace({ query: { ...query, success: undefined } })
    } else if (query.canceled === 'true') {
      toast.info('Assinatura cancelada ou nao finalizada.')
      router.replace({ query: { ...query, canceled: undefined } })
    }
  },
  { immediate: true }
)

watch(
  () => route.fullPath,
  () => {
    isMobileSidebarOpen.value = false
  }
)
</script>

<template>
  <div class="app-layout" :class="{ 'with-tab-bar': hasTabBar }">
    <PaymentErrorBanner
      v-if="shouldShowPaymentErrorBanner"
      :loading="isOpeningPaymentPortal"
      @dismiss="dismissPaymentErrorBanner"
      @open-payment="openPaymentPortal"
    />

    <div class="unified-container">
      <Sidebar
        v-if="!route.meta.layout?.fullscreen"
        class="sidebar-component"
        :class="{ 'is-mobile-open': isMobileSidebarOpen, 'is-collapsed': layoutStore.isSidebarCollapsed }"
        :is-collapsed="layoutStore.isSidebarCollapsed"
        @close="isMobileSidebarOpen = false"
        @toggle-collapse="layoutStore.toggleSidebar()"
      />

      <div class="main-panel">
        <TopBar
          ref="topBar"
          v-if="!route.meta.layout?.fullscreen"
          :is-sidebar-collapsed="layoutStore.isSidebarCollapsed"
          @toggle-sidebar="isMobileSidebarOpen = true"
          @toggle-collapse="layoutStore.toggleSidebar()"
          @open-schedule-modal="isAppointmentModalOpen = true"
        />

        <main ref="main" class="main-content" :class="{ 'no-padding': route.meta.layout?.noPadding, 'has-lia': hasLiaLauncher, 'has-tab-bar': hasTabBar }">
          <RouterView />
        </main>
      </div>
    </div>

    <MobileTabBar v-if="hasTabBar" :menu-open="isMobileSidebarOpen" @menu="isMobileSidebarOpen = true" @schedule="openSchedule" @travel="animatePage" />

    <CreateAppointmentModal
      v-if="isAppointmentModalOpen"
      @close="isAppointmentModalOpen = false"
    />

    <SubscriptionModal />
    <SettingsView v-if="isSettingsModalOpen" @close="closeSettingsModal" />
    <ProfileModal v-if="isProfileModalOpen" @close="closeProfileModal" />
    <LiaChatDrawer v-if="hasLiaLauncher" :open="liaStore.isOpen" @close="liaStore.isOpen = false" />
    <LiaLauncher />
    <RetrospectiveOverlay :open="retrospective.isOpen.value" @close="retrospective.close" />
    <AttendanceHost />
    <FeatureNoticeHost :paused="isMobileSidebarOpen || isSettingsModalOpen || isProfileModalOpen || isAppointmentModalOpen" />

    <Transition name="sidebar-overlay-fade">
      <div
        v-if="isMobileSidebarOpen"
        @click="isMobileSidebarOpen = false"
        class="sidebar-overlay"
      ></div>
    </Transition>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  background-color: var(--branco);
  height: 100dvh;
}

.unified-container {
  display: flex;
  flex: 1;
  overflow: hidden;
  /* Mesma cor da sidebar e da TopBar: o fundo do conteúdo é do .main-content (com o raio dele),
     para o canto arredondado não mostrar um quadrado de outra cor atrás da curva. */
  background-color: var(--ds-surface);
}

.main-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

.main-content {
  flex: 1;
  padding: 1.5rem;
  border-radius: 1rem 0 0 0;
  border: 1px solid var(--ds-slate-200);
  background-color: var(--ds-surface-subtle);
  overflow-y: auto;
}

.main-content.no-padding {
  padding: 0;
}

/* Folga só no fim da rolagem, para o botão da Lia não cobrir o que está embaixo. Não é padding:
   assim a tela de altura cheia (ex.: Pacientes) usa todo o espaço e a folga aparece ao descer. */
.main-content.has-lia:not(.no-padding)::after {
  content: '';
  display: block;
  height: 4rem;
}
/* Com a barra do celular, a página passa por trás do vidro e a folga cresce com ela. */
.main-content.has-tab-bar:not(.no-padding)::after {
  content: '';
  display: block;
  height: var(--lia-toolbar-offset, 5rem);
}
.main-content.has-tab-bar.has-lia:not(.no-padding)::after { height: calc(var(--lia-toolbar-offset, 5rem) + 3.5rem); }
/* Formulário com botões presos embaixo (classe takes-bottom): sem folga, eles vão até o fim da tela. */
.main-content.has-lia:not(.no-padding):has(.takes-bottom)::after,
.main-content.has-tab-bar:not(.no-padding):has(.takes-bottom)::after { content: none; }

.mobile-header {
  display: none;
}


.sidebar-overlay {
  position: fixed;
  inset: 0;
  background-color: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(8px) saturate(1.2);
  -webkit-backdrop-filter: blur(8px) saturate(1.2);
  z-index: 4999;
}

.sidebar-overlay-fade-enter-active,
.sidebar-overlay-fade-leave-active {
  transition: opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}

.sidebar-overlay-fade-enter-from,
.sidebar-overlay-fade-leave-to {
  opacity: 0;
}

@media (max-width: 1024px) {
  .unified-container {
    border: none;
    border-radius: 0;
    margin: 0;
  }

  .main-panel {
    width: 100%;
  }

  .main-content {
    padding: 1.5rem 1rem;
    border-radius: 0;
  }

  .main-content.no-padding {
    padding: 0;
  }
  .main-content.no-padding.has-tab-bar { padding-bottom: calc(var(--lia-toolbar-offset, 5rem) + 0.5rem); }

  .sidebar-component {
    position: fixed;
    inset: 0 auto 0 0;
    width: 100vw;
    max-width: 100vw;
    border-radius: 0;
    transform: translate3d(-104%, 0, 0) scale(0.985);
    transform-origin: left center;
    opacity: 0.92;
    transition: transform 0.52s cubic-bezier(0.22, 1, 0.36, 1),
      opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1);
    z-index: 5000;
    will-change: transform, opacity;
  }

  .sidebar-component.is-mobile-open {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 1;
    /* Só aberta: fechada, a sombra vazava na borda esquerda da tela. */
    box-shadow: 0 28px 60px rgba(15, 23, 42, 0.2);
  }

}

@media (max-width: 1024px) {
  .app-layout { height: calc(100dvh - var(--safe-top)); padding-bottom: var(--safe-bottom); }
  /* Com a barra de vidro, a página vai até o fim da tela, por trás dela. */
  .app-layout.with-tab-bar { padding-bottom: 0; }
  .main-content { overscroll-behavior: contain; }
}

@media (max-width: 768px) {
  .main-content { border: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-component,
  .sidebar-overlay-fade-enter-active,
  .sidebar-overlay-fade-leave-active {
    transition: none !important;
  }
}
</style>
