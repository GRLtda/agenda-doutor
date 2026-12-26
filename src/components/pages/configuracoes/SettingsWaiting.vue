<script setup>
// Carregamento de uma parte de Configurações: o mesmo bloco, com as linhas ainda vazias.
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
defineProps({ title: { type: String, default: '' }, rows: { type: Number, default: 5 }, hasPicture: Boolean })
</script>

<template>
  <PatientPanel :title="title" flush role="status" aria-label="Carregando">
    <div v-for="n in rows" :key="n" class="waiting" aria-hidden="true">
      <AppSkeleton v-if="hasPicture" width="36px" height="36px" border-radius="50%" />
      <span><AppSkeleton :width="n % 2 ? '42%' : '30%'" height="14px" /><AppSkeleton :width="n % 2 ? '58%' : '66%'" height="12px" /></span>
      <AppSkeleton width="72px" height="14px" />
    </div>
  </PatientPanel>
</template>

<style scoped>
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 64px; padding: 10px var(--ds-space-4); }
.waiting + .waiting { border-top: 1px solid var(--ds-border); }
span { display: grid; flex: 1; gap: 8px; }
</style>
