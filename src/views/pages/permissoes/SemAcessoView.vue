<script setup lang="ts">
/**
 * Tela "Sem acesso": aparece só quando o membro não tem NENHUMA tela liberada.
 * Não revela o que existe na tela pedida. Ver docs/permissoes.md.
 */
import { computed } from 'vue'
import { ShieldOff } from 'lucide-vue-next'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppButton from '@/components/global/AppButton.vue'
import { usePermissionsStore } from '@/stores/permissions'

const permissions = usePermissionsStore()
const roleText = computed(() => (permissions.roleName ? ` Seu cargo atual é ${permissions.roleName}.` : ''))
</script>

<template>
  <section class="no-access">
    <AppEmptyState
      :icon="ShieldOff"
      title="Você ainda não tem acesso a nenhuma tela"
      :text="`Seu cargo não libera nenhuma área da clínica.${roleText} Peça ao responsável pela clínica para ajustar seus acessos.`"
    />
    <div class="no-access__actions">
      <AppButton variant="secondary" :loading="permissions.status === 'loading'" @click="permissions.load()">
        Conferir meus acessos de novo
      </AppButton>
    </div>
  </section>
</template>

<style scoped>
.no-access {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
  padding: var(--ds-space-6, 1.5rem);
}
.no-access__actions {
  display: flex;
  justify-content: center;
}
</style>
