<template>
  <div class="app-table-list-container">
    <div v-if="!hideHeader" class="filters-header">
      <div v-if="$slots.filters" class="filters-content">
        <slot name="filters"></slot>
      </div>
      <div v-if="$slots['header-info']" class="header-info">
        <slot name="header-info"></slot>
      </div>
    </div>

    <slot v-if="loading" name="loading">
      <div class="loading-state">Carregando...</div>
    </slot>

    <div v-else-if="isEmpty" class="empty-state">
      <h3>{{ emptyTitle || 'Nenhum resultado encontrado' }}</h3>
      <p>{{ emptyMessage || 'Tente ajustar os filtros ou verifique mais tarde.' }}</p>
    </div>

    <div v-else class="list-wrapper">
      <AppTableSelectionBar
        v-if="showSelectionBar && selectionPosition === 'top'"
        v-bind="selectionBarProps"
        @clear="clearSelection"
      >
        <template v-if="$slots['selection-buttons']" #buttons><slot name="selection-buttons" v-bind="selectionSlotProps" /></template>
        <template v-if="$slots['selection-actions']" #actions="{ close }"><slot name="selection-actions" v-bind="selectionSlotProps" :close="close" /></template>
      </AppTableSelectionBar>

      <div class="list-content">
        <slot
          :selectable="selectable"
          :is-selected="isSelected"
          :select-row="selectRow"
          :select-all="selectAll"
          :all-selected="allSelected"
          :some-selected="someSelected"
        ></slot>
      </div>

      <AppTableSelectionBar
        v-if="showSelectionBar && selectionPosition !== 'top'"
        v-bind="selectionBarProps"
        @clear="clearSelection"
      >
        <template v-if="$slots['selection-buttons']" #buttons><slot name="selection-buttons" v-bind="selectionSlotProps" /></template>
        <template v-if="$slots['selection-actions']" #actions="{ close }"><slot name="selection-actions" v-bind="selectionSlotProps" :close="close" /></template>
      </AppTableSelectionBar>

      <AppPagination
        v-if="pagination && pagination.pages > 1"
        :current-page="pagination.page"
        :total-pages="pagination.pages"
        :total-items="pagination.total"
        :limit="pagination.limit"
        @page-change="$emit('page-change', $event)"
      />
    </div>
  </div>
</template>

<script setup>
import AppPagination from '@/components/global/AppPagination.vue'
import AppTableSelectionBar from '@/components/global/AppTableSelectionBar.vue'
import { computed, useSlots } from 'vue'

const props = defineProps({
  selectable: { type: Boolean, default: false },
  items: { type: Array, default: () => [] },
  itemKey: { type: String, default: '_id' },
  selectedKeys: { type: Array, default: () => [] },
  loading: {
    type: Boolean,
    default: false,
  },
  isEmpty: {
    type: Boolean,
    default: false,
  },
  emptyTitle: {
    type: String,
    default: '',
  },
  emptyMessage: {
    type: String,
    default: '',
  },
  pagination: {
    type: Object,
    default: () => ({}),
  },
  hideHeader: {
    type: Boolean,
    default: false,
  },
  // Barra de seleção: aparece sozinha quando há linhas marcadas e a tabela usa os slots
  // #selection-actions (itens do menu "Ações") e/ou #selection-buttons (botões soltos).
  // Posição: 'floating' (padrão, cápsula fixa no centro do rodapé da janela) | 'top' | 'bottom' | 'inline'
  // (veja AppTableSelectionBar).
  selectionPosition: { type: String, default: 'floating' },
  selectionItemSingular: { type: String, default: 'item' },
  selectionItemPlural: { type: String, default: 'itens' },
  selectionActionsLabel: { type: String, default: 'Ações' },
  showSelectionCount: { type: Boolean, default: true },
  showSelectionClear: { type: Boolean, default: true },
})

const emit = defineEmits(['page-change', 'update:selectedKeys'])
const slots = useSlots()
const showSelectionBar = computed(
  () => props.selectable && props.selectedKeys.length > 0 && !!(slots['selection-actions'] || slots['selection-buttons']),
)
const selectionBarProps = computed(() => ({
  count: props.selectedKeys.length,
  position: props.selectionPosition,
  itemSingular: props.selectionItemSingular,
  itemPlural: props.selectionItemPlural,
  actionsLabel: props.selectionActionsLabel,
  showCount: props.showSelectionCount,
  showClear: props.showSelectionClear,
}))
const selectionSlotProps = computed(() => ({ selectedKeys: props.selectedKeys, clear: clearSelection }))
function clearSelection() { emit('update:selectedKeys', []) }
const isSelected = (item) => props.selectedKeys.includes(item[props.itemKey])
const allSelected = computed(() => props.items.length > 0 && props.items.every(isSelected))
const someSelected = computed(() => props.items.some(isSelected) && !allSelected.value)
function selectRow(item, checked) {
  if (!props.selectable) return
  const keys = new Set(props.selectedKeys)
  if (checked) keys.add(item[props.itemKey])
  else keys.delete(item[props.itemKey])
  emit('update:selectedKeys', [...keys])
}
function selectAll(checked) {
  if (!props.selectable) return
  const keys = new Set(props.selectedKeys)
  for (const item of props.items) {
    if (checked) keys.add(item[props.itemKey])
    else keys.delete(item[props.itemKey])
  }
  emit('update:selectedKeys', [...keys])
}
</script>

<style scoped>
.app-table-list-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--ds-slate-200);
  border-radius: 1rem;
  overflow: hidden;
  background: white;
  position: relative;
}

.filters-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1.25rem;
  background-color: var(--ds-slate-50);
  border-bottom: 1px solid var(--ds-slate-200);
  flex-shrink: 0;
}

.filters-content {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  flex-grow: 1;
}

.loading-state,
.empty-state {
  text-align: center;
  padding: 4rem 2rem;
  color: var(--cinza-texto);
  background-color: var(--branco);
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.empty-state h3 {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--preto);
  margin-bottom: 0.5rem;
}

.list-wrapper {
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  min-height: 0;
  overflow: hidden;
}

.list-content {
  flex-grow: 1;
  overflow-y: auto;
  display: flex; /* Para permitir que o slot ocupe altura se necessário */
  flex-direction: column; 
}

/* Responsividade Básica */
@media (max-width: 768px) {
  .app-table-list-container {
    border: none;
    border-radius: 0;
    height: 100%;
    min-height: auto;
  }
  
  .filters-header {
    flex-direction: column;
    align-items: stretch;
    padding: 1rem;
    gap: 0.75rem;
  }
  
  .filters-content {
    flex-direction: column;
    width: 100%;
  }

  .header-info {
    width: 100%;
    justify-content: center; /* Centraliza info em mobile se desejar */
    display: flex;
  }

  :deep(.pagination-container) {
    border-radius: 0;
    border-left: none;
    border-right: none;
  }
}
</style>
