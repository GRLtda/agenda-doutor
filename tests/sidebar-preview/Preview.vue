<script setup>
import { useLayoutStore } from '@/stores/layout'
import Sidebar from '@/components/layout/Sidebar.vue'

const layout = useLayoutStore()
</script>

<template>
  <div class="preview-shell">
    <Sidebar :is-collapsed="layout.isSidebarCollapsed" />
    <main class="preview-content">
      <button type="button" class="preview-toggle" @click="layout.toggleSidebar()">
        {{ layout.isSidebarCollapsed ? 'Expandir sidebar' : 'Recolher sidebar' }}
      </button>
      <p>Passe o mouse sobre Prontuário, Financeiro, Marketing ou Estoque com a sidebar recolhida.</p>
    </main>
  </div>
</template>

<style scoped>
.preview-shell {
  display: flex;
  min-height: 100dvh;
  background-color: var(--ds-slate-50);
}
.preview-content {
  flex: 1;
  padding: 2rem;
  color: var(--ds-slate-600);
  font-size: 0.875rem;
}
.preview-toggle {
  margin-bottom: 1rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.5rem;
  background-color: var(--branco);
  cursor: pointer;
}
</style>
