<script setup lang="ts">
// Detalhes do cartão: mudar de etapa, anotar, conversar, agendar, marcar como perdido e ver a história.
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import { CalendarPlus, FileUser, MessageCircle, UserPlus } from 'lucide-vue-next'
import SideDrawer from '@/components/global/SideDrawer.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import ChatAvatar from '@/features/chat/components/ChatAvatar.vue'
import { shortDateTime } from '@/features/chat/chatFormat'
import { usePermissions } from '@/composables/usePermissions'
import * as api from '@/api/funnel'
import { cardAlerts, funnelErrorMessage, funnelFieldErrors, historyText, LOST_REASONS, lostLabel, money, STAGES } from '../funnel'
import { stageIcon, stageVars } from '../stages'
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
const dirty = computed(() => Boolean(card.value) && (form.interest !== (card.value?.interest || '') || form.note !== (card.value?.note || '') || Math.round(form.value * 100) !== (card.value?.estimateCents || 0)))
const alerts = computed(() => (card.value ? cardAlerts(card.value) : []))
const currentStage = computed(() => (card.value && (card.value.open || card.value.stage === 'won') ? card.value.stage : ''))

async function load() {
  error.value = ''
  try {
    card.value = await api.getCard(props.cardId)
    Object.assign(form, { interest: card.value.interest || '', note: card.value.note || '', value: (card.value.estimateCents || 0) / 100 })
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
    toast.success('Saiu do quadro. Fica guardado em Perdidos.')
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
async function scheduled() {
  // O funil anda 1 a 2 segundos depois da agenda gravar.
  setTimeout(() => { void load(); emit('changed') }, 2500)
}
</script>

<template>
  <SideDrawer size="md" @close="emit('close')">
    <template #header>
      <header class="funnel-drawer__head">
        <template v-if="card">
          <ChatAvatar :name="card.name" :photo-url="card.photoUrl || ''" :size="48" />
          <div>
            <h2>{{ card.name }}</h2>
            <p>{{ card.phoneFormatted || 'Sem celular' }}<template v-if="card.valueCents"> · {{ money(card.valueCents) }}</template></p>
          </div>
        </template>
        <AppSkeleton v-else-if="!error" height="48px" width="60%" />
      </header>
    </template>

    <div v-if="error" class="funnel-drawer__error" role="alert"><p>{{ error }}</p><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></div>
    <div v-else-if="!card" class="funnel-drawer__body"><AppSkeleton height="44px" /><AppSkeleton height="44px" /><AppSkeleton height="90px" /></div>
    <div v-else class="funnel-drawer__body">
      <div v-if="alerts.length" class="funnel-drawer__alerts"><span v-for="alert in alerts" :key="alert.text" :class="`is-${alert.tone}`">{{ alert.text }}</span></div>
      <p v-if="card.outcome === 'lost'" class="funnel-drawer__lost">Perdido: {{ lostLabel(card.lostReason) }}<template v-if="card.lostNote">. {{ card.lostNote }}</template></p>

      <div class="funnel-drawer__actions">
        <AppButton v-if="card.conversationId && can('chat.read')" variant="primary" :to="`/marketing/chat?c=${card.conversationId}`"><MessageCircle :size="16" aria-hidden="true" /> Conversar</AppButton>
        <AppButton v-if="card.patientId && can('atendimentos.create')" variant="outline" @click="schedule"><CalendarPlus :size="16" aria-hidden="true" /> Agendar</AppButton>
        <AppButton v-if="card.patientId && can('pacientes.view')" variant="outline" :to="`/pacientes/${card.patientId}`"><FileUser :size="16" aria-hidden="true" /> Abrir ficha</AppButton>
        <AppButton v-if="!card.patientId && can('pacientes.create')" variant="outline" @click="createPatient"><UserPlus :size="16" aria-hidden="true" /> Cadastrar paciente</AppButton>
      </div>
      <p v-if="!card.patientId" class="funnel-drawer__hint">Para agendar, cadastre a pessoa com este celular. O cartão se liga sozinho.</p>

      <template v-if="canEdit">
        <fieldset class="funnel-drawer__stages" :disabled="busy === 'move'">
          <legend>{{ card.outcome === 'lost' ? 'Voltar para o quadro em' : 'Etapa' }}</legend>
          <button v-for="stage in STAGES" :key="stage.key" type="button" :style="stageVars(stage.key)" :aria-pressed="currentStage === stage.key" @click="changeStage(stage.key)">
            <component :is="stageIcon(stage.key)" :size="18" aria-hidden="true" /><span>{{ stage.label }}</span>
          </button>
        </fieldset>
        <FormInput v-model="form.interest" label="Interesse" placeholder="Ex.: botox, preenchimento" :input-attrs="{ maxlength: 120 }" :error="fields.interest" />
        <div v-if="can('financeiro.valores')" class="funnel-drawer__money">
          <span>Valor estimado</span>
          <CurrencyInput v-model="form.value" />
          <small v-if="fields.valueCents" role="alert">{{ fields.valueCents }}</small>
          <small v-else-if="card.valueCents !== card.estimateCents" class="is-muted">O quadro mostra o valor do orçamento.</small>
        </div>
        <AppTextarea v-model="form.note" label="Anotação" placeholder="O que combinar ou lembrar" :rows="2" :max-rows="6" :maxlength="500" :error="fields.note" />
        <AppButton v-if="dirty" variant="primary" :loading="busy === 'save'" @click="save">Salvar</AppButton>
      </template>
      <dl v-else class="funnel-drawer__facts">
        <div><dt>Interesse</dt><dd>{{ card.interest || 'Não anotado' }}</dd></div>
        <div><dt>Anotação</dt><dd>{{ card.note || 'Nenhuma' }}</dd></div>
      </dl>

      <section v-if="canEdit && card.open" class="funnel-drawer__exit">
        <template v-if="losing">
          <StyledSelect v-model="lost.reason" :options="[...LOST_REASONS]" label="Por que não fechou?" placeholder="Escolha o motivo" :error="lostError" @update:model-value="lostError = ''" />
          <AppTextarea v-model="lost.note" label="Detalhe (opcional)" :rows="1" :max-rows="4" :maxlength="300" />
          <div class="funnel-drawer__row">
            <AppButton size="sm" variant="ghost" @click="losing = false">Voltar</AppButton>
            <AppButton size="sm" variant="dangerous" :loading="busy === 'lose'" @click="confirmLost">Marcar como perdido</AppButton>
          </div>
        </template>
        <div v-else class="funnel-drawer__row">
          <AppButton size="sm" variant="outline" @click="losing = true">Não fechou</AppButton>
          <AppButton size="sm" variant="ghost" @click="dismissing = true">{{ card.patientId ? 'Tirar do funil' : 'Não é paciente' }}</AppButton>
        </div>
      </section>

      <section class="funnel-drawer__history">
        <h3>O que aconteceu</h3>
        <ol>
          <li v-for="(item, index) in card.history" :key="index"><span>{{ historyText(item) }}</span><small>{{ item.by || 'Automático' }} · {{ shortDateTime(item.at) }}</small></li>
        </ol>
      </section>
    </div>
  </SideDrawer>
  <AppConfirmDialog v-model="dismissing" :title="card?.patientId ? 'Tirar do funil?' : 'Não é paciente?'" :description="card?.patientId ? 'O cartão sai do quadro. O cadastro, a agenda e a conversa continuam iguais.' : `${card?.name || 'A pessoa'} sai do quadro e não volta sozinha quando mandar mensagem. A conversa continua no chat.`" confirm-label="Tirar do funil" :loading="busy === 'dismiss'" @confirm="confirmDismiss" />
  <CreateAppointmentModal v-if="scheduling" :initial-data="scheduling" @close="scheduling = null" @saved="scheduled" />
</template>

<style scoped>
.funnel-drawer__head { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 80px; padding: var(--ds-space-4) var(--ds-space-5); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface); }
.funnel-drawer__head div { min-width: 0; }
.funnel-drawer__head h2 { margin: 0; font-size: var(--ds-font-lg); font-weight: 700; color: var(--ds-text); overflow-wrap: anywhere; }
.funnel-drawer__head p { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.funnel-drawer__body { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.funnel-drawer__error { display: flex; flex-direction: column; align-items: flex-start; gap: var(--ds-space-3); color: var(--ds-text-danger); font-size: var(--ds-font-sm); }
.funnel-drawer__alerts { display: flex; flex-wrap: wrap; gap: 6px; }
.funnel-drawer__alerts span { padding: 4px 10px; border-radius: var(--ds-radius-full); font-size: var(--ds-font-xs); font-weight: 600; }
.is-danger { background: var(--ds-danger-bg); color: var(--ds-danger-text); }
.is-warning { background: var(--ds-warning-bg); color: var(--ds-warning-text); }
.is-info { background: var(--ds-brand-75); color: var(--ds-brand-700); }
.is-success { background: var(--ds-success-bg); color: var(--ds-success-text); }
.funnel-drawer__lost, .funnel-drawer__hint { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.funnel-drawer__actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: var(--ds-space-2); }
.funnel-drawer__stages { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 0; padding: 0; border: 0; min-width: 0; }
.funnel-drawer__stages legend { margin-bottom: 6px; padding: 0; font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-secondary); }
.funnel-drawer__stages button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 64px; min-width: 0; padding: 6px 2px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); background: var(--ds-surface); font: inherit; font-size: var(--ds-font-xs); line-height: 1.2; color: var(--ds-text-muted); text-align: center; cursor: pointer; }
.funnel-drawer__stages button:hover { border-color: var(--stage); color: var(--stage); }
.funnel-drawer__stages button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.funnel-drawer__stages button[aria-pressed='true'] { border-color: var(--stage); background: var(--stage-bg); color: var(--stage); font-weight: 700; }
.funnel-drawer__stages:disabled button { opacity: 0.6; cursor: wait; }
.funnel-drawer__money { display: flex; flex-direction: column; gap: 6px; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.funnel-drawer__money span { font-weight: 500; color: var(--ds-text-secondary); }
.funnel-drawer__money .is-muted { color: var(--ds-text-muted); }
.funnel-drawer__facts { margin: 0; font-size: var(--ds-font-sm); }
.funnel-drawer__facts dt { color: var(--ds-text-muted); }
.funnel-drawer__facts dd { margin: 0 0 var(--ds-space-3); color: var(--ds-text); overflow-wrap: anywhere; }
.funnel-drawer__exit { display: flex; flex-direction: column; gap: var(--ds-space-3); padding-top: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.funnel-drawer__row { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); }
.funnel-drawer__history { padding-top: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.funnel-drawer__history h3 { margin: 0 0 var(--ds-space-3); font-size: var(--ds-font-sm); font-weight: 700; color: var(--ds-text); }
.funnel-drawer__history ol { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
.funnel-drawer__history li { position: relative; display: flex; flex-direction: column; padding: 0 0 var(--ds-space-4) 20px; font-size: var(--ds-font-sm); color: var(--ds-text); }
.funnel-drawer__history li::before { content: ''; position: absolute; top: 6px; left: 0; width: 9px; height: 9px; border-radius: var(--ds-radius-full); background: var(--azul-principal); }
.funnel-drawer__history li:not(:last-child)::after { content: ''; position: absolute; top: 18px; bottom: -4px; left: 4px; width: 1px; background: var(--ds-border); }
.funnel-drawer__history small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
</style>
