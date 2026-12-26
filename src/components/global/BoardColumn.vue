<script setup>
// Coluna do quadro (Atendimentos e Funil): ícone na cor, nome, número, cartões, carregando e vazia.
// Quem usa dá a altura e o `data-kanban-status`, que diz ao arraste onde o cartão caiu. Contrato: docs/atendimento.md#quadro-de-atendimentos
import AppSkeleton from '@/components/global/AppSkeleton.vue'
defineProps({
  label: { type: String, required: true },
  icon: { type: [Object, Function], required: true },
  color: { type: String, required: true },
  count: { type: Number, default: 0 },
  empty: { type: String, default: '' }, // com texto, a coluna aparece vazia
  loading: Boolean,
  isDropTarget: Boolean,
})
</script>

<template>
  <section class="kanban-column" :class="{ 'is-drop-target': isDropTarget }" :aria-label="label">
    <header class="column-header">
      <div class="column-title-wrapper">
        <component :is="icon" :size="16" class="column-icon" :style="{ color }" aria-hidden="true" />
        <span class="column-title">{{ label }}</span>
      </div>
      <AppSkeleton v-if="loading" width="16px" height="14px" />
      <span v-else class="column-count">{{ count }}</span>
    </header>

    <div class="column-content">
      <template v-if="loading">
        <div v-for="n in 2" :key="n" class="skeleton-card">
          <div class="skeleton-line"><AppSkeleton width="48px" height="18px" /><AppSkeleton width="58px" height="11px" /></div>
          <AppSkeleton width="70%" height="14px" />
          <AppSkeleton width="52%" height="11px" />
          <AppSkeleton height="32px" border-radius="8px" />
        </div>
      </template>
      <template v-else>
        <TransitionGroup name="card" tag="div" class="cards-wrapper"><slot /></TransitionGroup>
        <div v-if="empty" class="empty-column">
          <component :is="icon" :size="24" class="empty-icon" aria-hidden="true" />
          <span>{{ empty }}</span>
        </div>
        <slot name="end" />
      </template>
    </div>
  </section>
</template>

<style scoped>
.kanban-column { display: flex; flex: 1; flex-direction: column; min-width: 0; border: 1px solid transparent; border-radius: 16px; background-color: var(--ds-surface-subtle); transition: border-color 0.22s ease, box-shadow 0.22s ease, background-color 0.22s ease; }
.kanban-column.is-drop-target { border-color: var(--ds-brand-200); background-color: var(--branco); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ds-blue-500) 10%, transparent), 0 6px 16px color-mix(in srgb, var(--ds-slate-900) 4%, transparent); }
.column-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); padding: var(--ds-space-3); overflow: hidden; }
.column-title-wrapper { display: flex; align-items: center; gap: 0.5rem; min-width: 0; overflow: hidden; }
.column-title { flex-shrink: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-base); font-weight: 600; color: var(--ds-text); }
.column-count { padding: 0 var(--ds-space-2); font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-muted); }
/* Cartão estreito: a barra de rolagem à mostra roubaria a largura do telefone. */
.column-content { display: flex; flex: 1; flex-direction: column; gap: 0.5rem; padding: var(--ds-space-1) var(--ds-space-2) var(--ds-space-2); overflow-y: auto; scrollbar-width: none; }
.column-content::-webkit-scrollbar { display: none; }
.cards-wrapper { display: flex; flex-direction: column; gap: 0.75rem; }
.empty-column { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem; padding: 2rem 1rem; text-align: center; font-size: 0.85rem; color: var(--ds-slate-400); }
.empty-icon { opacity: 0.5; }
.skeleton-card { display: flex; flex-direction: column; gap: 10px; padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background-color: var(--ds-surface); }
.skeleton-line { display: flex; align-items: flex-end; gap: 6px; }
</style>
