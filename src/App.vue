<script setup>
import { computed, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppToaster from '@/components/global/AppToaster.vue'
import { useAuthStore } from '@/stores/auth'
import { useSeoStore } from '@/stores/seo'
// Banner de instabilidade desativado temporariamente (ver template).
// import ApiAvailabilityBanner from '@/components/layout/ApiAvailabilityBanner.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppButton from '@/components/global/AppButton.vue'
import LazyLoadError from '@/components/global/LazyLoadError.vue'
import { routeLoadFailed } from '@/services/routeLoadFailure'
import { isApiUnavailable } from '@/services/apiAvailability'
import { usePermissionsStore } from '@/stores/permissions'
import PermissoesIndisponiveisView from '@/views/pages/permissoes/PermissoesIndisponiveisView.vue'

const authStore = useAuthStore()
const seoStore = useSeoStore()
const route = useRoute()
const isRetryingConnection = ref(false)
const isRecoveringIdentity = ref(false)
const permissionsStore = usePermissionsStore()
// Sem conseguir conferir os acessos, nenhuma tela protegida é montada (docs/permissoes.md).
const needsPermissionsRecovery = computed(() => authStore.isAuthenticated && Boolean(authStore.user) && !route.meta.public && !route.meta.skipPermissionGuard && permissionsStore.status === 'error')
const needsIdentityRecovery = computed(() => authStore.isAuthenticated && !route.meta.public && (isRecoveringIdentity.value || (!authStore.user && authStore.sessionValidationUnavailable)))

async function retryConnection() {
  if (isRetryingConnection.value) return
  isRecoveringIdentity.value = needsIdentityRecovery.value
  isRetryingConnection.value = true
  try {
    const recovered = await authStore.checkAuth()
    // Reaplica as guardas de clínica/plano após recuperar um perfil ausente.
    if (recovered) await import('@/router').then(({ default: router }) => router.replace({ path: route.path, query: route.query, hash: route.hash, force: true }))
  } finally {
    isRetryingConnection.value = false
    isRecoveringIdentity.value = false
  }
}

watch(
  () => authStore.user?.clinic,
  (newClinic) => {
    if (newClinic && newClinic.themeColor) {
      seoStore.setThemeColor(newClinic.themeColor)
    } else {
      seoStore.setThemeColor('#FFFFFF')
    }
  },
  { immediate: true }
)
</script>

<template>
  <!-- Banner de instabilidade desativado temporariamente. Para reativar, descomente a linha abaixo.
  <ApiAvailabilityBanner :visible="isApiUnavailable" :loading="isRetryingConnection" :can-retry="authStore.isAuthenticated" @retry="retryConnection" />
  -->
  <main v-if="needsIdentityRecovery" class="session-recovery" :aria-busy="isRetryingConnection">
    <h1>Não foi possível carregar sua conta</h1>
    <p>Sua sessão foi preservada. Tente novamente para carregar suas informações.</p>
    <div class="session-skeleton"><AppSkeleton width="55%" height="24px" /><AppSkeleton height="90px" /><AppSkeleton width="75%" height="18px" /></div>
    <AppButton variant="outline" :loading="isRetryingConnection" @click="retryConnection">Tentar novamente</AppButton>
  </main>
  <PermissoesIndisponiveisView v-else-if="needsPermissionsRecovery" />
  <RouterView v-else />
  <LazyLoadError v-if="routeLoadFailed" overlay @close="routeLoadFailed = false" />
  <AppToaster />
</template>

<style scoped>
.session-recovery { max-width: 620px; margin: 130px auto 32px; padding: 24px; font-family: var(--fonte-principal); }
.session-recovery h1 { color: var(--ds-slate-800); font-size: 22px; font-weight: 600; }
.session-recovery p { color: var(--ds-slate-500); font-size: 14px; line-height: 1.5; }
.session-skeleton { display: flex; flex-direction: column; gap: 16px; margin: 24px 0; }
</style>
