<script setup>
import AppToaster from '@/components/global/AppToaster.vue'
import EmployeesSettings from '@/views/pages/configuracoes/tabs/EmployeesSettings.vue'
</script>

<template>
  <div class="preview-shell">
    <header class="preview-header">
      <div><h2>Membros da Equipe</h2><p>Acessos, papéis e convites da equipe.</p></div>
    </header>
    <EmployeesSettings />
    <AppToaster />
  </div>
</template>

<style scoped>
.preview-shell { max-width: 1100px; margin: 0 auto; padding: 2rem 1rem; }
.preview-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.5rem; }
.preview-header h2 { font-size: 1.5rem; font-weight: 700; }
.preview-header p { color: var(--cinza-texto); }
</style>
