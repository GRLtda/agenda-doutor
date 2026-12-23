<script setup>
/** Detalhes do orçamento, só leitura, com a resposta do paciente (docs/orcamentos.md). */
import { computed, ref } from 'vue'
import { Check, ExternalLink, X } from 'lucide-vue-next'
import AppTextarea from '@/components/global/AppTextarea.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { usePermissions } from '@/composables/usePermissions'
import { useBudgetsStore } from '@/stores/budgets'
import { BUDGET_STATUS, formatDay, installmentText, isBudgetExpired, paymentMethodLabel } from '@/utils/budgets'

const props = defineProps({
  budget: { type: Object, required: true },
  patientId: { type: String, required: true },
  // Abre já pedindo o motivo da rejeição.
  startRejecting: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'updated'])

const store = useBudgetsStore()
const { can } = usePermissions()
const { maskMoney, canSeeValues } = useMoneyMask()
const money = (value) => maskMoney(value, (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0))

const rejecting = ref(props.startRejecting)
const reason = ref('')
const error = ref('')
const saving = ref(false)

const expired = computed(() => isBudgetExpired(props.budget))
const canDecide = computed(() => can('orcamentos.edit') && props.budget.status !== 'IMPORTED')
const appointmentId = computed(() => props.budget.importedToAppointment?._id || props.budget.importedToAppointment || null)
const decision = computed(() => {
  const { status, decidedAt } = props.budget
  if (!decidedAt || !['APPROVED', 'REJECTED'].includes(status)) return ''
  return `${BUDGET_STATUS[status].text} em ${new Date(decidedAt).toLocaleDateString('pt-BR')}`
})

async function decide(status) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  const result = await store.updateBudget(props.budget._id, { status, ...(status === 'REJECTED' && reason.value.trim() ? { rejectionReason: reason.value.trim() } : {}) })
  saving.value = false
  if (!result.success) {
    error.value = result.error
    return
  }
  emit('updated', status)
}
</script>

<template>
  <StepDrawer
    :title="budget.name"
    :subtitle="rejecting ? 'Conte por que o paciente não aprovou.' : BUDGET_STATUS[budget.status]?.text"
    :hide-finish="!rejecting"
    :finish-label="'Rejeitar orçamento'"
    :finish-icon="X"
    :cancel-label="rejecting ? 'Cancelar' : 'Fechar'"
    :loading="saving"
    :error="error"
    error-title="A resposta não foi registrada."
    retry-label="Tentar de novo"
    @finish="decide('REJECTED')"
    @close="$emit('close')"
  >
    <template v-if="canDecide && !rejecting" #footer-middle>
      <StepDrawerAction v-if="budget.status !== 'REJECTED'" :icon="X" label="Rejeitar" :disabled="saving" @click="rejecting = true" />
      <StepDrawerAction v-if="budget.status !== 'APPROVED'" :icon="Check" label="Aprovar" :disabled="saving" @click="decide('APPROVED')" />
    </template>

    <AppTextarea v-if="rejecting" v-model="reason" label="Motivo (opcional)" placeholder="Ex.: achou o valor alto" :maxlength="300" :disabled="saving" />

    <div v-else class="detail">
      <p v-if="expired" class="note is-warning">Venceu em {{ formatDay(budget.validUntil) }}. Atualize a validade antes de aprovar.</p>
      <div v-if="decision" class="note">
        <span class="decision">{{ decision }}<template v-if="budget.decidedBy?.name"> por <TeamAvatar :person="budget.decidedBy" :size="20" /> {{ budget.decidedBy.name }}</template></span>
        <span v-if="budget.rejectionReason">Motivo: {{ budget.rejectionReason }}</span>
      </div>
      <div v-if="appointmentId" class="note">
        <span>Este orçamento já foi usado em um atendimento.</span>
        <RouterLink v-if="can('atendimentos.view')" :to="`/atendimentos/${appointmentId}/patient/${patientId}`">
          Ver atendimento <ExternalLink :size="14" aria-hidden="true" />
        </RouterLink>
      </div>

      <section>
        <h3>Procedimentos</h3>
        <ul>
          <li v-for="line in budget.procedures" :key="line._id">
            <span>{{ line.name }}<small v-if="line.quantity > 1"> {{ line.quantity }}x</small></span>
            <strong>{{ money(line.finalValue) }}</strong>
          </li>
        </ul>
        <dl>
          <template v-if="canSeeValues() && budget.totalDiscount > 0"><dt>Desconto</dt><dd>-{{ money(budget.totalDiscount) }}</dd></template>
          <dt class="total">Total</dt><dd class="total">{{ money(budget.totalFinal) }}</dd>
        </dl>
      </section>

      <section v-if="canSeeValues() && budget.paymentMethods?.length">
        <h3>Pagamento</h3>
        <ul>
          <li v-for="(payment, index) in budget.paymentMethods" :key="index">
            <span>
              {{ payment.isDownPayment ? 'Entrada: ' : '' }}{{ paymentMethodLabel(payment.method) }}
              <small>{{ [installmentText(payment, money), payment.dueDate && `vence em ${formatDay(payment.dueDate)}`, payment.description].filter(Boolean).join(' · ') }}</small>
            </span>
            <strong v-if="payment.amountCents > 0">{{ money(payment.amountCents / 100) }}</strong>
          </li>
        </ul>
      </section>

      <section v-if="budget.validUntil && !expired"><h3>Validade</h3><p>{{ formatDay(budget.validUntil) }}</p></section>
      <section v-if="budget.observations"><h3>Observações</h3><p class="text">{{ budget.observations }}</p></section>
    </div>
  </StepDrawer>
</template>

<style scoped>
.detail { display: flex; flex-direction: column; gap: 1.25rem; font-size: 0.875rem; color: var(--ds-slate-700); }
.note { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; margin: 0; padding: 0.75rem 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; background: var(--ds-slate-50); }
.decision { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; }
.note.is-warning { border-color: var(--ds-amber-200); background: var(--ds-amber-50); color: var(--ds-amber-700); }
.note a { display: inline-flex; align-items: center; gap: 0.25rem; color: var(--azul-principal); font-weight: 600; }
h3 { margin: 0 0 0.5rem; font-size: 0.875rem; font-weight: 600; color: var(--ds-slate-900); }
ul { margin: 0; padding: 0; list-style: none; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; }
li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.75rem 1rem; }
li + li { border-top: 1px solid var(--ds-slate-200); }
small { color: var(--ds-slate-500); font-size: 0.8125rem; }
strong { white-space: nowrap; color: var(--ds-slate-900); }
dl { display: grid; grid-template-columns: 1fr auto; gap: 0.25rem 1rem; margin: 0.75rem 1rem 0; }
dd { margin: 0; text-align: right; }
.total { font-weight: 700; color: var(--ds-slate-900); }
p { margin: 0; }
.text { white-space: pre-line; }
</style>
