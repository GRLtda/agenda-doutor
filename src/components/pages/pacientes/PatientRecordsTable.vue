<script setup>
// Tabela das abas do paciente que só listam registros (Termos, Anamneses), sobre o AppTableList.
// Não tem seleção em lote (sem `selectable`/checkbox) porque essas abas não têm ações em massa;
// as ações de cada linha ficam no menu de três pontos. Documentação: docs/detalhes-paciente.md
import { computed } from 'vue'
import AppTableList from '@/components/global/AppTableList.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'

const props = defineProps({
  items: { type: Array, default: () => [] },
  // Enquanto carrega (primeira carga e recarga manual) a tabela mostra só o esqueleto.
  loading: { type: Boolean, default: false },
  loadingLabel: { type: String, default: 'Carregando' },
  // [{ key, label, hideOnMobile?, skeletonWidth? }]. O conteúdo vem do slot `cell-<key>`.
  columns: { type: Array, required: true },
  caption: { type: String, required: true },
  itemKey: { type: String, default: '_id' },
  emptyTitle: { type: String, required: true },
  emptyText: { type: String, required: true },
  emptyIcon: { type: [Object, Function], default: null },
  // Decide se a linha tem ações (senão a célula fica vazia, sem os três pontos).
  rowHasActions: { type: Function, default: () => true },
  // Se devolver true, clicar na linha emite `row-click` (atalho do mouse; a mesma ação
  // precisa existir no menu da linha para quem usa teclado).
  rowClickable: { type: Function, default: null },
  actionsLabel: { type: String, default: 'Ações' },
  skeletonRows: { type: Number, default: 3 },
})
const emit = defineEmits(['row-click'])

const columnCount = computed(() => props.columns.length + 1)

function onRowClick(item) {
  if (props.rowClickable?.(item)) emit('row-click', item)
}
</script>

<template>
  <AppTableList class="patient-records-table" :items="items" hide-header>
    <div class="table-container" :aria-busy="loading">
      <table>
        <caption class="sr-only">
          {{ caption }}
          <span v-if="loading" role="status" :aria-label="loadingLabel" />
        </caption>
        <thead>
          <tr>
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :class="{ 'hide-mobile': column.hideOnMobile }"
            >{{ column.label }}</th>
            <th scope="col" class="actions-cell">
              <span class="sr-only">{{ actionsLabel }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <template v-if="loading">
            <tr v-for="n in skeletonRows" :key="n">
              <td
                v-for="column in columns"
                :key="column.key"
                :class="{ 'hide-mobile': column.hideOnMobile }"
              ><AppSkeleton :width="column.skeletonWidth || '9rem'" /></td>
              <td class="actions-cell"><AppSkeleton width="28px" height="28px" /></td>
            </tr>
          </template>
          <tr v-else-if="!items.length">
            <td :colspan="columnCount" class="state-cell">
              <AppEmptyState :title="emptyTitle" :text="emptyText" :icon="emptyIcon" />
              <div v-if="$slots['empty-action']" class="empty-action"><slot name="empty-action" /></div>
            </td>
          </tr>
          <tr
            v-for="item in items"
            v-else
            :key="item[itemKey]"
            :class="{ 'is-clickable': rowClickable && rowClickable(item) }"
            @click="onRowClick(item)"
          >
            <td
              v-for="column in columns"
              :key="column.key"
              :class="{ 'hide-mobile': column.hideOnMobile }"
            >
              <slot :name="`cell-${column.key}`" :item="item">{{ item[column.key] }}</slot>
            </td>
            <td class="actions-cell" @click.stop>
              <AppDropdownActions v-if="rowHasActions(item)" menu-width="200px">
                <template #default="{ close }">
                  <slot name="row-actions" :item="item" :close="close" />
                </template>
              </AppDropdownActions>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AppTableList>
</template>

<style scoped>
.patient-records-table { height: auto; }
.table-container { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 1rem; text-align: left; border-bottom: 1px solid var(--ds-slate-200); vertical-align: middle; white-space: nowrap; font-size: .875rem; }
th { background: var(--ds-slate-100); color: var(--ds-slate-500); font-size: .75rem; font-weight: 500; letter-spacing: .01em; }
thead th { height: 44px; padding-top: 0; padding-bottom: 0; box-shadow: inset 0 -1px var(--ds-slate-200); border-bottom: 0; }
tbody tr:last-child td { border-bottom: none; }
/* O nome (1ª coluna) quebra de linha em vez de empurrar a tabela para fora da tela. */
tbody td:first-child { white-space: normal; min-width: 8rem; }
.is-clickable { cursor: pointer; }
.is-clickable:hover { background: var(--ds-slate-100); }
.actions-cell { text-align: right; width: 70px; }
.state-cell { white-space: normal; text-align: center; padding: 3rem 1rem; }
.empty-action { display: flex; justify-content: center; margin-top: var(--ds-space-4); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
@media (max-width: 768px) {
  .hide-mobile { display: none; }
  th, td { padding: .875rem 1rem; }
  .actions-cell { position: sticky; right: 0; background: var(--branco); box-shadow: -1px 0 var(--ds-slate-200); }
  thead .actions-cell { background: var(--ds-slate-100); }
  .is-clickable:hover .actions-cell { background: var(--ds-slate-100); }
}
</style>
