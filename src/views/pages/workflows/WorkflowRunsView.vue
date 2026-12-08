<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import AppButton from '@/components/global/AppButton.vue'
import WorkflowActionDialog from '@/components/pages/workflows/WorkflowActionDialog.vue'
import WorkflowAppointmentPreview from '@/components/pages/workflows/WorkflowAppointmentPreview.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import { Square } from 'lucide-vue-next'
import WorkflowRunsTable from '@/components/pages/workflows/WorkflowRunsTable.vue'
import WorkflowRunDetails from '@/components/pages/workflows/WorkflowRunDetails.vue'
const route = useRoute(), router = useRouter(), toast = useToast(), selected = ref(null), table = ref(null)
const cancelTarget = ref(null), workflowName = ref('Fluxo selecionado'), appointmentId = ref(null)
const definitionId = computed(() => typeof route.query.definitionId === 'string' ? route.query.definitionId : undefined)
function definitionChanged(value) {
  workflowName.value = value.name
  if (value.id !== (definitionId.value || '')) router.replace({ query: { ...route.query, definitionId: value.id || undefined } })
}
async function canceled({ canceledCount }) { cancelTarget.value = null; toast.success(`${canceledCount} execução(ões) cancelada(s).`); await table.value?.refresh() }
watch(definitionId, () => { cancelTarget.value = null; selected.value = null })
</script>
<template>
  <section class="workflow-runs-page"><header class="page-heading"><div><h1>Execuções de workflows</h1><p>Acompanhe as etapas, esperas e o histórico das automações.</p></div><AppButton variant="outline" :disabled="!definitionId" :title="definitionId ? 'Cancelar todas as execuções deste fluxo' : 'Selecione um workflow nos filtros'" @click="cancelTarget = { id: definitionId, name: workflowName }"><Square :size="15" />Cancelar todas as execuções do fluxo</AppButton></header><WorkflowRunsTable ref="table" :definition-id="definitionId" @definition-change="definitionChanged" @select="selected = $event" /><StepDrawer v-if="selected" size="xl" title="Detalhes da execução" subtitle="Acompanhe o fluxo e o histórico de etapas" cancel-label="Fechar" hide-finish body-class="workflow-run-body" @close="selected = null"><WorkflowRunDetails :run-id="selected" @changed="table?.refresh()" @view-appointment="appointmentId = $event" /></StepDrawer><WorkflowActionDialog v-if="cancelTarget" action="cancel_runs" :ids="[cancelTarget.id]" :workflow-name="cancelTarget.name" @close="cancelTarget = null" @complete="canceled" /><WorkflowAppointmentPreview v-if="appointmentId" :appointment-id="appointmentId" @close="appointmentId = null" @changed="table?.refresh()" /></section>
</template>
<style scoped>
.page-heading{display:flex;align-items:center;justify-content:space-between;gap:16px}.page-heading>.app-button{flex-shrink:0;color:var(--ds-red-600)}@media(max-width:900px){.page-heading{align-items:flex-start;flex-direction:column}.page-heading>.app-button{font-size:.75rem;white-space:normal}}.workflow-runs-page{display:flex;flex-direction:column;gap:20px;height:100%;min-height:0;overflow:hidden}h1{font-size:1.5rem;font-weight:600;color:var(--ds-slate-900)}header p{color:var(--ds-slate-500);margin-top:6px;font-size:.875rem}
</style>

<style>
.workflow-run-body{background:var(--ds-slate-50)}
</style>
