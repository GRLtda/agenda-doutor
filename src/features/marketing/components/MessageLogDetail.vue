<script setup lang="ts">
// Mensagem aberta no histórico: até onde ela chegou, o que fazer se não saiu e o texto enviado.
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { usePermissions } from '@/composables/usePermissions'
import { dayKey, dayLabel, timeHM } from '@/features/chat/chatFormat'
import { isToProfessional, logOrigin, logPhone, logProblem, logSituation, logSteps, type MessageLog } from '../messageLog'
import PhoneChat from './PhoneChat.vue'

const props = defineProps<{ log: MessageLog; clinic: { name?: string; logoUrl?: string } }>()
const { can } = usePermissions()
const router = useRouter()
const situation = computed(() => logSituation(props.log))
const problem = computed(() => logProblem(props.log))
const steps = computed(() => logSteps(props.log))
const toProfessional = computed(() => isToProfessional(props.log))
const phone = computed(() => `${toProfessional.value ? 'Profissional: ' : ''}${logPhone(props.log)}`)
/** 14:20; em outro dia, 12 de dezembro, 14:20 */
const when = (value?: string) => (!value ? '' : dayKey(value) === dayKey(props.log.createdAt) ? timeHM(value) : `${dayLabel(value)}, ${timeHM(value)}`)
const waiting = computed(() => (props.log.status === 'PENDING_CONNECTION' ? 'Sai sozinha quando o WhatsApp da clínica voltar.' : 'Sai em instantes.'))
/** A ficha abre em outra aba, para não perder o lugar na lista. */
const openRecord = () => window.open(router.resolve({ name: 'detalhes-paciente', params: { id: props.log.patient!._id } }).href, '_blank')
</script>

<template>
  <PatientPanel :title="log.patient?.name || 'Paciente excluído'" :hint="phone" flush>
    <template v-if="log.patient && can('pacientes.view')" #actions><AppButton size="sm" variant="outline" @click="openRecord"><AnimatedIcon name="user" :size="16" />Ficha</AppButton></template>

    <div class="status" :style="{ '--tone': situation.color }">
      <p class="answer"><strong>{{ situation.word }}</strong><span>{{ logOrigin(log) }}</span></p>
      <template v-if="problem">
        <div class="track"><span class="done"><i /></span></div>
        <p>{{ problem.text }}</p>
        <small v-if="problem.raw">Para o suporte: {{ problem.raw }}</small>
        <AppButton v-if="problem.fix === 'connection' && can('marketing.conexao')" size="sm" variant="outline" @click="router.push({ name: 'marketing-conexao' })">Ver conexão</AppButton>
      </template>
      <template v-else>
        <div class="track"><span v-for="step in steps" :key="step.label" :class="{ done: step.done }"><i /><b>{{ step.label }}</b><small>{{ step.done ? when(step.at) || 'Sim' : 'Ainda não' }}</small></span></div>
        <p v-if="situation.key === 'waiting'">{{ waiting }}</p>
      </template>
    </div>
    <PhoneChat :clinic="clinic" :bubbles="[{ key: log._id, day: dayLabel(log.createdAt), time: timeHM(log.sentAt || log.createdAt), content: log.messageContent || '', isOff: Boolean(problem && !problem.unsure) }]" :off-text="toProfessional ? 'O profissional não recebeu' : 'O paciente não recebeu'" />
  </PatientPanel>
</template>

<style scoped>
.status { display: grid; justify-items: start; gap: var(--ds-space-3); padding: var(--ds-space-4); border-bottom: 1px solid var(--ds-border); }
p { margin: 0; font-size: var(--ds-font-base); line-height: 1.5; }
.answer { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px var(--ds-space-3); width: 100%; }
.answer strong { font-size: 1.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.2; }
.answer span, small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.status > small { overflow-wrap: anywhere; }
.track { display: flex; gap: var(--ds-space-1); width: 100%; }
.track span { flex: 1; min-width: 0; }
.track i { display: block; height: 10px; border-radius: 3px; background: var(--ds-surface-muted); transition: background-color var(--ds-duration-base) ease; }
.track span:first-child i { border-radius: 99px 3px 3px 99px; }
.track span:last-child i { border-radius: 3px 99px 99px 3px; }
.track span:only-child i { border-radius: 99px; }
.track .done i { background: var(--tone); }
.track b { display: block; margin-top: var(--ds-space-2); font-size: var(--ds-font-sm); font-weight: 500; }
.track span:not(.done) b { color: var(--ds-text-muted); }
.track small { font-variant-numeric: tabular-nums; }
</style>
