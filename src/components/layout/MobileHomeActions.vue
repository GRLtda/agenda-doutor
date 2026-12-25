<script setup>
// No celular não há barra em cima: busca e avisos ficam ao lado da saudação do Resumo. Ver docs/barra-celular.md.
import { inject } from 'vue'
import { Search } from 'lucide-vue-next'
import NotificationsDropdown from '@/components/layout/NotificationsDropdown.vue'
import RetrospectiveShortcut from '@/features/retrospective/components/RetrospectiveShortcut.vue'

const openSearch = inject('openSearch', null)
</script>

<template>
  <div class="home-actions">
    <RetrospectiveShortcut />
    <button v-if="openSearch" type="button" class="search" aria-label="Pesquisar" @click="openSearch"><Search :size="20" aria-hidden="true" /></button>
    <NotificationsDropdown />
  </div>
</template>

<style scoped>
.home-actions { display: flex; flex-shrink: 0; align-items: center; gap: var(--ds-space-2); }
.search, .home-actions :deep(.nd-btn) { display: grid; place-items: center; width: 42px; height: 42px; padding: 0; border: 0; border-radius: 50%; background: var(--ds-surface-muted); color: var(--ds-text); cursor: pointer; }
.search:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
</style>
