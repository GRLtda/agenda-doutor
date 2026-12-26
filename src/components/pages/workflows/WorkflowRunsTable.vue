<script setup>
// Execuções de um atendimento, em cartões, no painel ao lado dele. A tela de execuções é a WorkflowRunsView. Documentação: docs/execucoes-workflows.md
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from '@/lib/toast'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import WorkflowActionDialog from '@/components/pages/workflows/WorkflowActionDialog.vue'
import { Workflow, ChevronRight, Clock3, CalendarDays, Activity } from 'lucide-vue-next'
import api from '@/api/workflows'
import AppTableList from '@/components/global/AppTableList.vue'
import AppButton from '@/components/global/AppButton.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppDateRangePicker from '@/components/global/AppDateRangePicker.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import emptySvg from '@/assets/illustrations/workflows-empty.svg?raw'
import { useWorkflowPolling } from '@/composables/useWorkflowPolling'
import { usePermissions } from '@/composables/usePermissions'
import { runStatusLabels as labels, formatRunDate as date } from '@/utils/workflowRuns'
const props = defineProps({ appointmentId: { type: String, required: true }, compact: Boolean })
const emit = defineEmits(['select'])
const { can } = usePermissions()
const router = useRouter(), toast = useToast(), cancelTarget = ref(null)
const page = ref(1), status = ref(''), workflow = ref(''), period = ref(null), definitions = ref([])
watch([status, workflow, period, () => props.appointmentId], () => { page.value = 1 })
const params = computed(() => {
  const result = { page: page.value, limit: 10, appointmentId: props.appointmentId }
  if (status.value) result.status = status.value
  if (workflow.value) result.definitionId = workflow.value
  if (period.value?.[0] && period.value?.[1]) {
    const end = new Date(period.value[1]); end.setHours(23, 59, 59, 999)
    const start = new Date(period.value[0]); start.setHours(0, 0, 0, 0)
    result.from = start.toISOString(); result.to = end.toISOString()
  }
  return result
})
const { data, loading, error, refresh } = useWorkflowPolling(() => JSON.stringify(params.value), async () => (await api.getRuns(params.value)).data.data)
watch(() => data.value?.pagination.pages, pages => { if (pages && page.value > pages) page.value = pages })
const statuses = Object.entries(labels).filter(([value]) => !['pending', 'success', 'skipped'].includes(value)).map(([value, label]) => ({ value, label }))
const workflowOptions = computed(() => [{ value: '', label: 'Todos os workflows' }, ...definitions.value.map(d => ({ value: d._id, label: d.name }))])
onMounted(async () => { try { definitions.value = (await api.getWorkflows()).data.data.definitions || [] } catch { /* Runs remain available when the definitions filter fails. */ } })
function viewDefinition(run) { router.push({ name: 'workflow-runs', query: { definitionId: run.definitionId } }) }
async function canceledDefinition({ canceledCount }) { cancelTarget.value = null; toast.success(`${canceledCount} execução(ões) cancelada(s).`); await refresh() }
function clear() { status.value = ''; workflow.value = ''; period.value = null }
</script>
<template>
  <AppTableList class="execution-table" :class="{ compact }" :pagination="data?.pagination || {}" @page-change="page = $event">
    <template #filters><div class="run-filters"><StyledSelect v-model="workflow" :options="workflowOptions" placeholder="Workflow" prefix="Workflow:" /><StyledSelect v-model="status" :options="[{ value: '', label: 'Todos os status' }, ...statuses]" placeholder="Status" prefix="Status:" /><AppDateRangePicker v-model="period" clearable /><AppButton variant="outline" @click="clear">Limpar</AppButton></div></template>

    <template v-if="loading"><div class="skeleton-cards" aria-label="Carregando execuções" aria-busy="true"><article v-for="n in 4" :key="n"><div class="workflow-cell"><AppSkeleton width="34px" height="34px" border-radius="9px" /><AppSkeleton width="60%" height="14px" /></div><AppSkeleton width="65%" height="14px" /><AppSkeleton width="85%" height="32px" border-radius="7px" /><AppSkeleton width="75%" height="12px" /><AppSkeleton width="110px" height="30px" border-radius="7px" /></article></div></template>
    <template v-else>
      <div v-if="error" class="run-error" role="alert">{{ error }} <AppButton variant="outline" @click="refresh">Tentar novamente</AppButton></div>
      <div v-if="data && !data.runs.length" class="list-state"><AppEmptyState title="Nenhuma execução encontrada" text="As execuções aparecerão aqui. Se houver filtros, ajuste-os para consultar outro período."><template #illustration><div class="empty-art" aria-hidden="true" v-html="emptySvg"></div></template></AppEmptyState></div>
      <div v-else-if="data" class="results-scroll">
        <div class="run-cards"><article v-for="run in data.runs" :key="run._id"><div class="run-card-heading"><span class="run-card-icon"><Workflow :size="18" /></span><strong>{{ run.workflowName }}</strong><span class="run-status" :class="run.status">{{ labels[run.status] }}</span></div><div class="run-card-subject"><span>{{ run.patientName || 'Paciente não informado' }}</span><small v-if="run.appointment"><CalendarDays :size="13" />{{ date(run.appointment.startTime) }}</small></div><div class="run-card-stage"><Activity :size="14" /><span>{{ run.currentNodes.map(n => n.label).join(', ') || 'Nenhuma etapa em andamento' }}</span></div><div class="run-card-dates"><div><span>Início</span><small>{{ date(run.startedAt) }}</small></div><div><span>Última atividade</span><small>{{ date(run.lastActivityAt) }}</small></div></div><div class="run-card-footer"><AppDropdownActions menu-width="260px"><template #default="{ close }"><button class="dropdown-item" @click="close(); viewDefinition(run)"><Workflow :size="14" />Ver execuções deste fluxo</button><button v-if="can('workflows.edit')" class="dropdown-item delete" @click="close(); cancelTarget = { id: run.definitionId, name: run.workflowName }"><Activity :size="14" />Cancelar todas as execuções</button></template></AppDropdownActions><AppButton variant="outline" size="sm" @click="emit('select', run._id)">Ver detalhes<ChevronRight :size="14" /></AppButton></div></article></div>
      </div>
    </template>
  </AppTableList><WorkflowActionDialog v-if="cancelTarget" action="cancel_runs" :ids="[cancelTarget.id]" :workflow-name="cancelTarget.name" @close="cancelTarget = null" @complete="canceledDefinition" />
</template>
<style scoped>
.execution-table{flex:1;min-height:0}.execution-table.compact{background:transparent;border:0;border-radius:0}.compact :deep(.filters-header){background:transparent}.compact :deep(.list-wrapper){min-height:0}.execution-table :deep(.list-wrapper){min-height:0}.execution-table :deep(.filters-header){align-items:flex-start}.execution-table :deep(.header-info){white-space:nowrap}.execution-table :deep(.list-content){display:flex;flex-direction:column;min-height:0;overflow:hidden}.run-filters{display:flex;flex-wrap:wrap;gap:8px;width:100%}.run-filters>*{min-width:150px}.run-filters :deep(.styled-select-container){flex:1}.results-scroll{flex:1;min-height:0;overflow:auto}.list-state{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:12px;padding:16px}.run-error{padding:12px;color:var(--ds-red-800);display:flex;align-items:center;gap:8px;flex-wrap:wrap}small{display:block;color:var(--ds-slate-500);margin-top:4px}.run-status{display:inline-block;border-radius:20px;padding:4px 8px;background:var(--ds-slate-200);white-space:nowrap}.running,.queued{background:var(--ds-brand-100);color:var(--ds-brand-700)}.waiting{background:var(--ds-amber-100);color:var(--ds-amber-800)}.completed{background:var(--ds-green-100);color:var(--ds-green-800)}.failed{background:var(--ds-red-100);color:var(--ds-red-800)}.run-cards{display:none}.empty-art{width:160px;max-width:100%}.empty-art :deep(svg){width:100%;height:auto}.compact .run-cards{display:grid}.run-cards article{display:flex;flex-direction:column;align-items:flex-start;gap:8px;border:1px solid var(--ds-slate-200);border-radius:10px;background:white;padding:16px;overflow-wrap:anywhere}.run-cards{gap:12px;padding:12px}@media(max-width:768px){.execution-table :deep(.summary-text){display:none}.execution-table :deep(.pagination-navigation>.btn-nav:first-child),.execution-table :deep(.pagination-navigation>.btn-nav:last-child){display:none}.run-cards{display:grid}.run-filters>*{flex:1}.execution-table :deep(.filters-header){flex-wrap:wrap}}
.run-cards article{display:block;padding:16px;border-radius:12px;box-shadow:0 1px 2px color-mix(in srgb, var(--ds-slate-900) 1%, transparent)}.run-card-heading{display:flex;align-items:center;gap:9px}.run-card-heading>strong{flex:1;min-width:0;font-size:.875rem;font-weight:600;color:var(--ds-slate-900)}.run-card-icon{display:flex;align-items:center;justify-content:center;width:34px;height:34px;flex-shrink:0;border-radius:9px;background:var(--ds-brand-75);color:var(--azul-principal)}.run-card-heading .run-status{font-size:.68rem;font-weight:500}.run-card-subject{margin:12px 0;color:var(--ds-slate-600);font-size:.8rem}.run-card-subject>small{display:flex;align-items:center;gap:5px;font-size:.7rem;margin-top:4px}.run-card-stage{display:flex;align-items:center;gap:7px;padding:9px 10px;border-radius:7px;background:var(--ds-slate-50);color:var(--ds-slate-500);font-size:.75rem}.run-card-stage svg{flex-shrink:0;color:var(--ds-slate-400)}.run-card-dates{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px 0}.run-card-dates>div>span{color:var(--ds-slate-400);font-size:.65rem}.run-card-dates small{font-size:.7rem;color:var(--ds-slate-600);margin-top:3px}.run-card-footer{display:flex;justify-content:flex-end;padding-top:10px;border-top:1px solid var(--ds-slate-100)}.compact .run-filters{display:grid;grid-template-columns:1fr 1fr;gap:8px}.compact .run-filters>*{min-width:0}.compact :deep(.filters-header){padding:14px 16px;border-color:var(--ds-slate-200)}.compact .run-cards{padding:16px;gap:12px}.compact :deep(.pagination-container){background:transparent;border-color:var(--ds-slate-200)}@media(max-width:480px){.run-card-heading{flex-wrap:wrap}.run-card-heading>strong{min-width:calc(100% - 44px)}.run-card-heading .run-status{margin-left:43px}.run-card-dates{grid-template-columns:1fr}.compact .run-cards{padding:12px}.compact :deep(.filters-header){padding:12px}}
.workflow-cell{display:flex;align-items:center;gap:10px;min-width:0}.run-card-footer{justify-content:space-between}.skeleton-cards{display:none;overflow:auto;min-height:0;padding:16px;gap:12px}.skeleton-cards article{display:grid;gap:14px;padding:16px;background:white;border:1px solid var(--ds-slate-200);border-radius:12px}.compact .skeleton-cards{display:grid}@media(max-width:768px){.skeleton-cards{display:grid}}

@media (max-width: 600px) {
  .run-filters > * { flex: 1; min-width: 0; }
  .run-filters > .form-group { flex: 1 1 100%; }
  .run-filters > :last-child { flex: 0 0 auto; }
}
</style>
