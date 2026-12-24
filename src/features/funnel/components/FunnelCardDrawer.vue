<script setup lang="ts">
// Detalhes do cartão, com os blocos de Detalhes do agendamento (AppointmentDetailsModal).
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import { Bell, CalendarPlus, Check, ExternalLink, MessageCircle, Pencil, Phone, Tag, Undo2, UserPlus, UserX, Wallet, XCircle } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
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
const photoFailed = ref(false)
const history = computed(() => [...(card.value?.history ?? [])].reverse())
const alerts = computed(() => (card.value ? cardAlerts(card.value) : []))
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
  if (losing.value) return { label: 'Marcar como perdido', icon: Check, run: confirmLost }
  const { conversationId } = card.value
  if (conversationId && can('chat.read')) return { label: card.value.waitingSince ? 'Responder' : 'Conversar', icon: MessageCircle, run: () => router.push(`/marketing/chat?c=${conversationId}`) }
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
      <StepDrawerAction v-if="losing" :icon="Undo2" label="Voltar" @click="losing = false" />
      <template v-else>
        <StepDrawerAction :icon="XCircle" label="Não fechou" @click="losing = true" />
        <StepDrawerAction tone="danger" icon-only :icon="UserX" :label="card?.patientId ? 'Tirar do funil' : 'Não é paciente'" @click="dismissing = true" />
      </template>
    </template>

    <template #default>
      <div v-if="error" class="section" role="alert"><p class="error-text">{{ error }}</p><AppButton variant="outline" @click="load">Tentar de novo</AppButton></div>
      <div v-else-if="!card" class="section" aria-busy="true"><AppSkeleton width="45%" height="20px" /><AppSkeleton height="80px" /><AppSkeleton height="90px" /><AppSkeleton height="140px" /></div>

      <section v-else-if="losing" class="section">
        <h3 class="section-title">Por que {{ card.name }} não fechou?</h3>
        <StyledSelect v-model="lost.reason" :options="[...LOST_REASONS]" label="Motivo" placeholder="Escolha o motivo" :error="lostError" @update:model-value="lostError = ''" />
        <AppTextarea v-model="lost.note" label="Detalhe (opcional)" :rows="2" :max-rows="5" :maxlength="300" />
      </section>

      <template v-else>
        <section class="section">
          <h3 class="section-title">Dados do Contato</h3>
          <div class="patient-card">
            <div class="patient-avatar"><img v-if="card.photoUrl && !photoFailed" :src="card.photoUrl" alt="" referrerpolicy="no-referrer" @error="photoFailed = true" /><span v-else>{{ card.name.charAt(0).toUpperCase() }}</span></div>
            <div class="patient-info">
              <h4 class="patient-name" :title="card.name">{{ card.name }}</h4>
              <div class="contact-item"><Phone :size="14" aria-hidden="true" /> {{ phoneText(card) }}</div>
            </div>
            <RouterLink v-if="card.patientId && can('pacientes.view')" class="action-btn" :to="`/pacientes/${card.patientId}`" title="Ver ficha" aria-label="Ver ficha do paciente"><ExternalLink :size="18" /></RouterLink>
          </div>
        </section>

        <section class="section">
          <div class="reason-box">
            <div class="reason-header">
              <h4 class="reason-title">{{ editing ? 'Editar informações' : 'Anotação' }}</h4>
              <button v-if="canEdit && !editing" type="button" class="reason-edit-btn" title="Editar anotação, interesse e valor" aria-label="Editar anotação, interesse e valor" @click="editing = true"><Pencil :size="14" /></button>
            </div>
            <template v-if="editing">
              <FormInput v-model="form.interest" label="Interesse" placeholder="Ex.: botox, preenchimento" :input-attrs="{ maxlength: 120 }" :error="fields.interest" />
              <label v-if="can('financeiro.valores')" class="money-field"><span>Valor estimado</span><CurrencyInput v-model="form.value" /><small v-if="fields.valueCents" role="alert">{{ fields.valueCents }}</small></label>
              <AppTextarea v-model="form.note" label="Anotação" placeholder="O que combinar ou lembrar" :rows="2" :max-rows="6" :maxlength="500" :error="fields.note" />
              <div class="reason-edit-actions">
                <AppButton size="sm" variant="default" :disabled="busy === 'save'" @click="editing = false; resetForm()">Cancelar</AppButton>
                <AppButton size="sm" variant="primary" :loading="busy === 'save'" @click="save"><Check :size="16" /> Salvar</AppButton>
              </div>
            </template>
            <p v-else class="reason-text">{{ card.note || 'Nenhuma anotação sobre este contato.' }}</p>
          </div>
        </section>

        <section class="section">
          <h3 class="section-title">Informações do Funil</h3>
          <div class="booking-info-card">
            <div class="booking-grid">
              <div class="booking-item is-full">
                <span class="label">{{ card.outcome === 'lost' ? 'Voltar para o quadro em' : 'Etapa' }}</span>
                <StyledSelect v-if="canEdit" :model-value="currentStage" :options="stageOptions" aria-label="Etapa" placeholder="Escolha a etapa" :disabled="busy === 'move'" @update:model-value="changeStage(String($event))" />
                <div v-else class="value">{{ stageLabel(card.stage) }}</div>
              </div>
              <div class="booking-item"><span class="label">Interesse</span><div class="value"><Tag :size="14" class="icon-violet" aria-hidden="true" /> {{ card.interest || 'Não anotado' }}</div></div>
              <div v-if="can('financeiro.valores')" class="booking-item"><span class="label">{{ card.valueCents !== null && card.valueCents !== card.estimateCents ? 'Orçamento' : 'Valor estimado' }}</span><div class="value"><Wallet :size="14" class="icon-blue" aria-hidden="true" /> {{ money(card.valueCents) || 'Não informado' }}</div></div>
              <div v-if="alerts.length || card.outcome === 'lost'" class="booking-item is-full">
                <span class="label">Situação</span>
                <div v-if="card.outcome === 'lost'" class="value">Não fechou: {{ lostLabel(card.lostReason) }}<template v-if="card.lostNote">. {{ card.lostNote }}</template></div>
                <div v-for="alert in alerts" v-else :key="alert.text" class="value"><Bell :size="14" class="icon-amber" aria-hidden="true" /> {{ alert.text }}</div>
              </div>
            </div>
          </div>
        </section>

        <section v-if="card.patientId ? can('atendimentos.create') : can('pacientes.create')" class="section">
          <button v-if="card.patientId" type="button" class="action-card-btn" @click="schedule"><span class="icon-box"><CalendarPlus :size="20" /></span><span class="action-text"><span class="action-label">{{ card.missedAt ? 'Remarcar' : 'Agendar' }}</span><span class="action-desc">Marcar um horário na agenda</span></span></button>
          <button v-else type="button" class="action-card-btn" @click="createPatient"><span class="icon-box"><UserPlus :size="20" /></span><span class="action-text"><span class="action-label">Cadastrar paciente</span><span class="action-desc">Necessário para marcar um horário</span></span></button>
        </section>

        <section class="section">
          <h3 class="section-title">Histórico</h3>
          <div class="timeline-history">
            <div v-for="(item, index) in history" :key="index" class="history-item">
              <div class="history-marker"><Check v-if="index" :size="12" class="marker-icon" /><div v-else class="marker-dot"></div></div>
              <div class="history-content">
                <div class="history-header"><span class="history-date">{{ shortDateTime(item.at) }}</span><span class="history-user">{{ item.by ? `por ${item.by}` : 'Sistema' }}</span></div>
                <p class="history-description">{{ historyText(item) }}</p>
              </div>
            </div>
          </div>
        </section>
      </template>
    </template>
  </StepDrawer>
  <AppConfirmDialog v-model="dismissing" :title="card?.patientId ? 'Tirar do funil?' : 'Não é paciente?'" :description="card?.patientId ? 'O cartão sai do quadro. O cadastro, a agenda e a conversa continuam iguais.' : `${card?.name || 'A pessoa'} sai do quadro e não volta sozinha quando mandar mensagem. A conversa continua no chat.`" confirm-label="Tirar do funil" :loading="busy === 'dismiss'" @confirm="confirmDismiss" />
  <CreateAppointmentModal v-if="scheduling" :initial-data="scheduling" @close="scheduling = null" @saved="scheduled" />
</template>

<style scoped>
/* Medidas de AppointmentDetailsModal. */
.section { display: flex; flex-direction: column; gap: 1rem; }
.section-title { margin: 0; font-size: 1rem; font-weight: 600; color: var(--ds-slate-900); overflow-wrap: anywhere; }
.error-text { margin: 0; font-size: 0.875rem; color: var(--ds-red-700); }
.patient-card { display: flex; align-items: center; gap: 1rem; padding: 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; }
.patient-avatar { display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 48px; height: 48px; overflow: hidden; border-radius: 50%; background: var(--ds-brand-75); font-size: 1.25rem; font-weight: 600; color: var(--azul-principal); }
.patient-avatar img { width: 100%; height: 100%; object-fit: cover; }
.patient-info { flex: 1; min-width: 0; }
.patient-name { margin: 0 0 0.25rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 1rem; font-weight: 600; color: var(--ds-slate-900); }
.contact-item { display: flex; align-items: center; gap: 0.375rem; font-size: 0.75rem; color: var(--ds-slate-500); }
.action-btn { display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 36px; height: 36px; border: 1px solid var(--ds-slate-200); border-radius: 50%; background: var(--branco); color: var(--ds-slate-500); transition: all 0.2s; }
.action-btn:hover { border-color: var(--ds-brand-200); background: var(--ds-brand-75); color: var(--azul-principal); }
.reason-box { display: flex; flex-direction: column; gap: 0.5rem; padding: 1rem; border-radius: 0.5rem; background: var(--ds-slate-50); }
.reason-header { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
.reason-title { margin: 0; font-size: 0.75rem; font-weight: 600; color: var(--ds-slate-500); }
.reason-edit-btn { display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; border: 1px solid var(--ds-slate-200); border-radius: 6px; background: var(--branco); color: var(--ds-slate-500); cursor: pointer; }
.reason-edit-btn:hover { border-color: var(--ds-slate-300); color: var(--ds-slate-900); }
.reason-text { margin: 0; font-size: 0.875rem; line-height: 1.5; color: var(--ds-slate-700); overflow-wrap: anywhere; white-space: pre-line; }
.reason-edit-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.5rem; }
.money-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 0.75rem; font-size: 0.875rem; color: var(--ds-text-danger); }
.money-field span { font-weight: 500; color: var(--ds-slate-700); }
.booking-info-card { padding: 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; }
.booking-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem 1.5rem; }
.booking-item { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
.booking-item.is-full { grid-column: 1 / -1; }
.booking-item .label { font-size: 0.75rem; line-height: 1.2; color: var(--ds-slate-500); }
.booking-item .value { display: flex; align-items: center; gap: 0.5rem; font-size: 0.875rem; font-weight: 500; line-height: 1.3; color: var(--ds-slate-900); overflow-wrap: anywhere; }
.booking-item .value svg { flex-shrink: 0; }
.icon-blue { color: var(--azul-principal); }
.icon-violet { color: var(--ds-violet-600); }
.icon-amber { color: var(--ds-amber-600); }
.action-card-btn { display: flex; align-items: center; gap: 0.75rem; width: 100%; padding: 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; background: var(--branco); font: inherit; text-align: left; cursor: pointer; transition: all 0.2s; }
.action-card-btn:hover { border-color: var(--ds-slate-300); background: var(--ds-slate-50); }
.icon-box { display: flex; align-items: center; justify-content: center; padding: 0.5rem; border-radius: 0.5rem; background: var(--ds-slate-100); color: var(--ds-slate-500); }
.action-text { display: flex; flex-direction: column; }
.action-label { font-size: 0.875rem; font-weight: 600; color: var(--ds-slate-900); }
.action-desc { margin-top: 0.125rem; font-size: 0.75rem; color: var(--ds-slate-500); }
.timeline-history { display: flex; flex-direction: column; padding-left: 0.5rem; }
.history-item { position: relative; display: flex; gap: 1rem; padding-bottom: 1.5rem; }
.history-item:last-child { padding-bottom: 0; }
.history-item:not(:last-child)::before { content: ''; position: absolute; top: 24px; bottom: 0; left: 11px; width: 2px; background-color: var(--ds-slate-200); }
.history-marker { z-index: 1; display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background-color: var(--ds-emerald-500); color: var(--branco); }
.history-item:first-child .history-marker { border: 2px solid var(--ds-amber-500); background-color: var(--branco); box-shadow: 0 0 0 4px var(--ds-amber-100); }
.marker-dot { width: 8px; height: 8px; border-radius: 50%; background-color: var(--ds-amber-500); }
.marker-icon { stroke-width: 3px; }
.history-header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem; }
.history-date { font-size: 0.75rem; font-weight: 600; color: var(--ds-slate-500); }
.history-user { padding: 0.125rem 0.375rem; border-radius: 4px; background: var(--ds-slate-100); font-size: 0.75rem; color: var(--ds-slate-500); }
.history-description { margin: 0; font-size: 0.875rem; line-height: 1.4; color: var(--ds-slate-700); }
</style>
