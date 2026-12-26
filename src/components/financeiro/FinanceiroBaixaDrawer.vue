<script setup>
// Registrar o que foi recebido ou pago de uma conta. Documentação: docs/financeiro-contas.md
import { computed, nextTick, reactive, ref, watch } from 'vue'
import ReceiptPicker from '@/components/financeiro/ReceiptPicker.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import ChipChoice from '@/components/global/ChipChoice.vue'
import AppDateField from '@/components/global/AppDateField.vue'
import MoneyField from '@/components/global/MoneyField.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { localDateForApi } from '@/utils/financialDate'

const props = defineProps({
  conta: {
    type: Object,
    required: true,
  },
  loading: {
    type: Boolean,
    default: false,
  },
  error: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['close', 'save'])

const form = reactive({
  amount: '',
  method: 'PIX',
  settledAt: localDateForApi(),
  notes: '',
})
const attemptedSubmit = ref(false)
const receipt = ref(null)

const paymentOptions = [
  { label: 'Dinheiro', value: 'DINHEIRO' },
  { label: 'Pix', value: 'PIX' },
  { label: 'Crédito', value: 'CARTAO_CREDITO' },
  { label: 'Débito', value: 'CARTAO_DEBITO' },
  { label: 'Boleto', value: 'BOLETO' },
  { label: 'Transferência', value: 'TRANSFERENCIA' },
  { label: 'Outro', value: 'OUTRO' },
]

const actionLabel = computed(() =>
  props.conta.type === 'RECEIVABLE' ? 'Registrar recebimento' : 'Registrar pagamento'
)

const amountLabel = computed(() =>
  props.conta.type === 'RECEIVABLE' ? 'Valor recebido' : 'Valor pago'
)

const remainingCents = computed(() => {
  if (props.conta.status === 'PAID' || props.conta.status === 'CANCELED') return 0

  const rawRemaining = Number(props.conta.remainingAmountCents || 0)
  if (rawRemaining > 0) return rawRemaining

  const amount = Number(props.conta.amountCents || 0)
  const paid = Number(props.conta.paidAmountCents || 0)
  return Math.max(amount - paid, 0)
})

const amountCents = computed(() => Number(props.conta.amountCents || 0))
const paidCents = computed(() => Number(props.conta.paidAmountCents || 0))
const typedAmountCents = computed(() => Math.min(reaisToCents(form.amount), remainingCents.value))
const projectedPaidCents = computed(() => Math.min(amountCents.value, paidCents.value + typedAmountCents.value))
const isSettled = computed(() => projectedPaidCents.value >= amountCents.value)
// A barra só enche quando quita: centavos faltando não viram 100%.
const percentOf = cents => (cents >= amountCents.value ? 100 : Math.min(99, Math.round((cents / amountCents.value) * 100)))

const amountError = computed(() => {
  if (!attemptedSubmit.value) return ''
  const amount = reaisToCents(form.amount)
  if (amount <= 0) return 'Informe um valor maior que zero.'
  if (amount > remainingCents.value) return `O valor máximo é ${money(remainingCents.value)}.`
  return ''
})

function centsToReais(value) {
  return (Number(value || 0) / 100).toFixed(2)
}

function money(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value || 0) / 100)
}

function reaisToCents(value) {
  const raw = String(value || '').trim()
  if (!raw) return 0
  const normalized = raw.includes(',')
    ? raw.replace(/\./g, '').replace(',', '.')
    : raw
  const numeric = Number(normalized)
  return Number.isFinite(numeric) ? Math.round(numeric * 100) : 0
}

function sanitizeCurrencyInput(value) {
  let sanitized = String(value || '').replace(/[^\d.,]/g, '').replace(/,/g, '.')
  const firstDot = sanitized.indexOf('.')

  if (firstDot !== -1) {
    sanitized = `${sanitized.slice(0, firstDot + 1)}${sanitized.slice(firstDot + 1).replace(/\./g, '')}`
  }

  const [integerPart, decimalPart] = sanitized.split('.')
  const cleanInteger = integerPart.replace(/^0+(?=\d)/, '') || (sanitized.startsWith('.') ? '0' : '')

  if (decimalPart !== undefined) {
    return `${cleanInteger}.${decimalPart.slice(0, 2)}`
  }

  return cleanInteger
}

// O que passa do saldo volta para o saldo depois que o campo já mostrou o digitado, senão a tela ficaria com o número errado.
const typedAmount = computed({
  get: () => reaisToCents(form.amount) / 100,
  set: async value => { form.amount = value ? value.toFixed(2) : ''; await nextTick(); normalizeAmountLimit() },
})

function resetForm() {
  attemptedSubmit.value = false
  form.amount = centsToReais(remainingCents.value)
  form.method = props.conta.expectedPaymentMethod || 'PIX'
  form.settledAt = localDateForApi()
  form.notes = ''
  receipt.value = null
}

function normalizeAmountLimit(event) {
  const sanitized = sanitizeCurrencyInput(event?.target?.value || form.amount)
  if (sanitized !== form.amount) {
    form.amount = sanitized
  }

  const amount = reaisToCents(sanitized)
  if (amount <= 0) return
  if (amount > remainingCents.value) {
    form.amount = centsToReais(remainingCents.value)
  }
}

function submit() {
  attemptedSubmit.value = true
  normalizeAmountLimit()
  const amountCents = reaisToCents(form.amount)
  if (amountError.value || !form.method || !form.settledAt) return
  emit('save', {
    amountCents,
    method: form.method,
    settledAt: form.settledAt,
    notes: form.notes?.trim() || undefined,
  }, receipt.value)
}

watch(() => props.conta, resetForm, { immediate: true })
</script>

<template>
  <StepDrawer
    size="md"
    :title="actionLabel"
    :subtitle="conta.title"
    :finish-label="actionLabel"
    :finish-icon="stepIcon('tick')"
    :loading="loading"
    :error="error"
    error-title="A baixa não foi registrada."
    @finish="submit"
    @close="$emit('close')"
  >
    <PatientPanel :title="conta.party?.name || 'Conta'">
      <div class="owed">
        <span>{{ conta.type === 'RECEIVABLE' ? 'Falta receber' : 'Falta pagar' }}</span>
        <strong>{{ money(remainingCents) }}</strong>
        <div class="track" aria-hidden="true"><i class="after" :style="{ width: `${percentOf(projectedPaidCents)}%` }" /><i :style="{ width: `${percentOf(paidCents)}%` }" /></div>
        <p>{{ isSettled ? 'Com este valor, a conta fica quitada.' : `Com este valor, ainda ${conta.type === 'RECEIVABLE' ? 'falta receber' : 'falta pagar'} ${money(amountCents - projectedPaidCents)}.` }}</p>
      </div>
    </PatientPanel>

    <PatientPanel title="Como foi">
      <div class="form">
        <div class="fields">
          <MoneyField v-model="typedAmount" :label="amountLabel" required :error="amountError" />
          <AppDateField v-model="form.settledAt" label="Data" required :error="attemptedSubmit && !form.settledAt ? 'Informe a data.' : ''" />
        </div>
        <ChipChoice v-model="form.method" :options="paymentOptions" label="Forma de pagamento" />
      </div>
    </PatientPanel>

    <PatientPanel title="Observações" hint="se precisar">
      <div class="form">
        <AppTextarea v-model="form.notes" aria-label="Observações" placeholder="Só a equipe vê" :rows="2" />
        <div class="receipt">
          <ReceiptPicker :label="receipt ? 'Trocar comprovante' : 'Anexar comprovante'" @select="receipt = $event" />
          <span v-if="receipt">{{ receipt.name }}</span>
        </div>
      </div>
    </PatientPanel>
  </StepDrawer>
</template>

<style scoped>
.owed { display: grid; gap: 4px; }
.owed span { font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.owed strong { font-size: 2.25rem; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -0.03em; line-height: 1.1; }
.owed p { margin: 0; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
/* Verde cheio é o que já entrou; o claro, o que entra com este valor. */
.track { position: relative; overflow: hidden; height: 8px; margin: var(--ds-space-2) 0 4px; border-radius: 99px; background: var(--ds-surface-muted); }
.track i { position: absolute; inset: 0 auto 0 0; border-radius: 99px; background: var(--ds-emerald-500); transition: width var(--ds-duration-slow) ease; }
.track .after { background: var(--ds-emerald-200); }
.form { display: grid; gap: var(--ds-space-4); }
.receipt { display: grid; gap: var(--ds-space-2); }
.receipt > span { overflow-wrap: anywhere; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
@media (prefers-reduced-motion: reduce) { .track i { transition: none; } }
</style>
