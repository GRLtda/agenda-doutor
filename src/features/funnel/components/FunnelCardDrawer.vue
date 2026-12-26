<script setup lang="ts">
// Detalhes do cartão, com os blocos de Detalhes do agendamento (AppointmentDetailsModal).
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import MoneyField from '@/components/global/MoneyField.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import ChatAvatar from '@/features/chat/components/ChatAvatar.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { shortDate, shortDateTime } from '@/features/chat/chatFormat'
import { usePermissions } from '@/composables/usePermissions'
import * as api from '@/api/funnel'
import { cardAlerts, funnelErrorMessage, funnelFieldErrors, historyText, LOST_REASONS, lostLabel, money, phoneText, stageLabel, STAGES } from '../funnel'
import type { FunnelCardDetail, FunnelStage, LostReason } from '../funnel'

const CreateAppointmentModal = defineAsyncComponent(() => import('@/components/pages/dashboard/CreateAppointmentModal.vue'))

const props = defineProps<{ cardId: string }>()
const emit = defineEmits<{ close: []; changed: [] }>()
const { can } = usePermissions()
const router = useRouter()
const toast = useToast()
const canEdit = computed(() => can('funil.edit'))

const card = ref<FunnelCardDetail | null>(null)
const error = ref('')
const busy = ref('')
const form = reactive({ interest: '', note: '', value: 0 })
const fields = ref<Record<string, string>>({})
const editing = ref(false)
const stageOptions = STAGES.map(stage => ({ value: stage.key, label: stage.label }))
const history = computed(() => [...(card.value?.history ?? [])].reverse())
const alerts = computed(() => (card.value ? cardAlerts(card.value) : []))
const rows = computed(() => {
  const now = card.value
  if (!now) return []
  const reason = [lostLabel(now.lostReason), now.lostNote].filter(Boolean).join('. ')
  return [
    { key: 'situacao', label: 'Situação', value: now.outcome === 'lost' ? `Não fechou: ${reason}` : alerts.value.map(({ text }) => text).join('\n') },
    { key: 'interesse', label: 'Interesse', value: now.interest || 'Não anotado' },
    { key: 'valor', label: now.valueCents !== null && now.valueCents !== now.estimateCents ? 'Orçamento' : 'Valor estimado', value: can('financeiro.valores') && (money(now.valueCents) || 'Não informado') },
    { key: 'anotacao', label: 'Anotação', value: now.note || 'Nada anotado' },
  ]
})
const currentStage = computed(() => (card.value && (card.value.open || card.value.stage === 'won') ? card.value.stage : ''))

function resetForm() {
  Object.assign(form, { interest: card.value?.interest || '', note: card.value?.note || '', value: (card.value?.estimateCents || 0) / 100 })
  fields.value = {}
}
async function load() {
  error.value = ''
  try {
    card.value = await api.getCard(props.cardId)
    if (!editing.value) resetForm()
  } catch (err) {
    error.value = funnelErrorMessage(err, 'Não conseguimos abrir este cartão. Tente de novo.')
  }
}
watch(() => props.cardId, () => { card.value = null; void load() }, { immediate: true })

async function run(name: string, action: () => Promise<unknown>, fallback: string): Promise<boolean> {
  busy.value = name
  fields.value = {}
  try {
    await action()
    emit('changed')
    return true
  } catch (err) {
    fields.value = funnelFieldErrors(err)
    if (!Object.keys(fields.value).length) toast.error(funnelErrorMessage(err, fallback))
    return false
  } finally {
    busy.value = ''
  }
}

async function changeStage(stage: string) {
  if (stage === currentStage.value) return
  if (await run('move', () => api.moveCard(props.cardId, stage as FunnelStage), 'Não conseguimos mudar a etapa. Tente de novo.')) await load()
}
async function save() {
  const input = { interest: form.interest.trim() || null, note: form.note.trim() || null, ...(can('financeiro.valores') ? { valueCents: Math.round(form.value * 100) || null } : {}) }
  if (await run('save', () => api.updateCard(props.cardId, input), 'Não conseguimos salvar. Tente de novo.')) {
    toast.success('Cartão atualizado.')
    editing.value = false
    await load()
  }
}

// --- Saídas do quadro ---
const losing = ref(false)
const lost = reactive({ reason: '' as LostReason | '', note: '' })
const lostError = ref('')
async function confirmLost() {
  if (!lost.reason) { lostError.value = 'Escolha o motivo.'; return }
  const reason = lost.reason
  if (await run('lose', () => api.loseCard(props.cardId, reason, lost.note.trim()), 'Não conseguimos marcar como perdido. Tente de novo.')) {
    toast.success('Saiu do quadro. Fica guardado em Não fecharam.')
    emit('close')
  }
}
const dismissing = ref(false)
async function confirmDismiss() {
  if (await run('dismiss', () => api.dismissCard(props.cardId), 'Não conseguimos tirar do funil. Tente de novo.')) {
    toast.success('Pronto. Saiu do funil.')
    emit('close')
  }
  dismissing.value = false
}

// --- Atalhos ---
const scheduling = ref<{ patient: { _id: string; name: string } } | null>(null)
const schedule = () => { if (card.value?.patientId) scheduling.value = { patient: { _id: card.value.patientId, name: card.value.name } } }
const createPatient = () => router.push({ path: '/pacientes/novo', state: { patientPrefill: { name: card.value?.name || '', phone: card.value?.phone || '' } } })
function scheduled() {
  // O funil anda 1 a 2 segundos depois da agenda gravar.
  setTimeout(() => { void load(); emit('changed') }, 2500)
}

const primary = computed(() => {
  if (!card.value) return null
  if (losing.value) return { label: 'Marcar como perdido', icon: stepIcon('tick'), run: confirmLost }
  const { conversationId } = card.value
  if (conversationId && can('chat.read')) return { label: card.value.waitingSince ? 'Responder' : 'Conversar', icon: stepIcon('chat'), run: () => router.push(`/marketing/chat?c=${conversationId}`) }
  return null
})
</script>

<template>
  <StepDrawer
    size="md"
    title="Detalhes do contato"
    :subtitle="card ? `No funil desde ${shortDate(card.openedAt)}` : ''"
    subtitle-badge
    actions-footer
    :hide-finish="!primary"
    :finish-label="primary?.label || 'Conversar'"
    :finish-icon="primary?.icon"
    :loading="busy === 'lose'"
    @finish="primary?.run()"
    @close="emit('close')"
  >
    <template v-if="losing || (canEdit && card?.open)" #footer-middle>
      <StepDrawerAction v-if="losing" :icon="stepIcon('back')" label="Voltar" @click="losing = false" />
      <template v-else>
        <StepDrawerAction :icon="stepIcon('cancel')" label="Não fechou" @click="losing = true" />
        <StepDrawerAction tone="danger" icon-only :icon="stepIcon('trash')" :label="card?.patientId ? 'Tirar do funil' : 'Não é paciente'" @click="dismissing = true" />
      </template>
    </template>

    <template #default>
      <div v-if="error" class="state" role="alert"><p>{{ error }}</p><AppButton variant="outline" @click="load"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton></div>
      <div v-else-if="!card" class="waiting" role="status" aria-label="Carregando contato" aria-busy="true"><AppSkeleton height="130px" border-radius="16px" /><AppSkeleton height="270px" border-radius="16px" /><AppSkeleton height="130px" border-radius="16px" /></div>

      <template v-else-if="losing">
        <PatientPanel :title="`Por que ${card.name} não fechou?`" flush><ChoiceList v-model="lost.reason" class="reasons" :options="[...LOST_REASONS]" :search-from="Infinity" label="Motivo" :error="lostError" @update:model-value="lostError = ''" /></PatientPanel>
        <PatientPanel title="Detalhe" hint="opcional"><AppTextarea v-model="lost.note" aria-label="Detalhe (opcional)" placeholder="O que a pessoa disse" :rows="2" :max-rows="5" :maxlength="300" /></PatientPanel>
      </template>

      <template v-else>
        <PatientPanel title="Contato" flush>
          <template v-if="card.patientId && can('pacientes.view')" #actions><AppButton size="sm" variant="outline" @click="router.push(`/pacientes/${card.patientId}`)">Abrir ficha</AppButton></template>
          <div class="person"><ChatAvatar :name="card.name" :photo-url="card.photoUrl || ''" :size="44" /><div><strong>{{ card.name }}</strong><small>{{ phoneText(card) }}</small></div></div>
          <div v-if="card.patientId ? can('atendimentos.create') : can('pacientes.create')" class="quick">
            <AppButton v-if="card.patientId" variant="outline" @click="schedule"><AnimatedIcon name="schedule" :size="18" />{{ card.missedAt ? 'Remarcar' : 'Agendar' }}</AppButton>
            <AppButton v-else variant="outline" title="Necessário para marcar um horário" @click="createPatient"><AnimatedIcon name="addPerson" :size="18" />Cadastrar paciente</AppButton>
          </div>
        </PatientPanel>

        <PatientPanel title="No funil" flush>
          <template v-if="canEdit && !editing" #actions><AppButton size="sm" variant="outline" aria-label="Editar interesse, valor e anotação" @click="editing = true">Editar</AppButton></template>
          <div class="stage">
            <StyledSelect v-if="canEdit" :model-value="currentStage" :label="card.outcome === 'lost' ? 'Voltar para o quadro em' : 'Etapa'" :options="stageOptions" placeholder="Escolha a etapa" :disabled="busy === 'move'" @update:model-value="changeStage(String($event))" />
            <template v-else><small>Etapa</small><strong>{{ stageLabel(card.stage) }}</strong></template>
          </div>
          <div v-if="editing" class="edit">
            <div class="fields">
              <FormInput v-model="form.interest" :class="{ wide: !can('financeiro.valores') }" label="Interesse" placeholder="Ex.: botox" :input-attrs="{ maxlength: 120 }" :error="fields.interest" />
              <MoneyField v-if="can('financeiro.valores')" v-model="form.value" label="Valor estimado" :error="fields.valueCents" />
              <AppTextarea v-model="form.note" class="wide" label="Anotação" placeholder="O que combinar ou lembrar" :rows="2" :max-rows="6" :maxlength="500" :error="fields.note" />
            </div>
            <div class="edit-actions">
              <AppButton size="sm" variant="outline" :disabled="busy === 'save'" @click="editing = false; resetForm()">Cancelar</AppButton>
              <AppButton size="sm" variant="primary" :loading="busy === 'save'" @click="save">Salvar</AppButton>
            </div>
          </div>
          <SummaryRows v-else class="rows" :rows="rows" />
        </PatientPanel>

        <PatientPanel v-if="history.length" title="Histórico">
          <ol class="history"><li v-for="(item, index) in history" :key="index"><span>{{ historyText(item) }}</span><small>{{ shortDateTime(item.at) }}<template v-if="item.by">, por {{ item.by }}</template></small></li></ol>
        </PatientPanel>
      </template>
    </template>
  </StepDrawer>
  <AppConfirmDialog v-model="dismissing" :title="card?.patientId ? 'Tirar do funil?' : 'Não é paciente?'" :description="card?.patientId ? 'O cartão sai do quadro. O cadastro, a agenda e a conversa continuam iguais.' : `${card?.name || 'A pessoa'} sai do quadro e não volta sozinha quando mandar mensagem. A conversa continua no chat.`" confirm-label="Tirar do funil" :loading="busy === 'dismiss'" @confirm="confirmDismiss" />
  <CreateAppointmentModal v-if="scheduling" :initial-data="scheduling" @close="scheduling = null" @saved="scheduled" />
</template>

<style scoped>
p { margin: 0; line-height: 1.5; }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.state { display: grid; justify-items: center; gap: var(--ds-space-4); padding: var(--ds-space-12) var(--ds-space-4); text-align: center; }
.waiting { display: grid; gap: var(--ds-space-4); }
.reasons { --choice-height: none; }
.person { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); }
.person > div:last-child { display: grid; gap: 2px; min-width: 0; }
.person strong { overflow-wrap: anywhere; font-size: var(--ds-font-md); font-weight: 600; line-height: 1.3; }
.quick { display: grid; padding: var(--ds-space-3); border-top: 1px solid var(--ds-border); }
.stage { display: grid; gap: 2px; padding: var(--ds-space-4); }
.stage strong { font-weight: 600; }
.rows, .edit { border-top: 1px solid var(--ds-border); }
.edit { display: grid; gap: var(--ds-space-4); padding: var(--ds-space-4); }
.edit-actions { display: flex; justify-content: flex-end; gap: var(--ds-space-2); }
/* Mesma linha do tempo dos Detalhes do agendamento. */
.history { display: grid; gap: var(--ds-space-4); margin: 0; padding: 0; font-size: var(--ds-font-base); list-style: none; }
.history li { position: relative; display: grid; gap: 2px; padding-left: 22px; line-height: 1.45; overflow-wrap: anywhere; }
.history li::before { content: ''; position: absolute; top: 6px; left: 0; width: 8px; height: 8px; border-radius: 50%; background: var(--ds-slate-300); }
.history li:first-child::before { background: var(--azul-principal); }
.history li:not(:last-child)::after { content: ''; position: absolute; top: 20px; bottom: -16px; left: 3.5px; width: 1px; background: var(--ds-border); }
@media (max-width: 640px) { .person, .stage, .edit { padding-inline: var(--ds-space-3); } }
</style>
