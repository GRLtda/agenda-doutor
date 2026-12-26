<script setup>
// Automações da clínica: quantas estão ligadas, o que cada uma faz em uma frase e, ao lado, a que está aberta. Documentação: docs/listagem-workflows.md
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Check } from 'lucide-vue-next'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTableSelectionBar from '@/components/global/AppTableSelectionBar.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import WorkflowActionDialog from '@/components/pages/workflows/WorkflowActionDialog.vue'
import WorkflowCatalog from '@/components/pages/workflows/WorkflowCatalog.vue'
import WorkflowDetail from '@/components/pages/workflows/WorkflowDetail.vue'
import WorkflowFormDrawer from '@/components/pages/workflows/WorkflowFormDrawer.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useWorkflowGraphs } from '@/composables/useWorkflowGraphs'
import { relativeTime } from '@/features/chat/chatFormat'
import MarketingPage from '@/features/marketing/components/MarketingPage.vue'
import StateNote from '@/features/marketing/components/StateNote.vue'
import { useToast } from '@/lib/toast'
import { useCrmTemplatesStore } from '@/stores/crmTemplates'
import { useProceduresStore } from '@/stores/procedures'
import { useWorkflowsStore } from '@/stores/workflows'
import { RUN_GROUPS, runGroup, runStatusLabels } from '@/utils/workflowRuns'
import { START_KINDS, WORKFLOW_SITUATIONS, startKinds, workflowSentence, workflowSituation } from '@/utils/workflowSummary'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
const canEdit = computed(() => can('workflows.edit'))
const store = useWorkflowsStore()
const templates = useCrmTemplatesStore()
const procedures = useProceduresStore()
const router = useRouter()
const toast = useToast()

// ---- Automações ---- Quem já abriu a tela vê a lista guardada enquanto a nova chega.
const isLoading = ref(!store.workflows.length)
async function load() {
  store.error = null
  isLoading.value = !store.workflows.length
  await store.fetchWorkflows()
  isLoading.value = false
}
onMounted(() => {
  load()
  // Só para dizer os nomes na frase; sem eles, ela sai do mesmo jeito.
  if (can('marketing.view') && !templates.templates.length) templates.fetchTemplates()
  if (!procedures.procedures.length) procedures.fetchProcedures()
})
const nameMap = list => Object.fromEntries((Array.isArray(list) ? list : []).map(({ _id, name }) => [_id, name]))
const names = computed(() => ({ templates: nameMap(templates.templates), procedures: nameMap(procedures.procedures) }))
const queue = ref([]) // ordem em que os passos chegam: a aberta e as que estão à vista primeiro
const { found, retry } = useWorkflowGraphs(queue)
const rows = computed(() => store.workflows.map(workflow => {
  const { graph, failed } = found[workflow._id] || {}
  return { ...workflow, situation: workflowSituation(workflow), graph, failed, sentence: graph ? workflowSentence(graph, names.value) : '' }
}))

// ---- Lista ----
const situation = ref('')
const search = ref('')
const lastRun = ref('')
const start = ref('all')
const LAST_RUNS = [{ value: '', label: 'Tanto faz' }, { value: 'failed', label: 'Falhou' }, { value: 'completed', label: 'Concluída' }, { value: 'active', label: 'Em andamento' }, { value: 'never', label: 'Nunca rodou' }]
const starts = computed(() => [{ value: 'all', label: 'Tanto faz' }, ...START_KINDS.filter(({ value }) => rows.value.some(({ graph }) => startKinds(graph).includes(value)))])
const inUse = computed(() => Number(Boolean(lastRun.value)) + Number(start.value !== 'all'))
function clearFilters() { lastRun.value = ''; start.value = 'all' }
function clearAll() { clearFilters(); situation.value = ''; search.value = '' }
const plain = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const matches = row => (!situation.value || row.situation.key === situation.value)
  && (!lastRun.value || (row.lastExecution ? runGroup(row.lastExecution.status).key : 'never') === lastRun.value)
  && (start.value === 'all' || startKinds(row.graph).includes(start.value))
  && plain(`${row.name} ${row.description || ''} ${row.sentence}`).includes(plain(search.value.trim()))
const sections = computed(() => WORKFLOW_SITUATIONS.map(item => ({ ...item, items: rows.value.filter(row => row.situation.key === item.key && matches(row)) })).filter(({ items }) => items.length))
const visible = computed(() => sections.value.flatMap(({ items }) => items))
const counts = computed(() => (isLoading.value ? null : Object.fromEntries(WORKFLOW_SITUATIONS.map(({ key }) => [key, rows.value.filter(row => row.situation.key === key).length]))))
const heading = computed(() => WORKFLOW_SITUATIONS.find(({ key }) => key === situation.value)?.label || 'Todas as automações')
const isBlank = computed(() => !isLoading.value && !store.workflows.length)
const lastOf = ({ lastExecution, situation: { key } }) => (lastExecution
  ? { when: relativeTime(lastExecution.startedAt), word: runStatusLabels[lastExecution.status], color: RUN_GROUPS.find(({ statuses }) => statuses.includes(lastExecution.status))?.color }
  : key === 'draft' ? null : { when: '', word: 'Nunca rodou' })

// ---- Aberta ---- No espaço largo a primeira já vem aberta; no estreito, só no toque.
const narrow = ref(false)
const selectedId = ref('')
const chosen = computed(() => visible.value.find(({ _id }) => _id === selectedId.value))
const current = computed(() => chosen.value || (narrow.value ? undefined : visible.value[0]))
watch([situation, search, lastRun, start], () => { selectedId.value = '' }, { flush: 'sync' })
watch(() => [current.value?._id, store.workflows], () => { const id = current.value?._id; queue.value = [...store.workflows].sort((a, b) => Number(b._id === id) - Number(a._id === id)) }, { immediate: true })
const open = id => router.push(`/workflows/${id}`)

// ---- Selecionar várias ----
const LIMIT = 100 // o que a API aceita de uma vez
const isSelecting = ref(false)
const marked = ref([])
const isAllMarked = computed(() => marked.value.length === Math.min(LIMIT, visible.value.length))
function toggleSelecting() { isSelecting.value = !isSelecting.value; marked.value = [] }
function pick({ _id }) {
  if (!isSelecting.value) selectedId.value = _id
  else if (marked.value.includes(_id)) marked.value = marked.value.filter(id => id !== _id)
  else if (marked.value.length < LIMIT) marked.value = [...marked.value, _id]
}
// Fica marcado só o que está à vista: ninguém muda uma automação que não está vendo.
watch(visible, list => {
  const kept = marked.value.filter(id => list.some(({ _id }) => _id === id))
  if (kept.length !== marked.value.length) marked.value = kept
})

// ---- Ligar, desligar, parar e excluir ---- Sempre com a janela de confirmação.
const dialog = ref(null) // { action, ids, workflowName }
const isBusy = ref(false)
const revision = ref(0) // ações já feitas
function ask(action, ids) {
  if (isBusy.value || dialog.value || !ids.length) return
  dialog.value = { action, ids: [...ids], workflowName: ids.length === 1 ? store.workflows.find(({ _id }) => _id === ids[0])?.name : 'Automações selecionadas' }
}
/** A chave já aparece na posição nova enquanto a pessoa confirma; se desistir, volta. */
const isOn = ({ _id, isActive }) => (dialog.value?.ids.length === 1 && dialog.value.ids[0] === _id && ['activate', 'deactivate'].includes(dialog.value.action) ? dialog.value.action === 'activate' : isActive)
const plural = (total, one, many) => `${total} ${total === 1 ? one : many}`
const DONE = {
  activate: total => `${plural(total, 'automação ligada', 'automações ligadas')}.`,
  deactivate: (total, mode) => `${plural(total, 'automação desligada', 'automações desligadas')}. ${mode === 'new_only' ? 'O que já estava andando continua.' : 'O que estava andando parou.'}`,
  archive: total => `${plural(total, 'automação excluída', 'automações excluídas')}.`,
}
async function onDone({ action, mode, results = [], canceledCount }) {
  dialog.value = null
  isBusy.value = true
  const failed = results.filter(({ success }) => !success)
  const done = results.length - failed.length
  await load()
  revision.value += 1
  await nextTick()
  marked.value = isSelecting.value ? failed.map(({ id }) => id).filter(id => visible.value.some(({ _id }) => _id === id)) : []
  if (!failed.length) isSelecting.value = false
  isBusy.value = false
  if (action === 'cancel_runs') toast.success(canceledCount ? `${plural(canceledCount, 'execução parada', 'execuções paradas')}.` : 'Não havia nada andando.')
  else if (done) toast.success(DONE[action](done, mode))
  if (failed.length) toast.error(`${plural(failed.length, 'automação não mudou', 'automações não mudaram')}. ${failed[0].message || 'Tente de novo.'}`)
}

// ---- Janelas ----
const form = ref(null) // { workflow } enquanto está aberta
const isCatalogOpen = ref(false)
</script>

<template>
  <MarketingPage v-model:narrow="narrow" class="workflows-page" title="Workflows" subtitle="Automações que trabalham pela clínica." :is-open="Boolean(chosen)">
    <template #actions>
      <AppButton size="sm" variant="outline" aria-label="Execuções" @click="router.push({ name: 'workflow-runs' })"><AnimatedIcon name="history" :size="16" /><span class="word">Execuções</span></AppButton>
      <template v-if="canEdit">
        <AppButton size="sm" variant="outline" aria-label="Modelos prontos" @click="isCatalogOpen = true"><AnimatedIcon name="template" :size="16" /><span class="word">Modelos prontos</span></AppButton>
        <AppButton size="sm" variant="primary" aria-label="Nova automação" @click="form = {}"><AnimatedIcon name="add" :size="16" /><span>Nova<span class="rest"> automação</span></span></AppButton>
      </template>
    </template>

    <div v-if="isBlank" class="blank">
      <StateNote v-if="store.error" role="alert" title="Não carregou" text="Não foi possível buscar as automações."><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></StateNote>
      <StateNote v-else title="Nenhuma automação ainda" :text="canEdit ? 'Comece por um modelo pronto, como o convite de retorno ou o contato depois do procedimento.' : 'Quando a clínica criar automações, elas aparecem aqui.'"><AppButton v-if="canEdit" size="sm" variant="outline" @click="isCatalogOpen = true">Ver modelos prontos</AppButton></StateNote>
    </div>
    <template v-else>
      <SituationOverview v-model="situation" class="overview" :items="WORKFLOW_SITUATIONS" :counts="counts" :nouns="['automação', 'automações']" label="Automações por situação" />
      <PatientSplit class="split" :is-open="Boolean(chosen)" :is-single="!isLoading && !visible.length" back="Todas as automações" @back="selectedId = ''">
        <template #list>
          <PatientPanel class="automations" :title="heading" flush :aria-busy="isLoading">
            <template #actions>
              <span class="tools">
                <template v-if="isSelecting">
                  <AppButton class="extra" size="sm" variant="outline" @click="marked = isAllMarked ? [] : visible.slice(0, LIMIT).map(({ _id }) => _id)">{{ isAllMarked ? 'Desmarcar' : 'Marcar' }} todas</AppButton>
                  <AppButton class="extra" size="sm" variant="outline" @click="toggleSelecting">Cancelar</AppButton>
                </template>
                <template v-else>
                  <AppButton v-if="canEdit && visible.length" class="extra" size="sm" variant="outline" @click="toggleSelecting">Selecionar</AppButton>
                  <GalleryFilter v-model:category="lastRun" v-model:type="start" label="Filtrar automações" no-period category-label="Da última vez" type-label="Começa com" :category-options="LAST_RUNS" :type-options="starts" :count="inUse" :disabled="isLoading" @clear="clearFilters" />
                </template>
                <PatientSearch v-model="search" title="Buscar automação" label="Buscar automação por nome ou pelo que ela faz" placeholder="Nome ou o que ela faz" />
              </span>
            </template>

            <ul v-if="isLoading" aria-label="Carregando automações"><li v-for="n in 7" :key="n" class="waiting"><span><AppSkeleton :width="n % 2 ? '52%' : '40%'" height="14px" /><AppSkeleton width="84%" height="12px" /></span><AppSkeleton width="64px" height="14px" /></li></ul>
            <StateNote v-else-if="!visible.length" title="Nada encontrado" :text="search.trim() ? `Nenhuma automação com “${search.trim()}”.` : 'Nenhuma automação está assim agora.'"><AppButton v-if="situation || inUse" size="sm" variant="outline" @click="clearAll">Ver todas</AppButton></StateNote>
            <section v-for="section in isLoading ? [] : sections" :key="section.key" :aria-label="section.label">
              <h3><i :style="{ background: section.color }" />{{ section.label }}</h3>
              <ul>
                <li v-for="row in section.items" :key="row._id">
                  <PatientSplitRow
                    :title="row.name" :detail="row.sentence || (row.failed ? row.description || 'Os passos não carregaram.' : 'Lendo os passos…')" :is-current="!isSelecting && current?._id === row._id"
                    :role="isSelecting ? 'checkbox' : undefined" :aria-checked="isSelecting ? marked.includes(row._id) : undefined" @click="pick(row)" @dblclick="isSelecting || open(row._id)"
                  >
                    <template v-if="isSelecting" #before><b class="tick" :class="{ 'is-on': marked.includes(row._id) }"><Check :size="14" aria-hidden="true" /></b></template>
                    <span v-if="lastOf(row)" class="last"><em>{{ lastOf(row).when }}</em><em><i v-if="lastOf(row).color" :style="{ background: lastOf(row).color }" />{{ lastOf(row).word }}</em></span>
                  </PatientSplitRow>
                </li>
              </ul>
            </section>
          </PatientPanel>
        </template>

        <WorkflowDetail
          v-if="current && !isLoading" :key="current._id"
          :workflow="current" :graph="current.graph" :failed="current.failed" :names="names" :sentence="current.sentence" :is-on="isOn(current)" :can-edit="canEdit" :disabled="isBusy" :revision="revision"
          @toggle="ask($event ? 'activate' : 'deactivate', [current._id])" @open="open(current._id)" @edit="form = { workflow: current }"
          @cancel-runs="ask('cancel_runs', [current._id])" @delete="ask('archive', [current._id])" @retry="retry(current._id)"
        />
        <PatientPanel v-else title="" flush aria-hidden="true"><div v-for="n in 6" :key="n" class="waiting"><AppSkeleton :width="`${70 - (n % 3) * 14}%`" height="14px" /></div></PatientPanel>
      </PatientSplit>
    </template>

    <AppTableSelectionBar v-if="marked.length" :count="marked.length" item-singular="automação" item-plural="automações" feminine short-count @clear="marked = []">
      <template #actions="{ close }">
        <button type="button" class="dropdown-item" :disabled="isBusy" @click="close(); ask('activate', marked)"><AnimatedIcon name="play" :size="16" />Ligar</button>
        <button type="button" class="dropdown-item" :disabled="isBusy" @click="close(); ask('deactivate', marked)"><AnimatedIcon name="pause" :size="16" />Desligar</button>
        <button type="button" class="dropdown-item delete" :disabled="isBusy" @click="close(); ask('archive', marked)"><AnimatedIcon name="trash" :size="16" />Excluir</button>
      </template>
    </AppTableSelectionBar>
    <WorkflowActionDialog v-if="dialog" v-bind="dialog" @close="dialog = null" @complete="onDone" />
    <WorkflowCatalog v-if="isCatalogOpen" @close="isCatalogOpen = false" />
    <WorkflowFormDrawer v-if="form" :workflow="form.workflow" @created="open($event._id)" @close="form = null" />
  </MarketingPage>
</template>

<style scoped src="../../../components/pages/workflows/workflowList.css"></style>
<style scoped>
.automations :deep(.split-row small) { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-height: 1.4; }
h3 { display: flex; align-items: center; gap: var(--ds-space-2); }
h3 i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
section li { scroll-margin-top: 28px; }
/* Mesma largura em todas: as bolinhas ficam numa coluna só. */
.last { display: grid; gap: 2px; width: 92px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.last em { display: flex; align-items: center; gap: 6px; min-height: 18px; font-style: normal; }
.last i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.tick { display: grid; flex: none; place-items: center; width: 18px; height: 18px; margin-right: 4px; border: 1.5px solid var(--ds-slate-400); border-radius: 4px; color: transparent; }
.tick.is-on { border-color: var(--azul-principal); background: var(--azul-principal); color: var(--branco); }
@media (max-width: 768px) { .rest { display: none; } }
</style>
