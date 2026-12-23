<script setup>
import AppToaster from '@/components/global/AppToaster.vue'
import RolesManager from '@/components/pages/configuracoes/permissions/RolesManager.vue'
import EmployeesSettings from '@/views/pages/configuracoes/tabs/EmployeesSettings.vue'

const showRoles = new URLSearchParams(window.location.search).get('tela') === 'cargos'
</script>

<template>
  <div class="preview-shell">
    <header class="preview-header">
      <div id="tab-actions" class="preview-actions"></div>
      <div><h2>Membros da Equipe</h2><p>Acessos, papéis e convites da equipe.</p></div>
    </header>
    <RolesManager v-if="showRoles" />
    <EmployeesSettings v-else />
    <AppToaster />
  </div>
</template>

<style scoped>
.preview-shell { max-width: 1100px; margin: 0 auto; padding: 2rem 1rem; }
.preview-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.5rem; }
.preview-actions { order: 2; }
.preview-header h2 { font-size: 1.5rem; font-weight: 700; }
.preview-header p { color: var(--cinza-texto); }
</style>
