<script setup lang="ts">
/**
 * Recuperação quando não foi possível carregar as permissões. O App.vue mostra
 * esta tela no lugar do conteúdo (a URL é mantida); "Tentar novamente" refaz a
 * carga e reavalia a rota no router. Ver docs/permissoes.md.
 */
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { WifiOff } from 'lucide-vue-next'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppButton from '@/components/global/AppButton.vue'
import { usePermissionsStore } from '@/stores/permissions'

const permissions = usePermissionsStore()
const route = useRoute()
const router = useRouter()
const retrying = ref(false)
const failedAgain = ref(false)

async function retry(): Promise<void> {
  retrying.value = true
  failedAgain.value = false
  try {
    const ok = await permissions.load()
    if (!ok) { failedAgain.value = true; return }
    await router.replace({ path: route.path, query: route.query, hash: route.hash, force: true })
  } finally {
    retrying.value = false
  }
}
</script>

<template>
  <section class="permissions-unavailable" aria-live="polite">
    <AppEmptyState
      :icon="WifiOff"
      title="Não conseguimos conferir seus acessos"
      :text="failedAgain
        ? 'Ainda não deu certo. Verifique sua internet e tente de novo em alguns instantes. Nada do que você fez foi perdido.'
        : 'Para sua segurança, só mostramos as telas depois de confirmar o que você pode acessar. Verifique sua internet e tente de novo.'"
    />
    <div class="permissions-unavailable__actions">
      <AppButton variant="primary" :loading="retrying" @click="retry">Tentar novamente</AppButton>
    </div>
  </section>
</template>

<style scoped>
.permissions-unavailable {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
  padding: var(--ds-space-6, 1.5rem);
}
.permissions-unavailable__actions {
  display: flex;
  justify-content: center;
}
</style>
