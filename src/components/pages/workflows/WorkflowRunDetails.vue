<script setup>
// Execução aberta: em que pé está, por que falhou, o que aconteceu em cada passo e o desenho do caminho.
// Usada na tela de execuções e ao lado do atendimento. Documentação: docs/execucoes-workflows.md
import { computed, defineAsyncComponent, ref } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/api/workflows'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useWorkflowPolling } from '@/composables/useWorkflowPolling'
import { dayKey, dayLabel, timeHM } from '@/features/chat/chatFormat'
import { activeRunStatuses, runProblem, runStatusLabels, runStepColor } from '@/utils/workflowRuns'

const props = defineProps({ runId: { type: String, required: true } })
const emit = defineEmits(['changed', 'view-appointment'])
const WorkflowRunGraph = defineAsyncComponent(() => import('./WorkflowRunGraph.vue'))
const { can } = usePermissions()
const router = useRouter()
const { data, loading, error, refresh } = useWorkflowPolling(() => props.runId, async () => (await api.getRunById(props.runId)).data.data)
const run = computed(() => data.value?.run)
const steps = computed(() => data.value?.steps || [])
const isActive = computed(() => activeRunStatuses.includes(run.value?.status))
const problem = computed(() => (run.value?.status === 'failed' ? runProblem(steps.value) : null))
const showGraph = ref(false)

/** Hoje, 14:20 */
const when = value => (value ? `${dayLabel(value)}, ${timeHM(value)}` : '')
const facts = computed(() => [
  ['Começou', when(run.value.startedAt)],
  run.value.finishedAt ? ['Terminou', when(run.value.finishedAt)] : ['Última mudança', when(run.value.lastActivityAt)],
  ...(run.value.appointment ? [['Consulta', when(run.value.appointment.startTime)]] : []),
])
/** A hora do passo; o dia só aparece quando muda em relação ao passo de cima. */
const timeOf = (step, i) => {
  const at = step.startedAt || step.createdAt
  const before = steps.value[i - 1]
  return before && dayKey(before.startedAt || before.createdAt) === dayKey(at) ? timeHM(at) : when(at)
}
function noteOf(step) {
  if (step.status === 'waiting') return step.dueAt ? `Esperando até ${when(step.dueAt)}.` : 'Esperando acontecer.'
  if (step.status === 'canceled') return 'Parou aqui.'
  if (step.status === 'skipped') return 'Foi pulado.'
  if (step.status === 'failed') return step.error || 'Não funcionou.'
  return step.status === 'success' ? '' : 'Acontecendo agora.'
}

// ---- Parar ----
const isAsking = ref(false)
const isStopping = ref(false)
const stopError = ref('')
async function stop() {
  if (isStopping.value) return
  isStopping.value = true
  stopError.value = ''
  try {
    await api.cancelRun(props.runId)
    isAsking.value = false
    await refresh()
    emit('changed')
  } catch { stopError.value = 'Não foi possível parar. Tente de novo.' } finally { isStopping.value = false }
}
</script>

<template>
  <PatientPanel class="run-details" :title="run ? run.patientName || 'Sem paciente' : error ? 'Execução' : ''" flush :aria-busy="loading">
    <template #actions>
      <span v-if="run" class="tools">
        <AppButton v-if="run.appointment?._id" size="sm" variant="outline" @click="emit('view-appointment', run.appointment._id)"><AnimatedIcon name="calendar" :size="16" />Ver atendimento</AppButton>
        <slot name="actions" :run="run" />
      </span>
    </template>

    <div v-if="loading" class="ghost" aria-label="Carregando a execução"><AppSkeleton width="140px" height="28px" /><AppSkeleton height="10px" border-radius="99px" /><AppSkeleton width="64%" height="14px" /><AppSkeleton v-for="n in 4" :key="n" :width="`${72 - (n % 3) * 14}%`" height="14px" /></div>
    <div v-else class="reader ds-enter" tabindex="0" role="region" :aria-label="run ? `Execução de ${run.workflowName}` : 'Execução'">
      <div v-if="error" class="stale" role="alert"><span>{{ run ? 'Parou de se atualizar.' : 'Não encontramos esta execução, ou ela não carregou.' }}</span><AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></div>
      <template v-if="run">
        <section class="status">
          <p class="answer"><strong>{{ runStatusLabels[run.status] }}</strong><span>{{ run.workflowName }}</span></p>
          <div class="track" aria-hidden="true"><i v-for="step in steps.slice(-20)" :key="step._id" :style="{ background: runStepColor(step.status) }" /><i v-if="isActive || !steps.length" /></div>
          <template v-if="problem">
            <p>{{ problem.text }}</p>
            <template v-if="problem.isMessage">
              <p class="quiet">Confira o telefone do paciente e se o WhatsApp da clínica está conectado.{{ can('marketing.view') ? ' O motivo certo fica no histórico de envios.' : '' }}</p>
              <span class="tools">
                <AppButton v-if="can('marketing.view')" size="sm" variant="outline" @click="router.push({ name: 'marketing-logs' })"><AnimatedIcon name="history" :size="16" />Histórico de envios</AppButton>
                <AppButton v-if="can('marketing.conexao')" size="sm" variant="outline" @click="router.push({ name: 'marketing-conexao' })">Ver conexão</AppButton>
              </span>
            </template>
          </template>
          <p v-else-if="run.status === 'canceled'">Foi parada antes do fim.</p>
          <p v-else-if="run.status === 'restarted'">Esta parou porque a automação recomeçou do início.</p>
          <p v-else-if="run.status === 'interrupted'">Uma regra da automação parou antes do fim.</p>
        </section>

        <dl><div v-for="[label, value] in facts" :key="label"><dt>{{ label }}</dt><dd>{{ value || 'Sem data' }}</dd></div></dl>

        <section>
          <h3>O que aconteceu</h3>
          <p v-if="!steps.length" class="quiet">Nenhum passo ainda.</p>
          <ol v-else>
            <li v-for="(step, i) in steps" :key="step._id">
              <i :style="{ background: runStepColor(step.status) }" />
              <div><p>{{ step.label || 'Passo' }}<small v-if="step.attempt > 1"> {{ step.attempt }}ª tentativa</small></p><small v-if="noteOf(step)" :class="{ 'is-bad': step.status === 'failed' }">{{ noteOf(step) }}</small></div>
              <time :datetime="step.startedAt || step.createdAt">{{ timeOf(step, i) }}</time>
            </li>
          </ol>
          <AppButton v-if="data.graph?.nodes.length" size="sm" variant="outline" class="draw" :aria-expanded="showGraph" @click="showGraph = !showGraph">{{ showGraph ? 'Esconder desenho' : 'Ver desenho do caminho' }}</AppButton>
          <WorkflowRunGraph v-if="showGraph" :graph="data.graph" :steps="steps" :current="run.currentNodeKeys" />
        </section>

        <section v-if="can('workflows.edit') && isActive" class="stop">
          <AppButton v-if="!isAsking" size="sm" variant="outline" @click="isAsking = true"><AnimatedIcon name="pause" :size="16" />Parar esta execução</AppButton>
          <div v-else role="group" aria-label="Confirmar parada">
            <strong>Parar esta execução?</strong>
            <p class="quiet">Os próximos passos não acontecem. O que já foi enviado continua enviado.</p>
            <span class="tools"><AppButton size="sm" variant="outline" :disabled="isStopping" @click="isAsking = false">Voltar</AppButton><AppButton size="sm" variant="dangerous" :loading="isStopping" @click="stop">Parar</AppButton></span>
          </div>
          <p v-if="stopError" class="is-bad" role="alert">{{ stopError }}</p>
        </section>
      </template>
    </div>
  </PatientPanel>
</template>

<style scoped>
p, h3, dl, dd, ol { margin: 0; padding: 0; list-style: none; }
.tools { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: var(--ds-space-2); }
.reader { font-size: var(--ds-font-base); line-height: 1.5; }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
section { padding: var(--ds-space-4); }
section + section, dl, dl + section { border-top: 1px solid var(--ds-border); }
.quiet { color: var(--ds-text-muted); }
p small { margin-left: var(--ds-space-2); }
small, dt, time { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.is-bad { color: var(--ds-danger-text); }
.ghost { display: grid; gap: var(--ds-space-4); padding: var(--ds-space-4); }
.stale { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); padding: var(--ds-space-2) var(--ds-space-4); border-bottom: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-danger-text); }

.status { display: grid; justify-items: start; gap: var(--ds-space-3); }
.answer { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px var(--ds-space-3); width: 100%; }
.answer strong { font-size: 1.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.2; }
.answer span { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.track { display: flex; gap: 3px; width: 100%; height: 10px; border-radius: 99px; overflow: hidden; }
.track i { flex: 1; border-radius: 3px; background: var(--ds-surface-muted); }

dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: var(--ds-space-3) var(--ds-space-4); padding: var(--ds-space-4); }
dd { font-weight: 500; }
h3 { margin-bottom: var(--ds-space-3); font-size: var(--ds-font-base); font-weight: 600; }
li { position: relative; display: flex; gap: var(--ds-space-3); padding-bottom: var(--ds-space-4); }
/* O fio passa pelo meio das bolinhas e para na última. */
li:not(:last-child)::before { content: ''; position: absolute; top: 12px; bottom: -6px; left: 4px; width: 2px; background: var(--ds-border); }
li > i { position: relative; flex: none; width: 10px; height: 10px; margin-top: 6px; border-radius: 50%; }
li > div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
li time { flex: none; font-variant-numeric: tabular-nums; line-height: 22px; }
.draw + * { margin-top: var(--ds-space-3); }
.stop strong { font-weight: 600; }
.stop .tools { margin-top: var(--ds-space-3); }
/* Ao lado da lista o conteúdo rola por dentro; no celular e dentro do atendimento, quem rola é a tela. */
@container (min-width: 621px) { .reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; } }
</style>
