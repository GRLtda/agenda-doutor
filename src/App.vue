<script setup>
import { computed, ref } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppToaster from '@/components/global/AppToaster.vue'
import { useAuthStore } from '@/stores/auth'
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
  <!-- O iPhone pinta a faixa da hora com a cor deste elemento (docs/barra-celular.md#topo). -->
  <div class="status-strip" aria-hidden="true" />
</template>

<style scoped>
.status-strip { display: none; }
@media (display-mode: standalone) and (max-width: 1024px) {
  /* Atrás da página (z-index negativo): o iPhone lê a cor, a pessoa nunca vê a tira. */
  .status-strip { position: fixed; z-index: -1; top: 0; left: 0; display: block; width: 100%; height: max(12px, var(--safe-top)); background-color: var(--branco); }
}
.session-recovery { max-width: 620px; margin: 130px auto 32px; padding: 24px; font-family: var(--fonte-principal); }
.session-recovery h1 { color: var(--ds-slate-800); font-size: 22px; font-weight: 600; }
.session-recovery p { color: var(--ds-slate-500); font-size: 14px; line-height: 1.5; }
.session-skeleton { display: flex; flex-direction: column; gap: 16px; margin: 24px 0; }
</style>
