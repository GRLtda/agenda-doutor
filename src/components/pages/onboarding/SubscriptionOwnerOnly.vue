<script setup lang="ts">
/**
 * Clínica sem assinatura ativa e membro sem `assinatura.manage` (só o owner gerencia):
 * não mostra checkout, pede para falar com o proprietário. Ver docs/permissoes.md.
 */
import { LockKeyhole } from 'lucide-vue-next'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppButton from '@/components/global/AppButton.vue'
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'

const authStore = useAuthStore()
const router = useRouter()

async function recheck() {
  await authStore.fetchUser()
  router.go(0)
}
async function leave() {
  await authStore.logout()
  router.push({ name: 'login' })
}
</script>

<template>
  <section class="owner-only">
    <AppEmptyState
      :icon="LockKeyhole"
      title="A assinatura da clínica precisa ser renovada"
      text="Só o proprietário da clínica pode gerenciar a assinatura. Peça a ele para regularizá-la e depois volte aqui."
    />
    <div class="owner-only__actions">
      <AppButton variant="primary" @click="recheck">Já foi regularizada? Conferir de novo</AppButton>
      <AppButton variant="outline" @click="leave">Sair</AppButton>
    </div>
  </section>
</template>

<style scoped>
.owner-only {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-4, 1rem);
  min-height: 100vh;
  padding: var(--ds-space-6, 1.5rem);
}
.owner-only__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--ds-space-3, 0.75rem);
}
</style>
