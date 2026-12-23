<script setup>
import { usePermissions } from '@/composables/usePermissions'
import WorkflowCatalog from '@/components/pages/workflows/WorkflowCatalog.vue'
import { BookOpen } from 'lucide-vue-next'
import WorkflowListActions from '@/components/pages/workflows/WorkflowListActions.vue'
import WorkflowActionDialog from '@/components/pages/workflows/WorkflowActionDialog.vue'
import AppTableList from '@/components/global/AppTableList.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import { Checkbox } from '@/components/ui/checkbox'
import { useMediaQuery } from '@vueuse/core'
import { SlidersHorizontal } from 'lucide-vue-next'
import workflowsEmpty from '@/assets/illustrations/workflows-empty.svg?raw'
import { ref, onMounted, computed, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkflowsStore } from '@/stores/workflows'
import { useToast } from 'vue-toastification'
import { Plus, Workflow, Activity, Pause, Play, Trash2, Clock } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()

const workflowsStore = useWorkflowsStore()
const router = useRouter()
const toast = useToast()

const workflows = computed(() => workflowsStore.workflows)

// Estado do modal de criação
const showCreateModal = ref(false)
const showCatalog = ref(false)
const newWorkflowData = ref({
  name: '',
  description: ''
})
const isCreating = ref(false)

// Estado do modal de edição
const showEditModal = ref(false)
const editWorkflowData = ref({
  _id: null,
  name: '',
  description: ''
})
const isEditing = ref(false)

onMounted(async () => {
  await reloadWorkflows()
})

function goToWorkflow(id) {
  router.push(`/workflows/${id}`)
}

function openCreateModal() {
  newWorkflowData.value = {
    name: '',
    description: ''
  }
  showCreateModal.value = true
}

function closeCreateModal() {
  showCreateModal.value = false
  newWorkflowData.value = {
    name: '',
    description: ''
  }
}

async function handleCreate() {
  if (!newWorkflowData.value.name.trim()) {
    nameError.value = 'O nome do workflow é obrigatório.'
    return
  }

  isCreating.value = true
  try {
    const newWorkflow = await workflowsStore.createWorkflow({
      name: newWorkflowData.value.name.trim(),
      description: newWorkflowData.value.description.trim()
    })
    closeCreateModal()
    router.push(`/workflows/${newWorkflow._id}`)
  } catch (error) {
    // Erro já tratado no store
  } finally {
    isCreating.value = false
  }
}

const actionBusy = ref(false)
const actionDialog = ref(null)
function runAction(action, ids) {
  if (actionBusy.value || actionDialog.value || !ids.length) return
  actionDialog.value = { action, ids: [...ids], workflowName: ids.length === 1 ? workflows.value.find(w => w._id === ids[0])?.name || 'Fluxo selecionado' : 'Workflows selecionados' }
}
async function finishWorkflowAction({ action, mode, results = [], canceledCount }) {
  actionDialog.value = null; actionBusy.value = true
  try {
    const failed = results.filter(result => !result.success)
    await reloadWorkflows(); await nextTick()
    selectedKeys.value = failed.map(result => result.id).filter(id => visibleWorkflows.value.some(item => item._id === id))
    if (failed.length) toast.error(`${failed.length} workflow(s) não foram alterados. ${failed[0].message || 'Tente novamente.'}`)
    else toast.success(action === 'cancel_runs' ? `${canceledCount} execução(ões) cancelada(s).` : action === 'archive' ? 'Workflows excluídos.' : action === 'deactivate' ? mode === 'new_only' ? 'Workflows inativados para novos atendimentos. Execuções existentes continuam.' : 'Workflows inativados e execuções canceladas.' : 'Workflows ativados.')
  } catch { toast.error('A ação foi concluída, mas não foi possível atualizar a lista. Tente recarregar.') }
  finally { actionBusy.value = false }
}
function handleDelete(id) { return runAction('archive',[id]) }
const executionLabels={queued:'Na fila',running:'Em execução',waiting:'Aguardando',completed:'Concluída',failed:'Falhou',canceled:'Cancelada',interrupted:'Interrompida',restarted:'Reiniciada'}
function executionDate(workflow) { return workflow.lastExecution?.startedAt ? new Date(workflow.lastExecution.startedAt).toLocaleString('pt-BR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : 'Nunca executado' }

function openEditModal(workflow) {
  editWorkflowData.value = {
    _id: workflow._id,
    name: workflow.name,
    description: workflow.description || ''
  }

  showEditModal.value = true
}

function closeEditModal() {
  showEditModal.value = false
  editWorkflowData.value = {
    _id: null,
    name: '',
    description: ''
  }
}

async function handleEdit() {
  if (!editWorkflowData.value.name.trim()) {
    nameError.value = 'O nome do workflow é obrigatório.'
    return
  }

  isEditing.value = true
  try {
    await workflowsStore.updateWorkflow(editWorkflowData.value._id, {
      name: editWorkflowData.value.name.trim(),
      description: editWorkflowData.value.description.trim()
    })
    toast.success('Workflow atualizado com sucesso!')
    closeEditModal()
  } catch (error) {
    // Erro já tratado no store
  } finally {
    isEditing.value = false
  }
}

function formatDate(dateString) {
  if (!dateString) return '-'
  return new Date(dateString).toLocaleDateString('pt-BR')
}
const search = ref('')
const status = ref('')
const page = ref(1)
const selectedKeys = ref([])
const filtersOpen = ref(false)
const isMobile = useMediaQuery('(max-width: 768px)')
const nameError = ref('')
watch([() => newWorkflowData.value.name, () => editWorkflowData.value.name], () => { nameError.value = '' })
const statusOptions = [{ value: '', label: 'Todos' }, { value: 'active', label: 'Ativo' }, { value: 'inactive', label: 'Inativo' }]
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const hasFilters = computed(() => !!(search.value.trim() || status.value))
const filteredWorkflows = computed(() => workflows.value.filter(workflow => {
  const matchesStatus = !status.value || (status.value === 'active' ? workflow.isActive : !workflow.isActive)
  return matchesStatus && normalize(`${workflow.name} ${workflow.description || ''}`).includes(normalize(search.value.trim()))
}))
const pagination = computed(() => ({ page: page.value, pages: Math.max(1, Math.ceil(filteredWorkflows.value.length / 10)), total: filteredWorkflows.value.length, limit: 10 }))
const visibleWorkflows = computed(() => filteredWorkflows.value.slice((page.value - 1) * 10, page.value * 10))
watch([search, status], () => { page.value = 1; selectedKeys.value = [] })
watch(() => pagination.value.pages, pages => { page.value = Math.min(page.value, pages) })
watch(visibleWorkflows, () => { selectedKeys.value = [] })
function clearFilters() { search.value = ''; status.value = '' }
async function reloadWorkflows() { workflowsStore.error = null; await workflowsStore.fetchWorkflows() }
</script>


<template>
  <div class="workflows-list-page"><WorkflowActionDialog v-if="actionDialog" v-bind="actionDialog" @close="actionDialog = null" @complete="finishWorkflowAction" />
    <header class="page-header"><div><h1 class="title">Workflows</h1><p class="subtitle">Automatize processos e gerencie fluxos de trabalho.</p></div><div class="workflow-header-actions"><AppButton variant="outline" @click="router.push({ name: 'workflow-runs' })"><Activity :size="18" /><span>Ver todas as execuções</span></AppButton><AppButton v-if="can('workflows.edit')" variant="outline" aria-label="Catálogo de workflows" @click="showCatalog = true"><BookOpen :size="18" /><span>Catálogo de workflows</span></AppButton><AppButton v-if="can('workflows.edit')" variant="primary" class="add-btn" aria-label="Novo workflow" @click="nameError = ''; openCreateModal()"><Plus :size="18" /><span>Novo workflow</span></AppButton></div></header>
    <AppTableList v-model:selected-keys="selectedKeys" :items="visibleWorkflows" :selectable="can('workflows.edit')" selection-item-singular="workflow" selection-item-plural="workflows" :pagination="pagination" @page-change="page = $event">
      <template #filters>
        <div class="workflow-filters" :class="{ expanded: filtersOpen }">
          <AppSearchInput v-model="search" class="search-field" placeholder="Buscar por nome ou descrição" />
          <AppButton variant="outline" size="lg" class="filter-toggle" :aria-expanded="filtersOpen" @click="filtersOpen = !filtersOpen"><SlidersHorizontal :size="16" />Filtros</AppButton>
          <div class="advanced-filters" :inert="isMobile && !filtersOpen"><div class="advanced-inner">
            <StyledSelect v-model="status" :options="statusOptions" placeholder="Filtrar por status"><template #prefix><span class="select-prefix"><Activity :size="14" />Status:</span></template></StyledSelect>
            <AppButton variant="outline" size="lg" class="clear-filters" :disabled="!hasFilters" @click="clearFilters">Limpar</AppButton>
          </div></div>
        </div>
      </template>
      <template v-if="can('workflows.edit')" #selection-actions="{ selectedKeys: keys, close }">
        <button type="button" class="dropdown-item" :disabled="actionBusy" @click="close(); runAction('activate', keys)"><Play :size="14" />Ativar</button>
        <button type="button" class="dropdown-item" :disabled="actionBusy" @click="close(); runAction('deactivate', keys)"><Pause :size="14" />Inativar</button>
        <button type="button" class="dropdown-item delete" :disabled="actionBusy" @click="close(); runAction('archive', keys)"><Trash2 :size="14" />Excluir</button>
      </template>
      <template #default="{ isSelected, selectRow, selectAll, allSelected, someSelected }">
        <div v-if="workflowsStore.loading" class="results-scroll" aria-label="Carregando workflows" aria-busy="true"><div v-for="n in 6" :key="n" class="skeleton-item"><AppSkeleton width="40px" height="40px" border-radius="8px" /><div><AppSkeleton width="60%" /><AppSkeleton width="80%" height="12px" /></div><AppSkeleton width="70px" /></div></div>
        <div v-else-if="workflowsStore.error" class="list-state" role="alert"><p>Não foi possível carregar os workflows.</p><AppButton variant="outline" @click="reloadWorkflows">Tentar novamente</AppButton></div>
        <div v-else-if="!filteredWorkflows.length" class="list-state"><AppEmptyState title="Nenhum workflow encontrado" :text="hasFilters ? 'Ajuste ou limpe os filtros para ver os workflows.' : 'Seus fluxos de automação aparecerão aqui.'"><template #illustration><div class="empty-illustration" aria-hidden="true" v-html="workflowsEmpty"></div></template></AppEmptyState></div>
        <template v-else>
          <label v-if="can('workflows.edit')" class="select-page"><Checkbox :disabled="actionBusy" :model-value="someSelected ? 'indeterminate' : allSelected" aria-label="Selecionar workflows desta página" @update:model-value="selectAll($event === true)" />Selecionar página</label>
          <div class="results-scroll desktop-table"><table><caption class="sr-only">Workflows da clínica</caption><thead><tr><th v-if="can('workflows.edit')" class="selection-cell"><Checkbox :disabled="actionBusy" :model-value="someSelected ? 'indeterminate' : allSelected" aria-label="Selecionar workflows desta página" @update:model-value="selectAll($event === true)" /></th><th scope="col">Workflow</th><th scope="col">Última execução</th><th scope="col">Status</th><th scope="col" class="actions-cell">Ações</th></tr></thead><tbody>
            <tr v-for="workflow in visibleWorkflows" :key="workflow._id" class="workflow-row" :class="{ selected: isSelected(workflow) }" @click="goToWorkflow(workflow._id)">
              <td v-if="can('workflows.edit')" class="selection-cell" @click.stop><Checkbox :disabled="actionBusy" :model-value="isSelected(workflow)" :aria-label="`Selecionar ${workflow.name}`" @update:model-value="selectRow(workflow, $event === true)" /></td>
              <td><div class="workflow-identity"><div class="workflow-icon"><Workflow :size="20" /></div><div class="workflow-info"><router-link :to="`/workflows/${workflow._id}`" class="workflow-name" @click.stop>{{ workflow.name }}</router-link><span class="workflow-desc" :title="workflow.description">{{ workflow.description || 'Sem descrição' }}</span></div></div></td>
              <td><div class="last-execution"><span>{{executionDate(workflow)}}</span><small v-if="workflow.lastExecution">{{executionLabels[workflow.lastExecution.status] || workflow.lastExecution.status}}</small></div></td><td><span class="status-badge" :class="{ active: workflow.isActive }">{{workflow.isActive?'Ativo':workflow.status==='draft'?'Rascunho':'Inativo'}}</span></td>
              <td class="actions-cell"><WorkflowListActions @cancel-runs="runAction('cancel_runs',[workflow._id])" @executions="router.push({ name: 'workflow-runs', query: { definitionId: workflow._id } })" :active="workflow.isActive" :selected="isSelected(workflow)" :disabled="actionBusy" @select="selectRow(workflow,!isSelected(workflow))" @activate="runAction('activate',[workflow._id])" @deactivate="runAction('deactivate',[workflow._id])" @edit="nameError = ''; openEditModal(workflow)" @delete="handleDelete(workflow._id)" /></td>
            </tr>
          </tbody></table></div>
          <div class="results-scroll mobile-cards">
            <article v-for="workflow in visibleWorkflows" :key="workflow._id" class="workflow-card" :class="{ selected: isSelected(workflow) }">
              <div class="card-header"><Checkbox v-if="can('workflows.edit')" :disabled="actionBusy" :model-value="isSelected(workflow)" :aria-label="`Selecionar ${workflow.name}`" @update:model-value="selectRow(workflow, $event === true)" /><div class="workflow-icon"><Workflow :size="20" /></div><div class="workflow-info"><router-link :to="`/workflows/${workflow._id}`" class="workflow-name" :title="workflow.name">{{ workflow.name }}</router-link><span class="workflow-desc" :title="workflow.description">{{ workflow.description || 'Sem descrição' }}</span></div><WorkflowListActions @cancel-runs="runAction('cancel_runs',[workflow._id])" @executions="router.push({ name: 'workflow-runs', query: { definitionId: workflow._id } })" :active="workflow.isActive" :selected="isSelected(workflow)" :disabled="actionBusy" @select="selectRow(workflow,!isSelected(workflow))" @activate="runAction('activate',[workflow._id])" @deactivate="runAction('deactivate',[workflow._id])" @edit="nameError = ''; openEditModal(workflow)" @delete="handleDelete(workflow._id)" /></div>
              <div class="card-footer"><span class="status-badge" :class="{ active: workflow.isActive }">{{workflow.isActive?'Ativo':workflow.status==='draft'?'Rascunho':'Inativo'}}</span><span class="mobile-execution"><Clock :size="13" />{{executionDate(workflow)}}<small v-if="workflow.lastExecution"> · {{executionLabels[workflow.lastExecution.status]}}</small></span></div>
            </article>
          </div>
        </template>
      </template>
    </AppTableList>
    <WorkflowCatalog v-if="showCatalog" @close="showCatalog=false" />
    <!-- Modal Lateral para Criação de Workflow -->
    <StepDrawer
      v-if="showCreateModal"
      title="Novo workflow"
      subtitle="Defina o nome e a descrição do seu workflow."
      finish-label="Criar workflow"
      error-title="Não foi possível criar."
      :loading="isCreating"
      :finish-disabled="!newWorkflowData.name.trim()"
      @finish="handleCreate"
      @close="closeCreateModal"
    >

      <div class="workflow-form">
        <FormInput
          v-model="newWorkflowData.name"
          label="Nome do Workflow"
          placeholder="Ex: Lembrete de consulta"
          :required="true" :error="nameError"
        />

        <div class="form-group">
          <label class="form-label">Descrição</label>
          <textarea
            v-model="newWorkflowData.description"
            class="form-textarea"
            placeholder="Descreva o objetivo deste workflow..."
            rows="4"
          ></textarea>
        </div>
      </div>

    </StepDrawer>

    <!-- Modal Lateral para Edição de Workflow -->
    <StepDrawer
      v-if="showEditModal"
      title="Editar workflow"
      subtitle="Atualize as informações do seu workflow."
      finish-label="Salvar alterações"
      error-title="Não foi possível salvar."
      :loading="isEditing"
      :finish-disabled="!editWorkflowData.name.trim()"
      @finish="handleEdit"
      @close="closeEditModal"
    >

      <div class="workflow-form">
        <FormInput
          v-model="editWorkflowData.name"
          label="Nome do Workflow"
          placeholder="Ex: Lembrete de consulta"
          :required="true" :error="nameError"
        />

        <div class="form-group">
          <label class="form-label">Descrição</label>
          <textarea
            v-model="editWorkflowData.description"
            class="form-textarea"
            placeholder="Descreva o objetivo deste workflow..."
            rows="4"
          ></textarea>
        </div>
      </div>

    </StepDrawer>
  </div>
</template>
<style scoped>
.workflows-list-page { height: 100%; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
.workflows-list-page > :deep(.app-table-list-container) { flex: 1; height: auto; min-height: 0; }
.workflows-list-page :deep(.list-content) { min-height: 0; overflow: hidden; }
.workflows-list-page :deep(.filters-header) { background: var(--branco); padding: 1rem 1.25rem; }
.workflows-list-page :deep(.filters-content) { min-width: 0; }
.page-header { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
.title { font-size: 2rem; font-weight: 700; color: var(--preto); }
.subtitle { color: var(--cinza-texto); }
.workflow-filters { display: grid; width: 100%; grid-template-columns: minmax(200px, 1fr) minmax(180px, 240px) 88px; gap: .75rem; align-items: center; }
.workflow-filters :deep(.form-group) { margin: 0; }
.advanced-filters, .advanced-inner { display: contents; }
.select-prefix { display: flex; align-items: center; gap: .35rem; color: var(--ds-slate-500); font-size: .8125rem; font-weight: 600; white-space: nowrap; }
.clear-filters { width: 88px; justify-self: end; }
.results-scroll { flex: 1; min-height: 0; overflow: auto; }
.list-state { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem; }
.empty-illustration { width: 180px; max-width: 100%; }.empty-illustration :deep(svg) { width: 100%; height: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 1rem 1.25rem; text-align: left; vertical-align: middle; border-bottom: 1px solid var(--ds-slate-200); white-space: nowrap; font-size: .875rem; }
th { position: sticky; top: 0; z-index: 1; height: 44px; padding-top: 0; padding-bottom: 0; background: var(--ds-slate-100); font-size: .75rem; font-weight: 500; color: var(--ds-slate-500); }
.selection-cell { width: 48px; padding-right: .5rem; line-height: 0; }.actions-cell { text-align: right; width: 70px; }
.workflow-row { cursor: pointer; }.workflow-row:hover, .workflow-row.selected { background: var(--ds-slate-100); }
.workflow-identity, .card-header { display: flex; align-items: center; gap: .75rem; }
.workflow-icon { flex-shrink: 0; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; color: var(--azul-principal); background: var(--ds-indigo-50); border-radius: 8px; }
.workflow-info { display: flex; flex-direction: column; gap: .25rem; min-width: 0; flex: 1; }
.workflow-name { font-weight: 600; color: var(--preto); text-decoration: none; }.workflow-desc { color: var(--ds-slate-500); font-size: .8125rem; }
.workflow-name, .workflow-desc { max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.status-badge { display: inline-flex; padding: .25rem .625rem; border-radius: 6px; font-size: .75rem; color: var(--ds-slate-500); background: var(--ds-slate-100); }.status-badge.active { background: var(--ds-brand-75); color: var(--azul-principal); }
.mobile-cards, .select-page, .filter-toggle { display: none; }
.skeleton-item { display: flex; align-items: center; gap: 1rem; padding: 1.25rem; border-bottom: 1px solid var(--ds-slate-200); }.skeleton-item > div:nth-child(2) { flex: 1; display: flex; flex-direction: column; gap: .5rem; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
@media(max-width: 768px) {
  .title { font-size: 1.5rem; }.subtitle { font-size: .8125rem; }.add-btn { width: 40px; height: 40px; padding: 0; flex-shrink: 0; }.add-btn span { display: none; }
  .workflows-list-page > :deep(.app-table-list-container) { background: transparent; }.workflows-list-page :deep(.filters-header) { padding: 0 0 .75rem; background: transparent; border: 0; }
  .workflow-filters { grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; }.filter-toggle { display: inline-flex; height: 44px; }
  .advanced-filters { display: grid; grid-column: 1 / -1; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 200ms, opacity 200ms; }.advanced-inner { display: grid; grid-template-columns: minmax(0,1fr) 88px; min-height: 0; overflow: hidden; gap: .5rem; }.expanded .advanced-filters { grid-template-rows: 1fr; opacity: 1; }
  .desktop-table { display: none; }.mobile-cards { display: flex; flex-direction: column; gap: .75rem; scrollbar-gutter: stable; padding: 2px 8px 2px 2px; }
  .select-page { display: flex; flex-shrink: 0; align-items: center; gap: .625rem; padding: 5px 4px 10px; color: var(--ds-slate-500); font-size: .75rem; }
  .workflow-card { flex-shrink: 0; padding: .875rem; border: 1px solid var(--ds-slate-200); border-radius: 12px; background: var(--branco); }.workflow-card.selected { background: var(--ds-brand-75); border-color: var(--azul-principal); }
  .workflow-name { font-size: .875rem; }.workflow-desc { font-size: .75rem; }.card-header { gap: .5rem; }.card-footer { display: flex; align-items: center; justify-content: space-between; gap: .5rem; margin-top: 1rem; color: var(--ds-slate-500); font-size: .75rem; }
  .workflows-list-page :deep(.pagination-container) { flex-shrink: 0; padding: .5rem 0 0; background: transparent; min-height: 44px; border: 0; }.workflows-list-page :deep(.summary-text), .workflows-list-page :deep([aria-label='Primeira página']), .workflows-list-page :deep([aria-label='Última página']) { display: none; }
}
@media(prefers-reduced-motion: reduce) { .advanced-filters { transition: none; } }.drawer-header {
  padding: 1.5rem;
  border-bottom: 1px solid var(--ds-slate-100);
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.workflow-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-group {
  text-align: left;
  margin-bottom: 1.25rem;
}

.form-label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
  font-size: 0.875rem;
}

.form-textarea {
  width: 100%;
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  border: 1px solid var(--ds-slate-200);
  background-color: var(--branco);
  font-size: 1rem;
  font-family: inherit;
  resize: vertical;
  min-height: 100px;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.form-textarea:focus {
  outline: none;
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.3);
}

.form-textarea::placeholder {
  color: var(--ds-slate-400);
}

@media (min-width: 768px) {
}

.workflow-header-actions {display:flex;flex-wrap:wrap;align-items:center;gap:10px;flex-shrink:0;}
@media(max-width:768px) { .page-header { flex-wrap:wrap; }.workflow-header-actions {width:100%;justify-content:flex-end;}.workflow-header-actions :deep(.app-button) {font-size:.75rem;} }

.last-execution {display:flex;flex-direction:column;gap:4px;white-space:nowrap;}.last-execution small {color:var(--ds-slate-500);font-size:.7rem;}.mobile-execution {display:flex;align-items:center;gap:5px;flex-wrap:wrap;}.workflow-row td:first-child {width:44px;}
@media(max-width:768px) {.card-footer {align-items:flex-start;flex-direction:column;}}
</style>
