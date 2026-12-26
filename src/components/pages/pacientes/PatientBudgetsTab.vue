<script setup>
// Orçamentos da ficha: a lista de um lado e, do outro, o orçamento aberto, com a resposta do paciente. Regras: docs/orcamentos.md
import { computed, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import BudgetModal from '@/components/modals/BudgetModal.vue'
import PatientPanel from './PatientPanel.vue'
import PatientSplit from './PatientSplit.vue'
import PatientSplitRow from './PatientSplitRow.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { useBudgetsStore } from '@/stores/budgets'
import { useCrmStore } from '@/stores/crm'
import { useToast } from '@/lib/toast'
import { BUDGET_STATUS, formatDay, installmentText, isBudgetExpired, paymentMethodLabel } from '@/utils/budgets'
import { formatCurrency, formatDate } from '@/utils/format'
import { quantityLabel } from '@/utils/patientProcedures'
import { visitDay } from '@/utils/patientSituation'

const props = defineProps({ patientId: { type: String, default: '' }, patientName: { type: String, default: '' }, loading: Boolean })
const emit = defineEmits(['ask'])
const { can } = usePermissions()
const { canSeeValues } = useMoneyMask()
const store = useBudgetsStore()
const crm = useCrmStore()
const toast = useToast()

// ---- Lista ----
const state = ref('waiting') // waiting | ready | failed
async function load() {
  const { patientId } = props
  if (!patientId) return
  state.value = 'waiting'
  const { success } = await store.fetchBudgetsByPatient(patientId)
  if (patientId === props.patientId) state.value = success ? 'ready' : 'failed'
}
watch(() => props.patientId, load, { immediate: true })
if (props.patientId && can('marketing.enviar')) crm.getInitialStatus({ showToast: false })
const budgets = computed(() => (state.value === 'ready' ? store.budgets : []))

const selected = ref(null) // null: ninguém escolheu ainda
const split = ref(null)
const current = computed(() => budgets.value.find(({ _id }) => _id === selected.value) || budgets.value[0])
function pick(id) { selected.value = id; split.value?.toTop() }

const money = value => formatCurrency(Number(value) || 0)
const amount = count => `${count} ${count === 1 ? 'procedimento' : 'procedimentos'}`
const isOpen = budget => ['DRAFT', 'SENT'].includes(budget.status) // sem resposta do paciente
const stateOf = budget => (isBudgetExpired(budget) && isOpen(budget) ? { text: 'Vencido', tone: 'expired' } : { text: BUDGET_STATUS[budget.status]?.text || 'Em análise', tone: (budget.status || 'draft').toLowerCase() })
const summaryOf = budget => [canSeeValues() ? money(budget.totalFinal) : amount(budget.procedures?.length || 0), visitDay(budget.createdAt)].join(' · ')

// ---- Aberto ----
const canEdit = computed(() => can('orcamentos.edit') && current.value?.status !== 'IMPORTED')
const canSend = computed(() => can('orcamentos.edit') && can('marketing.enviar'))
const canDelete = computed(() => can('orcamentos.delete') && current.value?.status !== 'IMPORTED')
const isExpired = computed(() => isBudgetExpired(current.value))
const appointmentId = computed(() => current.value?.importedToAppointment?._id || current.value?.importedToAppointment)
const facts = computed(() => current.value && [
  ['Criado em', formatDate(current.value.createdAt, '')],
  ['Enviado em', formatDate(current.value.sentAt, '')],
  [isExpired.value ? 'Venceu em' : 'Vale até', formatDay(current.value.validUntil)],
  ['Feito por', current.value.createdBy?.name],
].filter(([, value]) => value))
const decision = computed(() => {
  const { status, decidedAt, decidedBy } = current.value || {}
  if (!['APPROVED', 'REJECTED'].includes(status)) return ''
  return [status === 'APPROVED' ? 'O paciente aprovou' : 'Não fechou', decidedAt && `em ${formatDate(decidedAt)}`].filter(Boolean).join(' ') + (decidedBy?.name ? `. Registrado por ${decidedBy.name}.` : '.')
})
const paymentDetail = payment => [installmentText(payment, money), payment.dueDate && `vence em ${formatDay(payment.dueDate)}`, payment.description].filter(Boolean).join(' · ')
const hasDiscount = ({ originalValue, finalValue }) => Number(originalValue) - Number(finalValue) >= 0.01

// ---- Ações ----
const busy = ref('') // send | pdf | APPROVED | REJECTED
async function run(name, action) {
  if (busy.value) return null
  busy.value = name
  try { return await action() } finally { busy.value = '' }
}
const rejectingId = ref(null)
const reason = ref('')
watch(() => current.value?._id, () => { rejectingId.value = null })
function startRejecting() { reason.value = ''; rejectingId.value = current.value._id }
async function decide(status) {
  const { _id } = current.value
  const why = reason.value.trim()
  const result = await run(status, () => store.updateBudget(_id, { status, ...(status === 'REJECTED' && why ? { rejectionReason: why } : {}) }))
  if (!result) return
  if (!result.success) return toast.error(result.error) // o motivo escrito continua no campo
  rejectingId.value = null
  toast.success(status === 'APPROVED' ? 'Orçamento aprovado. Ele já pode ser importado no atendimento.' : 'Resposta registrada.')
}

async function askSend(budget) {
  if (crm.status !== 'connected') await run('send', () => crm.getInitialStatus({ showToast: false }))
  if (crm.status !== 'connected') return toast.warning('O WhatsApp da clínica não está conectado. Confira em Marketing > Conexão.')
  const name = props.patientName.trim().split(' ')[0] || 'O paciente'
  emit('ask', {
    title: budget.sentAt ? 'Deseja enviar de novo?' : 'Deseja enviar o orçamento?', description: `${name} recebe o PDF pelo WhatsApp.`,
    confirmLabel: 'Sim', cancelLabel: 'Não', variant: 'primary', run: () => send(budget),
  })
}
async function send(budget) {
  const result = await run('send', () => store.sendBudgetWhatsApp(budget._id))
  if (!result) return
  if (!result.success) toast.error(result.error)
  else if (result.format === 'text') toast.info(result.message) // o PDF não foi aceito e seguiu só o texto
  else toast.success('Orçamento enviado pelo WhatsApp.')
}
async function download(budget) {
  const result = await run('pdf', () => store.downloadPdf(budget._id, budget.name))
  if (result && !result.success) toast.error(result.error)
}
function askDelete(budget) {
  emit('ask', {
    title: 'Excluir este orçamento?', description: 'Não dá para desfazer.', confirmLabel: 'Excluir', cancelLabel: 'Cancelar', variant: 'dangerous',
    run: async () => {
      const { success, error } = await store.deleteBudget(budget._id)
      if (!success) return toast.error(error)
      selected.value = null
      toast.success('Orçamento excluído.')
    },
  })
}

const form = ref(null) // { budget }: null no orçamento novo
function onSaved(budget) { if (budget?._id) selected.value = budget._id }
</script>

<template>
  <BudgetModal v-if="form" :patient-id="patientId" :budget="form.budget" @close="form = null" @saved="onSaved" />

  <PatientPanel v-if="state === 'failed' || (state === 'ready' && !budgets.length)" class="is-alone" title="Orçamentos" flush>
    <div class="note">
      <template v-if="state === 'failed'">
        <strong>Os orçamentos não carregaram</strong>
        <p>{{ store.loadError || 'Confira sua conexão e tente de novo.' }}</p>
        <AppButton size="sm" variant="outline" @click="load"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton>
      </template>
      <template v-else>
        <strong>Nenhum orçamento ainda</strong>
        <p>Monte a proposta aqui e mande em PDF para o paciente.</p>
        <AppButton v-if="can('orcamentos.edit')" size="sm" variant="primary" @click="form = { budget: null }"><AnimatedIcon name="add" :size="16" />Criar orçamento</AppButton>
      </template>
    </div>
  </PatientPanel>

  <PatientSplit v-else ref="split" :is-open="Boolean(selected && current)" back="Todos os orçamentos" :aria-busy="state === 'waiting'" @back="selected = null">
    <template #list>
      <PatientPanel title="Orçamentos" flush>
        <template v-if="can('orcamentos.edit')" #actions><AppButton size="sm" variant="outline" :disabled="state === 'waiting'" @click="form = { budget: null }"><AnimatedIcon name="add" :size="16" />Novo</AppButton></template>
        <ul v-if="state === 'waiting'" aria-hidden="true"><li v-for="n in 4" :key="n" class="waiting"><AppSkeleton :width="`${72 - (n % 3) * 12}%`" height="14px" /><AppSkeleton width="52%" height="12px" /></li></ul>
        <ul v-else>
          <li v-for="item in budgets" :key="item._id"><PatientSplitRow :title="item.name" :detail="summaryOf(item)" :is-current="current._id === item._id" @click="pick(item._id)"><span class="badge" :class="`is-${stateOf(item).tone}`">{{ stateOf(item).text }}</span></PatientSplitRow></li>
        </ul>
      </PatientPanel>
    </template>

    <PatientPanel v-if="state === 'waiting'" title="Orçamento" flush>
      <ul aria-hidden="true"><li v-for="n in 6" :key="n" class="waiting is-line"><AppSkeleton :width="`${38 - (n % 3) * 6}%`" height="14px" /><AppSkeleton width="20%" height="14px" /></li></ul>
    </PatientPanel>
    <PatientPanel v-else :key="current._id" :title="current.name" flush>
      <template #actions>
        <span class="tools">
          <AppButton v-if="canSend" size="sm" :variant="current.status === 'DRAFT' && !isExpired ? 'primary' : 'outline'" :loading="busy === 'send'" :disabled="Boolean(busy)" @click="askSend(current)"><AnimatedIcon name="send" :size="16" />{{ current.sentAt ? 'Enviar de novo' : 'Enviar' }}</AppButton>
          <AppButton v-else-if="canSeeValues()" size="sm" variant="outline" :loading="busy === 'pdf'" :disabled="Boolean(busy)" @click="download(current)"><AnimatedIcon name="download" :size="16" />PDF</AppButton>
          <AppDropdownActions v-if="canEdit || canDelete || (canSend && canSeeValues())" menu-width="200px" :disabled="Boolean(busy)">
            <template #icon><AnimatedIcon name="more" :size="20" /></template>
            <template #default="{ close }">
              <button v-if="canEdit" type="button" class="dropdown-item" @click="close(); form = { budget: current }"><AnimatedIcon name="edit" :size="16" />Editar</button>
              <button v-if="canSend && canSeeValues()" type="button" class="dropdown-item" @click="close(); download(current)"><AnimatedIcon name="download" :size="16" />Baixar PDF</button>
              <button v-if="canEdit && current.status === 'REJECTED' && !isExpired" type="button" class="dropdown-item" @click="close(); decide('APPROVED')"><AnimatedIcon name="tick" :size="16" />Mudar para aprovado</button>
              <button v-if="canEdit && current.status === 'APPROVED'" type="button" class="dropdown-item" @click="close(); startRejecting()"><AnimatedIcon name="cancel" :size="16" />Mudar para rejeitado</button>
              <button v-if="canDelete" type="button" class="dropdown-item danger" @click="close(); askDelete(current)"><AnimatedIcon name="trash" :size="16" />Excluir</button>
            </template>
          </AppDropdownActions>
        </span>
      </template>

      <div class="reader ds-enter" tabindex="0" role="region" :aria-label="current.name">
        <!-- O que falta agora: a resposta do paciente, a validade ou nada. -->
        <form v-if="rejectingId === current._id" class="answer is-form" @submit.prevent="decide('REJECTED')">
          <AppTextarea v-model="reason" label="Por que não fechou? (opcional)" placeholder="Ex.: achou o valor alto" :maxlength="300" :disabled="busy === 'REJECTED'" />
          <span class="tools"><AppButton size="sm" variant="outline" :disabled="Boolean(busy)" @click="rejectingId = null">Cancelar</AppButton><AppButton type="submit" size="sm" variant="primary" :loading="busy === 'REJECTED'" :disabled="Boolean(busy)">Registrar</AppButton></span>
        </form>
        <div v-else-if="appointmentId" class="answer"><p>Já foi usado em um atendimento.</p><RouterLink v-if="can('atendimentos.view')" :to="`/atendimentos/${appointmentId}/patient/${patientId}`">Ver atendimento</RouterLink></div>
        <div v-else-if="isExpired && canEdit" class="answer is-warning"><p>Venceu em {{ formatDay(current.validUntil) }}. Mude a validade para poder aprovar.</p><AppButton size="sm" variant="outline" @click="form = { budget: current }">Mudar validade</AppButton></div>
        <div v-else-if="decision" class="answer" :class="current.status === 'APPROVED' ? 'is-good' : 'is-bad'"><p>{{ decision }}<template v-if="current.rejectionReason"><br>Motivo: {{ current.rejectionReason }}</template></p></div>
        <div v-else-if="canEdit" class="answer"><p>O que o paciente respondeu?</p><span class="tools"><AppButton size="sm" variant="outline" :disabled="Boolean(busy)" @click="startRejecting">Não fechou</AppButton><AppButton size="sm" variant="secondary" :loading="busy === 'APPROVED'" :disabled="Boolean(busy)" @click="decide('APPROVED')">Aprovou</AppButton></span></div>

        <h3>Procedimentos</h3>
        <ul class="lines">
          <li v-for="(line, index) in current.procedures" :key="line._id || index"><span>{{ line.name }}<small v-if="quantityLabel(line)">{{ quantityLabel(line) }}</small></span><b v-if="canSeeValues()"><s v-if="hasDiscount(line)">{{ money(line.originalValue) }}</s>{{ money(line.finalValue) }}</b></li>
          <li v-if="canSeeValues() && current.totalDiscount >= 0.01" class="is-soft"><span>Desconto total</span><b>-{{ money(current.totalDiscount) }}</b></li>
          <li v-if="canSeeValues()" class="total"><span>Total</span><b>{{ money(current.totalFinal) }}</b></li>
        </ul>
        <template v-if="canSeeValues() && current.paymentMethods?.length">
          <h3>Pagamento</h3>
          <ul class="lines">
            <li v-for="(payment, index) in current.paymentMethods" :key="index"><span>{{ payment.isDownPayment ? 'Entrada: ' : '' }}{{ paymentMethodLabel(payment.method) }}<small v-if="paymentDetail(payment)">{{ paymentDetail(payment) }}</small></span><b v-if="payment.amountCents > 0">{{ money(payment.amountCents / 100) }}</b></li>
          </ul>
        </template>
        <template v-if="current.observations"><h3>Observações</h3><p class="text">{{ current.observations }}</p></template>
        <dl class="facts"><div v-for="[label, value] in facts" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div></dl>
      </div>
    </PatientPanel>
  </PatientSplit>
</template>

<style scoped>
.is-alone { flex: 1; }
ul, dl, dd, p { margin: 0; padding: 0; list-style: none; }
li + li { border-top: 1px solid var(--ds-border); }
.tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-1); }
.waiting { display: grid; align-content: center; gap: 8px; min-height: 62px; padding: 10px var(--ds-space-4); }
.is-line { display: flex; align-items: center; justify-content: space-between; min-height: 48px; }
.badge { padding: 3px 8px; border-radius: 999px; background: var(--ds-slate-100); font-size: 12px; font-weight: 500; color: var(--ds-slate-600); }
.badge.is-sent { background: var(--ds-blue-50); color: var(--ds-blue-600); }
.badge.is-approved { background: var(--ds-emerald-100); color: var(--ds-emerald-700); }
.badge.is-rejected { background: var(--ds-red-50); color: var(--ds-red-600); }
.badge.is-expired { background: var(--ds-amber-100); color: var(--ds-amber-700); }

.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.answer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-2) var(--ds-space-3); min-height: 56px; padding: 10px var(--ds-space-4); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface-subtle); font-size: var(--ds-font-base); line-height: 1.45; }
.answer p { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
.answer a { font-weight: 500; color: var(--azul-principal); }
.answer.is-good { background: var(--ds-emerald-50); color: var(--ds-emerald-700); }
.answer.is-bad { background: var(--ds-red-50); color: var(--ds-red-700); }
.answer.is-warning { background: var(--ds-amber-50); color: var(--ds-amber-700); }
.answer.is-form { display: grid; justify-content: stretch; }
.is-form .tools { justify-self: end; }
h3 { padding: var(--ds-space-3) var(--ds-space-4) 0; font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-muted); }
.lines + h3, .text + h3 { border-top: 1px solid var(--ds-border); }
.lines li { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); padding: 12px var(--ds-space-4); font-size: var(--ds-font-base); }
.lines span { min-width: 0; overflow-wrap: anywhere; }
.lines small { margin-left: 8px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.lines b { flex: none; display: grid; justify-items: end; font-weight: 500; font-variant-numeric: tabular-nums; }
.lines s { font-size: var(--ds-font-xs); font-weight: 400; color: var(--ds-text-muted); }
.lines .is-soft, .lines .is-soft b { font-weight: 400; color: var(--ds-text-muted); }
.lines .total, .lines .total b { font-weight: 600; }
.text { padding: 6px var(--ds-space-4) var(--ds-space-4); overflow-wrap: anywhere; white-space: pre-line; font-size: var(--ds-font-base); line-height: 1.5; }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: var(--ds-space-3); padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
dt { margin-bottom: 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dd { overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 500; font-variant-numeric: tabular-nums; }

.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-6, 32px) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
@container (max-width: 620px) {
  .reader { flex: none; overflow: visible; }
  .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
