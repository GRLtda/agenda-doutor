<script setup>
// Tabela de modelos (termos de consentimento e anamnese) com seleção em lote.
// Documentação: docs/termos-e-anamneses.md
import { computed, ref, watch } from 'vue'
import { useToast } from 'vue-toastification'
import { Copy, FilePlus2, Pencil, Trash2 } from 'lucide-vue-next'
import AppTableList from '@/components/global/AppTableList.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppButton from '@/components/global/AppButton.vue'
import { Checkbox } from '@/components/ui/checkbox'

const props = defineProps({
  items: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  // Colunas depois do nome: [{ key, label, hideOnMobile? }]. O conteúdo vem do slot `cell-<key>`.
  columns: { type: Array, default: () => [] },
  caption: { type: String, required: true },
  itemSingular: { type: String, default: 'modelo' },
  itemPlural: { type: String, default: 'modelos' },
  emptyTitle: { type: String, default: 'Nenhum modelo cadastrado' },
  emptyText: { type: String, default: 'Crie o primeiro modelo para começar.' },
  // Recebe a lista de ids e devolve { deleted, failed } (quantidades).
  deleteTemplates: { type: Function, required: true },
})
const emit = defineEmits(['edit', 'duplicate', 'create'])

const toast = useToast()
const selectedKeys = ref([])
const pendingIds = ref([])
const isDeleting = ref(false)

const isConfirmOpen = computed({
  get: () => pendingIds.value.length > 0,
  set: (open) => { if (!open) pendingIds.value = [] },
})
const confirmTitle = computed(() =>
  pendingIds.value.length === 1
    ? `Excluir este ${props.itemSingular}?`
    : `Excluir ${pendingIds.value.length} ${props.itemPlural}?`,
)
const confirmDescription = computed(() =>
  'Esta ação é permanente e não pode ser desfeita.',
)
const columnCount = computed(() => props.columns.length + 3)

// Remove da seleção o que saiu da lista (excluído ou recarregado).
watch(() => props.items, (items) => {
  const ids = new Set(items.map((item) => item._id))
  const kept = selectedKeys.value.filter((id) => ids.has(id))
  if (kept.length !== selectedKeys.value.length) selectedKeys.value = kept
})

function askDelete(ids) { pendingIds.value = [...ids] }

async function confirmDelete() {
  const ids = [...pendingIds.value]
  isDeleting.value = true
  try {
    const { deleted, failed } = await props.deleteTemplates(ids)
    if (deleted) toast.success(deleted === 1 ? `1 ${props.itemSingular} excluído.` : `${deleted} ${props.itemPlural} excluídos.`)
    if (failed) toast.error(`Não foi possível excluir ${failed} ${failed === 1 ? props.itemSingular : props.itemPlural}. Tente novamente em instantes.`)
  } finally {
    isDeleting.value = false
    pendingIds.value = []
  }
}
</script>

<template>
  <AppTableList
    v-model:selected-keys="selectedKeys"
    class="templates-table"
    :items="items"
    selectable
    hide-header
    selection-position="floating"
    :selection-item-singular="itemSingular"
    :selection-item-plural="itemPlural"
  >
    <template #selection-actions="{ selectedKeys: keys, close }">
      <button type="button" class="dropdown-item delete" @click="close(); askDelete(keys)">
        <Trash2 :size="14" />Excluir {{ keys.length === 1 ? itemSingular : itemPlural }}
      </button>
    </template>

    <template #default="{ isSelected, selectRow, selectAll, allSelected, someSelected }">
      <div class="table-container" :aria-busy="loading">
        <table>
          <caption class="sr-only">{{ caption }}</caption>
          <thead>
            <tr>
              <th class="selection-cell">
                <Checkbox
                  :model-value="someSelected ? 'indeterminate' : allSelected"
                  :disabled="loading || !items.length"
                  :aria-label="`Selecionar todos os ${itemPlural}`"
                  @update:model-value="selectAll($event === true)"
                />
              </th>
              <th scope="col">Nome</th>
              <th v-for="column in columns" :key="column.key" scope="col" :class="{ 'hide-mobile': column.hideOnMobile }">{{ column.label }}</th>
              <th scope="col" class="actions-cell">Ações</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="loading && !items.length">
              <tr v-for="n in 5" :key="n">
                <td class="selection-cell"><AppSkeleton width="16px" height="16px" /></td>
                <td><AppSkeleton width="200px" /></td>
                <td v-for="column in columns" :key="column.key" :class="{ 'hide-mobile': column.hideOnMobile }"><AppSkeleton width="110px" /></td>
                <td class="actions-cell"><AppSkeleton width="28px" height="28px" /></td>
              </tr>
            </template>
            <tr v-else-if="!items.length">
              <td :colspan="columnCount" class="state-cell">
                <AppEmptyState :title="emptyTitle" :text="emptyText" :icon="FilePlus2" />
                <div class="empty-action"><AppButton variant="primary" @click="emit('create')"><FilePlus2 :size="16" />Criar novo modelo</AppButton></div>
              </td>
            </tr>
            <tr
              v-for="item in items"
              v-else
              :key="item._id"
              class="template-row"
              :class="{ 'is-selected': isSelected(item) }"
              @click="emit('edit', item._id)"
            >
              <td class="selection-cell" @click.stop>
                <Checkbox :model-value="isSelected(item)" :aria-label="`Selecionar ${item.name}`" @update:model-value="selectRow(item, $event === true)" />
              </td>
              <td><button type="button" class="template-name" @click.stop="emit('edit', item._id)">{{ item.name }}</button></td>
              <td v-for="column in columns" :key="column.key" :class="{ 'hide-mobile': column.hideOnMobile }">
                <slot :name="`cell-${column.key}`" :item="item" />
              </td>
              <td class="actions-cell" @click.stop>
                <AppDropdownActions menu-width="200px">
                  <template #default="{ close }">
                    <button type="button" class="dropdown-item" @click="close(); emit('edit', item._id)"><Pencil :size="14" />Editar</button>
                    <button type="button" class="dropdown-item" @click="close(); emit('duplicate', item._id)"><Copy :size="14" />Duplicar</button>
                    <button type="button" class="dropdown-item delete" @click="close(); askDelete([item._id])"><Trash2 :size="14" />Excluir</button>
                  </template>
                </AppDropdownActions>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </AppTableList>

  <AppConfirmDialog
    v-model="isConfirmOpen"
    :title="confirmTitle"
    :description="confirmDescription"
    confirm-label="Excluir"
    :loading="isDeleting"
    @confirm="confirmDelete"
  />
</template>

<style scoped>
.templates-table { height: auto; }
.table-container { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 1rem 1.25rem; text-align: left; border-bottom: 1px solid var(--ds-slate-200); vertical-align: middle; white-space: nowrap; font-size: .875rem; }
th { background: var(--ds-slate-100); color: var(--ds-slate-500); font-size: .75rem; font-weight: 500; letter-spacing: .01em; }
thead th { height: 44px; padding-top: 0; padding-bottom: 0; box-shadow: inset 0 -1px var(--ds-slate-200); border-bottom: 0; }
thead .selection-cell { line-height: 0; }
tbody tr:last-child td { border-bottom: none; }
.selection-cell { width: 48px; padding-right: .5rem; }
.template-row { cursor: pointer; }
.template-row:hover, .template-row.is-selected { background: var(--ds-slate-100); }
.template-name { color: var(--preto); font-weight: 600; text-align: left; max-width: 320px; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
.template-name:hover { color: var(--azul-principal); }
.template-name:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; border-radius: var(--ds-radius-xs); }
.actions-cell { text-align: right; width: 70px; }
.state-cell { white-space: normal; text-align: center; padding: 3rem 1rem; }
.empty-action { display: flex; justify-content: center; margin-top: var(--ds-space-4); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
@media (max-width: 768px) {
  .hide-mobile { display: none; }
  th, td { padding: .875rem .5rem; }
  .selection-cell { width: 40px; padding-left: 1rem; }
  .actions-cell { width: 56px; padding-right: .75rem; }
  /* O nome quebra em linhas para a tabela caber na tela sem rolar de lado. */
  .template-name { max-width: none; white-space: normal; overflow-wrap: anywhere; }
}
</style>
