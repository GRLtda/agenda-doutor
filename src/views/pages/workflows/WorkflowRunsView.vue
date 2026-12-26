<script setup>
// Execuções das automações: cada vez que uma rodou, por dia, em que passo está e, se falhou, por quê. Documentação: docs/execucoes-workflows.md
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useElementVisibility } from '@vueuse/core'
import api from '@/api/workflows'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import WorkflowActionDialog from '@/components/pages/workflows/WorkflowActionDialog.vue'
import WorkflowAppointmentPreview from '@/components/pages/workflows/WorkflowAppointmentPreview.vue'
import WorkflowRunDetails from '@/components/pages/workflows/WorkflowRunDetails.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useWorkflowRuns } from '@/composables/useWorkflowRuns'
import { dayLabel, timeHM } from '@/features/chat/chatFormat'
import MarketingPage from '@/features/marketing/components/MarketingPage.vue'
import RefreshButton from '@/features/marketing/components/RefreshButton.vue'
import StateNote from '@/features/marketing/components/StateNote.vue'
import { useToast } from '@/lib/toast'
import { RUN_GROUPS, runGroup, runStatusLabels } from '@/utils/workflowRuns'

const { can } = usePermissions()
const canEdit = computed(() => can('workflows.edit'))
const route = useRoute()
const router = useRouter()
const toast = useToast()

// ---- De qual automação ---- Fica no endereço, para o voltar do navegador funcionar.
const definitionId = computed({
  get: () => (typeof route.query.definitionId === 'string' ? route.query.definitionId : ''),
  set: id => router.replace({ query: { ...(id && { definitionId: id }) } }),
})
const definitions = ref([])
onMounted(async () => { try { definitions.value = (await api.getWorkflows()).data.data.definitions || [] } catch { /* sem os nomes, a lista e os outros filtros continuam */ } })

const { group, status, period, runs, counts, loading, error, hasMore, isMore, moreFailed, loadMore, refresh } = useWorkflowRuns(definitionId)
const workflowName = computed(() => definitions.value.find(({ _id }) => _id === definitionId.value)?.name || runs.value.find(run => run.definitionId === definitionId.value)?.workflowName || 'Automação escolhida')

// ---- Filtros ---- Escolher uma situação no Filtrar solta a do topo, e o contrário também.
const flows = computed(() => [{ value: '', label: 'Todas' }, ...definitions.value.map(({ _id, name }) => ({ value: _id, label: name })), ...(definitionId.value && !definitions.value.some(({ _id }) => _id === definitionId.value) ? [{ value: definitionId.value, label: workflowName.value }] : [])])
const exact = [{ value: 'all', label: 'Todas' }, ...RUN_GROUPS.flatMap(({ statuses }) => statuses).map(value => ({ value, label: runStatusLabels[value] }))]
const inUse = computed(() => [definitionId.value, status.value !== 'all', period.value].filter(Boolean).length)
watch(status, value => { if (value !== 'all') group.value = '' })
watch(group, value => { if (value) status.value = 'all' })
function clearFilters() { status.value = 'all'; period.value = null; if (definitionId.value) definitionId.value = '' }
function clearAll() { group.value = ''; clearFilters() }
const heading = computed(() => (definitionId.value ? workflowName.value : RUN_GROUPS.find(({ key }) => key === group.value)?.label || 'Todas as execuções'))
const isBlank = computed(() => !loading.value && !error.value && !runs.value.length && !group.value && !inUse.value && !currentId.value)

const days = computed(() => {
  const found = new Map()
  for (const run of runs.value) {
    const day = dayLabel(run.lastActivityAt)
    if (!found.has(day)) found.set(day, [])
    found.get(day).push(run)
  }
  return [...found]
})
/** Embaixo do nome: a automação e, se ainda anda, o passo em que está. */
const detailOf = ({ workflowName: name, currentNodes = [] }) => [definitionId.value ? '' : name, currentNodes.map(({ label }) => label).join(', ')].filter(Boolean).join(' · ') || name
const end = ref(null)
const endVisible = useElementVisibility(end)
watch([endVisible, isMore], ([visible, busy]) => { if (visible && !busy && !moreFailed.value) loadMore() })

// ---- Aberta ---- No espaço largo a primeira já vem aberta; no estreito, só no toque. O endereço pode trazer uma escolhida.
const narrow = ref(false)
const selectedId = ref(typeof route.query.run === 'string' ? route.query.run : '')
// A que abriu sozinha fica: a lista se mexe e não pode trocar o que a pessoa está lendo.
const shownId = ref('')
// Só o código basta: a que saiu do filtro ou está mais embaixo na lista é buscada por ele, e nunca trocada por outra.
const currentId = computed(() => selectedId.value || (narrow.value ? '' : shownId.value || runs.value[0]?._id || ''))
watch(currentId, id => { if (id) shownId.value = id })
const list = ref(null)
watch([definitionId, group, status, period], () => {
  selectedId.value = ''
  shownId.value = ''
  const box = list.value?.$el.querySelector('.card')
  if (box) box.scrollTop = 0
}, { flush: 'sync' })

// ---- Parar todas ----
const stopping = ref(null) // { id, name }
async function stopped({ canceledCount }) {
  stopping.value = null
  toast.success(canceledCount ? `${canceledCount} ${canceledCount === 1 ? 'execução parada' : 'execuções paradas'}.` : 'Não havia nada andando.')
  await refresh()
}
const appointmentId = ref('')
</script>

<template>
  <MarketingPage v-model:narrow="narrow" class="runs-page" title="Execuções" subtitle="Cada vez que uma automação rodou." :is-open="Boolean(selectedId)">
    <template #actions>
      <AppButton size="sm" variant="outline" aria-label="Voltar para as automações" @click="router.push('/workflows')"><AnimatedIcon name="workflow" :size="16" /><span class="word">Automações</span></AppButton>
      <RefreshButton label="Atualizar execuções" :run="refresh" />
    </template>

    <div v-if="isBlank" class="blank"><StateNote title="Nada rodou ainda" text="Quando uma automação ligada começar, ela aparece aqui com cada passo." /></div>
    <template v-else>
      <SituationOverview v-model="group" class="overview" :items="RUN_GROUPS" :counts="counts" :nouns="['execução', 'execuções']" label="Execuções por situação" />
      <PatientSplit class="split" :is-open="Boolean(selectedId)" :is-single="!loading && !runs.length && !currentId" back="Todas as execuções" @back="selectedId = ''">
        <template #list>
          <PatientPanel ref="list" :title="heading" flush :aria-busy="loading">
            <template #actions>
              <span class="tools">
                <AppButton v-if="group || inUse" size="sm" variant="outline" @click="clearAll">Limpar</AppButton>
                <GalleryFilter v-model:category="definitionId" v-model:type="status" v-model:period="period" label="Filtrar execuções" category-label="Automação" type-label="Situação" :category-options="flows" :type-options="exact" :count="inUse" @clear="clearFilters" />
              </span>
            </template>

            <ul v-if="loading" aria-label="Carregando execuções"><li v-for="n in 8" :key="n" class="waiting"><AppSkeleton width="36px" height="14px" /><span><AppSkeleton :width="n % 2 ? '58%' : '44%'" height="14px" /><AppSkeleton width="70%" height="12px" /></span></li></ul>
            <StateNote v-else-if="error && !runs.length" role="alert" title="Não carregou" text="Não foi possível buscar as execuções."><AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></StateNote>
            <StateNote v-else-if="!runs.length" title="Nada por aqui" text="Nenhuma execução combina com o que está filtrado."><AppButton size="sm" variant="outline" @click="clearAll">Ver todas</AppButton></StateNote>
            <template v-else>
              <p v-if="error" class="stale" role="alert">A lista parou de se atualizar.<AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></p>
              <section v-for="[day, items] in days" :key="day" :aria-label="day">
                <h3>{{ day }}</h3>
                <ul>
                  <li v-for="run in items" :key="run._id">
                    <PatientSplitRow is-one-line :title="run.patientName || 'Sem paciente'" :detail="detailOf(run)" :is-current="currentId === run._id" @click="selectedId = run._id">
                      <template #before><time :datetime="run.lastActivityAt">{{ timeHM(run.lastActivityAt) }}</time></template>
                      <span class="situation"><i :style="{ background: runGroup(run.status).color }" />{{ runStatusLabels[run.status] }}</span>
                    </PatientSplitRow>
                  </li>
                </ul>
              </section>
              <div ref="end" class="end">
                <AppButton v-if="moreFailed" size="sm" variant="outline" @click="loadMore">Não carregou. Tentar de novo</AppButton>
                <AppSkeleton v-else-if="hasMore" width="140px" height="14px" />
                <template v-else>{{ runs.length }} {{ runs.length === 1 ? 'execução' : 'execuções' }}</template>
              </div>
            </template>
          </PatientPanel>
        </template>

        <WorkflowRunDetails v-if="currentId && !loading" :key="currentId" :run-id="currentId" @changed="refresh" @view-appointment="appointmentId = $event">
          <template #actions="{ run: current }">
            <AppDropdownActions boxed menu-width="260px">
              <template #icon><AnimatedIcon name="more" :size="18" /></template>
              <template #default="{ close }">
                <button v-if="definitionId !== current.definitionId" type="button" class="dropdown-item" @click="close(); definitionId = current.definitionId"><AnimatedIcon name="filter" :size="16" />Ver só desta automação</button>
                <button v-if="definitions.some(({ _id }) => _id === current.definitionId)" type="button" class="dropdown-item" @click="close(); router.push(`/workflows/${current.definitionId}`)"><AnimatedIcon name="workflow" :size="16" />Abrir a automação</button>
                <button v-if="canEdit" type="button" class="dropdown-item delete" @click="close(); stopping = { id: current.definitionId, name: current.workflowName }"><AnimatedIcon name="pause" :size="16" />Parar todas desta automação</button>
              </template>
            </AppDropdownActions>
          </template>
        </WorkflowRunDetails>
        <PatientPanel v-else title="" flush aria-hidden="true"><div v-for="n in 6" :key="n" class="waiting"><AppSkeleton :width="`${70 - (n % 3) * 14}%`" height="14px" /></div></PatientPanel>
      </PatientSplit>
    </template>

    <WorkflowActionDialog v-if="stopping" action="cancel_runs" :ids="[stopping.id]" :workflow-name="stopping.name" @close="stopping = null" @complete="stopped" />
    <WorkflowAppointmentPreview v-if="appointmentId" :appointment-id="appointmentId" @close="appointmentId = ''" @changed="refresh" />
  </MarketingPage>
</template>

<style scoped src="../../../components/pages/workflows/workflowList.css"></style>
<style scoped>
time { flex: none; width: 44px; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
/* Mesma largura em todas: as bolinhas ficam numa coluna só. */
.situation { display: flex; align-items: center; gap: 6px; width: 104px; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.situation i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.stale { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); margin: 0; padding: var(--ds-space-2) var(--ds-space-4); border-bottom: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-danger-text); }
.end { display: grid; flex: none; place-items: center; min-height: 48px; border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
</style>
