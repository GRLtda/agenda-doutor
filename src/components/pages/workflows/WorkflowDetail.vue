<script setup>
// Automação aberta ao lado da lista: a chave de ligar, a frase, o caminho em passos e as últimas vezes que rodou.
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/api/workflows'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import Switch from '@/components/global/Switch.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { relativeTime } from '@/features/chat/chatFormat'
import { runGroup, runStatusLabels } from '@/utils/workflowRuns'
import { changedAfterPublishing, workflowPath } from '@/utils/workflowSummary'
import WorkflowPath from './WorkflowPath.vue'

const props = defineProps({
  workflow: { type: Object, required: true },
  graph: { type: Object, default: null }, // null: chegando
  failed: Boolean, // os passos não carregaram
  names: { type: Object, default: () => ({}) },
  sentence: { type: String, default: '' },
  isOn: Boolean, // posição da chave; muda antes de confirmar e volta se a pessoa desistir
  canEdit: Boolean,
  disabled: Boolean,
  revision: { type: Number, default: 0 }, // sobe a cada ação feita: as últimas vezes são lidas de novo
})
defineEmits(['toggle', 'open', 'edit', 'cancel-runs', 'delete', 'retry'])
const router = useRouter()
const path = computed(() => workflowPath(props.graph, props.names))
const state = computed(() => {
  if (props.isOn) return { word: 'Ligada', text: 'Funciona sozinha.' }
  if (props.workflow.status === 'draft') return { word: 'Rascunho', text: 'Ainda não funciona.' }
  return { word: 'Desligada', text: props.workflow.continueExistingRuns ? 'Não começa de novo. O que já estava andando continua.' : 'Não começa sozinha.' }
})

// ---- Últimas vezes ----
const runs = ref(null) // null: buscando
const runsFailed = ref(false)
let turn = 0
async function loadRuns() {
  const mine = ++turn
  runsFailed.value = false
  try {
    const { runs: found } = (await api.getRuns({ definitionId: props.workflow._id, limit: 5 })).data.data
    if (mine === turn) runs.value = found
  } catch { if (mine === turn) runsFailed.value = true }
}
watch(() => props.revision, loadRuns, { immediate: true })
const openRuns = run => router.push({ name: 'workflow-runs', query: { definitionId: props.workflow._id, ...(run && { run }) } })
</script>

<template>
  <PatientPanel class="workflow-detail" :title="workflow.name" flush>
    <template #actions>
      <span class="tools">
        <AppButton size="sm" variant="outline" @click="$emit('open')"><AnimatedIcon :name="canEdit ? 'edit' : 'view'" :size="16" />{{ canEdit ? 'Editar' : 'Ver' }} passos</AppButton>
        <AppDropdownActions v-if="canEdit" boxed menu-width="240px" :disabled="disabled">
          <template #icon><AnimatedIcon name="more" :size="18" /></template>
          <template #default="{ close }">
            <button type="button" class="dropdown-item" @click="close(); $emit('edit')"><AnimatedIcon name="note" :size="16" />Mudar nome e descrição</button>
            <button type="button" class="dropdown-item" @click="close(); $emit('cancel-runs')"><AnimatedIcon name="pause" :size="16" />Parar o que está andando</button>
            <button type="button" class="dropdown-item delete" @click="close(); $emit('delete')"><AnimatedIcon name="trash" :size="16" />Excluir</button>
          </template>
        </AppDropdownActions>
      </span>
    </template>

    <div class="reader ds-enter" tabindex="0" role="region" :aria-label="workflow.name">
      <div class="power">
        <p><strong>{{ state.word }}</strong><small>{{ state.text }}</small></p>
        <Switch v-if="canEdit" :model-value="isOn" :disabled="disabled" :aria-label="`Ligar ${workflow.name}`" @update:model-value="$emit('toggle', $event)" />
      </div>

      <section>
        <template v-if="graph">
          <p class="sentence">{{ sentence }}</p>
          <p v-if="changedAfterPublishing(workflow)" class="draft">Mudou depois de publicada. Esta frase é do rascunho: se os passos mudaram, falta publicar.</p>
          <p v-if="workflow.description" class="quiet">{{ workflow.description }}</p>
        </template>
        <div v-else-if="failed" role="alert" class="retry"><span class="quiet">Os passos não carregaram.</span><AppButton size="sm" variant="outline" @click="$emit('retry')">Tentar de novo</AppButton></div>
        <div v-else class="ghost" aria-label="Carregando os passos"><AppSkeleton height="18px" /><AppSkeleton width="64%" height="18px" /></div>
      </section>

      <section v-if="path.paths.length || path.loose">
        <h3>Caminho</h3>
        <WorkflowPath v-for="steps in path.paths" :key="steps[0].key" :steps="steps" class="steps" />
        <p v-if="path.loose" class="loose">{{ path.loose === 1 ? '1 passo está solto' : `${path.loose} passos estão soltos` }}, sem ligação com o começo.</p>
      </section>

      <section>
        <header><h3>Últimas vezes</h3><AppButton size="sm" variant="outline" @click="openRuns()">Ver todas</AppButton></header>
        <div v-if="runsFailed" role="alert" class="retry"><span class="quiet">Não carregou.</span><AppButton size="sm" variant="outline" @click="loadRuns">Tentar de novo</AppButton></div>
        <div v-else-if="!runs" class="ghost" aria-hidden="true"><AppSkeleton v-for="n in 3" :key="n" height="20px" /></div>
        <p v-else-if="!runs.length" class="quiet">Ainda não rodou nenhuma vez.</p>
        <ul v-else>
          <li v-for="run in runs" :key="run._id"><button type="button" @click="openRuns(run._id)"><time :datetime="run.lastActivityAt">{{ relativeTime(run.lastActivityAt) }}</time><span>{{ run.patientName || 'Sem paciente' }}</span><em><i :style="{ background: runGroup(run.status).color }" />{{ runStatusLabels[run.status] }}</em></button></li>
        </ul>
      </section>
    </div>
  </PatientPanel>
</template>

<style scoped>
p, ul, h3 { margin: 0; padding: 0; list-style: none; }
.tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); }
.tools :deep(.actions-wrapper) { display: flex; }
/* Nome de duas linhas cabe na altura do título: os dois cartões começam juntos. */
.workflow-detail :deep(h2) { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-height: 1.2; }
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; font-size: var(--ds-font-base); }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.power { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); padding: var(--ds-space-4); }
.power strong { display: block; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.2; }
.power small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
section { padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
section > header { display: flex; align-items: center; justify-content: space-between; min-height: 32px; margin-bottom: var(--ds-space-1); }
h3 { font-size: var(--ds-font-base); font-weight: 600; }
.sentence { overflow-wrap: anywhere; font-size: var(--ds-font-md); line-height: 1.5; }
.draft { margin-top: var(--ds-space-2); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.sentence ~ .quiet { margin-top: var(--ds-space-2); }
.quiet { overflow-wrap: anywhere; line-height: 1.5; color: var(--ds-text-muted); }
.steps { margin-top: var(--ds-space-3); }
.steps + .steps { padding-top: var(--ds-space-4); }
.loose { margin-top: var(--ds-space-3); font-size: var(--ds-font-sm); color: var(--ds-warning-text); }
.retry { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); }
.ghost { display: grid; gap: var(--ds-space-3); }
li + li { border-top: 1px solid var(--ds-border); }
li button { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 44px; padding: 0; border: 0; background: none; font: inherit; text-align: left; color: inherit; cursor: pointer; }
li button:hover span { color: var(--azul-principal); }
li button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
time { flex: none; width: 48px; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; transition: color var(--ds-duration-base) ease; }
/* Mesma largura em todas: as bolinhas ficam numa coluna só. */
em { display: flex; flex: none; align-items: center; gap: 6px; width: 104px; font-size: var(--ds-font-sm); font-style: normal; color: var(--ds-text-secondary); }
em i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
@container (max-width: 620px) { .reader { flex: none; overflow: visible; } }
</style>
