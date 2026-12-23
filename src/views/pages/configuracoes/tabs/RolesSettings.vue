<script setup>
/**
 * Aba "Cargos e Permissões" de Configurações. A lista e o editor ficam em
 * RolesManager; a aba só exige `equipe.view` (ver SettingsView). Docs: docs/permissoes.md.
 */
import RolesManager from '@/components/pages/configuracoes/permissions/RolesManager.vue'
</script>

<template>
  <RolesManager />
</template>
