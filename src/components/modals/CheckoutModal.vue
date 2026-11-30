<script setup>
import { ref, computed, watch } from 'vue'
// Novo visual e erros no lugar certo: docs/atendimento.md#checkout
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  LoaderCircle,
  Plus,
  Receipt,
  Smartphone,
  X,
} from 'lucide-vue-next'
import VueDatePicker from '@vuepic/vue-datepicker'
import '@vuepic/vue-datepicker/dist/main.css'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import SideDrawer from '@/components/global/SideDrawer.vue'
import Switch from '@/components/global/Switch.vue'

const props = defineProps({
  procedures: { type: Array, required: true },
  patientId: { type: String, required: true },
  appointmentId: { type: String, required: true },
  patientName: { type: String, required: true },
  appointmentDate: { type: String, required: true },
  appointmentTime: { type: String, required: true },
  isLoading: { type: Boolean, default: false },
  // Motivo da falha ao finalizar (vem da tela, já em linguagem do usuário).
  submitError: { type: String, default: '' },
})

const emit = defineEmits(['close', 'confirm', 'schedule-return', 'dismiss-error'])
const showValidation = ref(false)

const paidNow = ref(true)
const expectedPaymentMethod = ref('PIX')
const dueDate = ref(toDateInput(new Date()))
const useInstallments = ref(false)
const installmentCount = ref(2)
const confirmedPayments = ref([])
const costAdjustments = ref({})
const displayAmount = ref('0,00')
const activeStep = ref(1)
const currentPayment = ref({
  method: 'DINHEIRO',
  amount: 0,
  installments: 1,
})

const paymentMethodOptions = [
  { label: 'Dinheiro', value: 'DINHEIRO', icon: Banknote },
  { label: 'PIX', value: 'PIX', icon: Smartphone },
  { label: 'Cartão de Crédito', short: 'Crédito', value: 'CARTAO_CREDITO', icon: CreditCard },
  { label: 'Cartão de Débito', short: 'Débito', value: 'CARTAO_DEBITO', icon: CreditCard },
  { label: 'Boleto', value: 'BOLETO', icon: Receipt },
]

const totalAmount = computed(() =>
  props.procedures.reduce((sum, proc) => sum + Number(proc.finalValue || 0), 0)
)

const totalOriginalAmount = computed(() =>
  props.procedures.reduce((sum, proc) => sum + Number(proc.originalValue || proc.finalValue || 0), 0)
)

const totalDiscount = computed(() => Math.max(totalOriginalAmount.value - totalAmount.value, 0))

const proceduresWithCosts = computed(() =>
  props.procedures.map((proc, index) => {
    const key = procedureAdjustmentKey(proc, index)
    const adjustment = costAdjustments.value[key] || buildCostAdjustment(proc)
    const procedureCostCents = Math.round(Number(adjustment.procedureCostValue || 0) * 100)
    const inventoryCostCents = Math.round(Number(adjustment.inventoryCostValue || 0) * 100)
    const professionalCostCents = Math.round(Number(adjustment.professionalCostValue || 0) * 100)
    const totalCostCents = procedureCostCents + inventoryCostCents + professionalCostCents
    const revenueCents = Math.round(Number(proc.finalValue || proc.value || 0) * 100)
    const grossProfitCents = revenueCents - totalCostCents

    return {
      ...proc,
      procedureCostCents,
      inventoryCostCents,
      professionalCostCents,
      totalCostCents,
      grossProfitCents,
      marginPercent: revenueCents > 0 ? Number(((grossProfitCents / revenueCents) * 100).toFixed(2)) : 0,
      costSource: adjustment.costSource || proc.costSource || 'PROCEDURE_CATALOG',
      costOverrideReason: adjustment.costOverrideReason || '',
    }
  })
)

const totalCost = computed(() =>
  proceduresWithCosts.value.reduce((sum, proc) => sum + Number(proc.totalCostCents || 0) / 100, 0)
)

const grossProfit = computed(() => totalAmount.value - totalCost.value)

const totalPaid = computed(() => {
  if (!paidNow.value) return 0
  return confirmedPayments.value.reduce((sum, pm) => sum + Number(pm.amount || 0), 0)
})

const remainingAmount = computed(() => Math.max(totalAmount.value - totalPaid.value, 0))
const hasPendingBalance = computed(() => remainingAmount.value > 0.01)
const currentPaymentMethodLabel = computed(() =>
  paymentMethodOptions.find(opt => opt.value === currentPayment.value.method)?.label || 'Pagamento'
)

const dueDatePickerModel = computed({
  get: () => parseLocalDate(dueDate.value),
  set: (value) => {
    dueDate.value = formatDateForApi(value)
  },
})

function procedureAdjustmentKey(proc, index) {
  return proc._id || proc.procedureRecordId || `${proc.procedureId || 'procedure'}-${index}`
}

function buildCostAdjustment(proc) {
  const totalCostCents = proc.totalCostCents ?? proc.procedureCostCents ?? proc.costCents
  const fallbackCost = totalCostCents !== undefined && totalCostCents !== null
    ? Number(totalCostCents || 0) / 100
    : Number(proc.totalCost || proc.cost || 0)

  const hasDetailedCost = proc.procedureCostCents !== undefined ||
    proc.inventoryCostCents !== undefined ||
    proc.professionalCostCents !== undefined

  return {
    procedureCostValue: hasDetailedCost ? Number(proc.procedureCostCents || 0) / 100 : fallbackCost,
    inventoryCostValue: Number(proc.inventoryCostCents || 0) / 100,
    professionalCostValue: Number(proc.professionalCostCents || 0) / 100,
    costSource: proc.costSource || 'PROCEDURE_CATALOG',
    costOverrideReason: proc.costOverrideReason || '',
  }
}

function hydrateCostAdjustments() {
  const next = {}
  props.procedures.forEach((proc, index) => {
    next[procedureAdjustmentKey(proc, index)] = buildCostAdjustment(proc)
  })
  costAdjustments.value = next
}

function updateCostAdjustment(proc, index, field, value) {
  const adjustment = getCostAdjustment(proc, index)
  adjustment[field] = field === 'costOverrideReason' ? value : Number(value || 0)
  adjustment.costSource = 'MANUAL'
}

function getCostAdjustment(proc, index) {
  const key = procedureAdjustmentKey(proc, index)
  if (!costAdjustments.value[key]) {
    costAdjustments.value[key] = buildCostAdjustment(proc)
  }
  return costAdjustments.value[key]
}

const checkoutSteps = computed(() => [
  { id: 1, label: 'Resumo', description: `${props.procedures.length} procedimento${props.procedures.length === 1 ? '' : 's'}` },
  { id: 2, label: 'Recebimento', description: `${formatCurrency(totalPaid.value)} recebido` },
  { id: 3, label: 'Saldo pendente', description: hasPendingBalance.value ? `${formatCurrency(remainingAmount.value)} em A receber` : 'Quitado' },
])

const cardInstallmentOptions = computed(() => Array.from({ length: 12 }, (_, index) => {
  const count = index + 1
  return { value: count, label: count === 1 ? 'À vista' : `${count}x de ${formatCurrency((currentPayment.value.amount || 0) / count)}` }
}))

function methodLabel(method) {
  return paymentMethodOptions.find(opt => opt.value === method)?.label || 'Pagamento'
}

const generatedInstallments = computed(() => {
  if (!useInstallments.value || !hasPendingBalance.value) return []

  const totalCents = Math.round(remainingAmount.value * 100)
  const count = Math.max(1, Math.min(24, Number(installmentCount.value || 1)))
  const baseCents = Math.floor(totalCents / count)
  let remainder = totalCents - baseCents * count
  const firstDueDate = dueDate.value ? new Date(`${dueDate.value}T12:00:00`) : new Date()

  return Array.from({ length: count }, (_, index) => {
    const amountCents = baseCents + (remainder > 0 ? 1 : 0)
    if (remainder > 0) remainder -= 1

    const due = new Date(firstDueDate)
    due.setMonth(firstDueDate.getMonth() + index)

    return {
      amount: amountCents / 100,
      dueDate: toDateInput(due),
      expectedPaymentMethod: expectedPaymentMethod.value,
    }
  })
})

const isValid = computed(() => {
  if (totalAmount.value === 0) return true
  if (totalPaid.value - totalAmount.value > 0.01) return false

  const allPaymentsArePositive = confirmedPayments.value.every(pm => Number(pm.amount || 0) > 0)
  if (paidNow.value && confirmedPayments.value.length > 0 && !allPaymentsArePositive) return false

  if (!hasPendingBalance.value) return true
  if (!dueDate.value || !expectedPaymentMethod.value) return false
  if (useInstallments.value) return generatedInstallments.value.length > 0
  return true
})

// Por que não dá para finalizar ainda: cada motivo aponta a etapa e o campo.
const validationIssues = computed(() => {
  const issues = {}
  if (totalAmount.value === 0) return issues
  if (totalPaid.value - totalAmount.value > 0.01) {
    issues.payments = `Os pagamentos somam ${formatCurrency(totalPaid.value)}, mais que o total de ${formatCurrency(totalAmount.value)}. Remova ou ajuste um pagamento.`
  } else if (paidNow.value && confirmedPayments.value.some(pm => !(Number(pm.amount || 0) > 0))) {
    issues.payments = 'Há um pagamento sem valor. Remova-o ou lance de novo com o valor recebido.'
  }
  if (hasPendingBalance.value) {
    if (!dueDate.value) issues.dueDate = 'Informe o vencimento do saldo pendente.'
    if (!expectedPaymentMethod.value) issues.expectedMethod = 'Escolha a forma prevista para o saldo pendente.'
    if (useInstallments.value && !generatedInstallments.value.length) issues.installments = 'Informe em quantas parcelas o saldo será dividido.'
  }
  return issues
})

function confirmPayment() {
  if (currentPayment.value.amount <= 0) return

  const newTotal = totalPaid.value + currentPayment.value.amount
  if (newTotal > totalAmount.value) {
    currentPayment.value.amount = remainingAmount.value
    displayAmount.value = formatValueForDisplay(remainingAmount.value)
    return
  }

  confirmedPayments.value.push({
    method: currentPayment.value.method,
    amount: currentPayment.value.amount,
    installments: currentPayment.value.installments,
    // Só para exibir; não vai para a API.
    receivedAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  })

  // Como no desenho: o próximo pagamento já vem com o que falta receber.
  const next = remainingAmount.value
  currentPayment.value = {
    method: currentPayment.value.method,
    amount: next,
    installments: 1,
  }
  displayAmount.value = formatValueForDisplay(next)
}

function removeConfirmedPayment(index) {
  confirmedPayments.value.splice(index, 1)
}

function fillRemainingAmount() {
  if (remainingAmount.value > 0) {
    currentPayment.value.amount = remainingAmount.value
    displayAmount.value = formatValueForDisplay(remainingAmount.value)
  }
}

function fillHalfRemainingAmount() {
  if (remainingAmount.value > 0) {
    currentPayment.value.amount = remainingAmount.value / 2
    displayAmount.value = formatValueForDisplay(currentPayment.value.amount)
  }
}

function goToStep(step) {
  activeStep.value = Math.min(3, Math.max(1, step))
}

function nextStep() {
  goToStep(activeStep.value + 1)
}

function previousStep() {
  goToStep(activeStep.value - 1)
}

function handleSubmit() {
  if (props.isLoading) return
  if (!isValid.value) {
    showValidation.value = true
    if (validationIssues.value.payments) goToStep(2)
    return
  }
  showValidation.value = false
  emit('dismiss-error')

  const paymentsNow = paidNow.value
    ? confirmedPayments.value.map(pm => ({
        method: pm.method,
        amount: pm.amount,
        installments: pm.method === 'CARTAO_CREDITO' ? pm.installments : 1,
      }))
    : []

  let mode = 'RECEIVE_LATER'
  if (useInstallments.value && hasPendingBalance.value) {
    mode = 'INSTALLMENTS'
  } else if (totalPaid.value >= totalAmount.value - 0.01) {
    mode = 'PAID_NOW'
  } else if (totalPaid.value > 0) {
    mode = 'PARTIAL'
  }

  emit('confirm', {
    patientId: props.patientId,
    appointmentId: props.appointmentId,
    procedureCostAdjustments: proceduresWithCosts.value
      .map((proc, index) => ({
        _id: props.procedures[index]?._id,
        procedureId: proc.procedureId,
        procedureCostCents: proc.procedureCostCents,
        inventoryCostCents: proc.inventoryCostCents,
        professionalCostCents: proc.professionalCostCents,
        totalCostCents: proc.totalCostCents,
        costSource: proc.costSource,
        costOverrideReason: proc.costOverrideReason,
      }))
      .filter((proc) => proc.costSource === 'MANUAL'),
    paymentMethods: paymentsNow,
    paymentPlan: {
      mode,
      dueDate: dueDate.value,
      expectedPaymentMethod: expectedPaymentMethod.value,
      paymentsNow,
      installments: mode === 'INSTALLMENTS' ? generatedInstallments.value : [],
    },
  })
}

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value || 0)
}

function formatValueForDisplay(value) {
  if (!value && value !== 0) return ''
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

function parseFormattedValue(formattedValue) {
  if (!formattedValue) return 0
  return parseFloat(formattedValue.replace(/\./g, '').replace(',', '.')) || 0
}

function handleAmountInput(event) {
  let input = event.target.value.replace(/[^\d,]/g, '')
  const parts = input.split(',')
  if (parts.length > 2) {
    input = parts.slice(0, -1).join('') + ',' + parts[parts.length - 1]
  }

  if (input.includes(',')) {
    const [integer, decimal] = input.split(',')
    input = integer + ',' + (decimal || '').slice(0, 2)
  }

  currentPayment.value.amount = parseFormattedValue(input)

  if (!input || input === ',') {
    displayAmount.value = input
    return
  }

  const [integerPart, decimalPart] = input.split(',')
  const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  displayAmount.value = decimalPart !== undefined ? `${formattedInteger},${decimalPart}` : formattedInteger
}

function handleAmountFocus() {
  if (currentPayment.value.amount === 0) displayAmount.value = ''
}

function handleAmountBlur() {
  if (!displayAmount.value || currentPayment.value.amount === 0) {
    currentPayment.value.amount = 0
    displayAmount.value = '0,00'
    return
  }

  displayAmount.value = formatValueForDisplay(currentPayment.value.amount)
}

function toDateInput(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseLocalDate(value) {
  if (!value) return null
  const [year, month, day] = String(value).split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}

function formatDateForApi(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return toDateInput(date)
}

watch(paidNow, (value) => {
  if (!value) {
    confirmedPayments.value = []
    currentPayment.value.amount = 0
    displayAmount.value = '0,00'
  }
})

watch(hasPendingBalance, (value) => {
  if (!value) useInstallments.value = false
})

watch(
  () => props.procedures,
  hydrateCostAdjustments,
  { immediate: true, deep: true }
)
</script>

<template>
  <SideDrawer size="wide" body-class="checkout-body" @close="$emit('close')">
    <template #header>
      <header class="co-header">
        <div class="co-header-text">
          <h2>Finalizar atendimento</h2>
          <p>{{ patientName }} · {{ appointmentDate }} às {{ appointmentTime }}</p>
        </div>
        <div class="co-header-total">
          <span>Total</span>
          <strong>{{ formatCurrency(totalAmount) }}</strong>
        </div>
        <button type="button" class="co-close" aria-label="Fechar" @click="$emit('close')"><X :size="18" /></button>
      </header>

      <nav class="co-steps" aria-label="Etapas do checkout">
        <button
          v-for="step in checkoutSteps"
          :key="step.id"
          type="button"
          class="co-step"
          :class="{ 'is-current': activeStep === step.id, 'is-done': activeStep > step.id }"
          :aria-current="activeStep === step.id ? 'step' : undefined"
          @click="goToStep(step.id)"
        >
          <span class="co-step-bar" aria-hidden="true"></span>
          <span class="co-step-text">
            <span class="co-step-label">{{ step.id }}. {{ step.label }}</span>
            <span class="co-step-desc">{{ step.description }}</span>
          </span>
        </button>
      </nav>
    </template>

    <div class="co-body">
      <!-- ETAPA 1 -->
      <section v-if="activeStep === 1" class="co-section">
        <div class="co-heading">
          <h3>Resumo do atendimento</h3>
          <p>Confira os itens antes de receber.</p>
        </div>

        <div v-if="proceduresWithCosts.length" class="co-card">
          <div v-for="(proc, index) in proceduresWithCosts" :key="proc._id || index" class="co-row">
            <div class="co-row-main">
              <span class="co-row-title">{{ proc.name }}</span>
              <span class="co-row-meta">
                {{ proc.quantity || 1 }}x<template v-if="proc.discountPercentage > 0"> · <span class="text-red strong">-{{ proc.discountPercentage }}%</span></template>
              </span>
            </div>
            <div class="co-row-values">
              <div v-if="proc.originalValue > proc.finalValue" class="co-strike">{{ formatCurrency(proc.originalValue) }}</div>
              <div class="co-strong">{{ formatCurrency(proc.finalValue) }}</div>
            </div>
          </div>
        </div>
        <div v-else class="co-dashed">
          <strong>Nenhum procedimento neste atendimento</strong>
          <span>O atendimento pode ser finalizado sem cobrança.</span>
        </div>

        <div class="co-metrics">
          <div><span>Desconto</span><strong :class="{ 'text-red': totalDiscount > 0 }">{{ totalDiscount > 0 ? `-${formatCurrency(totalDiscount)}` : formatCurrency(0) }}</strong></div>
          <div><span>Custo estimado</span><strong>{{ formatCurrency(totalCost) }}</strong></div>
          <div><span>Lucro estimado</span><strong :class="grossProfit < 0 ? 'text-red' : 'text-green'">{{ formatCurrency(grossProfit) }}</strong></div>
        </div>

        <details v-if="proceduresWithCosts.length" class="co-card co-details">
          <summary>
            <span class="co-summary-label"><ChevronRight :size="16" class="co-summary-chevron" aria-hidden="true" />Ajustar custos deste atendimento</span>
            <span class="co-summary-value">{{ formatCurrency(totalCost) }}</span>
          </summary>
          <div class="co-details-body">
            <div v-for="(proc, index) in proceduresWithCosts" :key="`cost-${proc._id || index}`" class="co-cost-item">
              <div class="co-cost-head">
                <span class="strong">{{ proc.name }}</span>
                <span :class="proc.grossProfitCents < 0 ? 'text-red' : 'muted'">Lucro {{ formatCurrency(proc.grossProfitCents / 100) }} · {{ proc.marginPercent }}%</span>
              </div>
              <div class="co-grid-2">
                <div class="co-field">
                  <label>Custo do procedimento</label>
                  <CurrencyInput
                    :model-value="getCostAdjustment(proc, index).procedureCostValue"
                    placeholder="R$ 0,00"
                    @update:modelValue="(value) => updateCostAdjustment(proc, index, 'procedureCostValue', value)"
                  />
                </div>
                <div class="co-field">
                  <label>Comissão</label>
                  <CurrencyInput
                    :model-value="getCostAdjustment(proc, index).professionalCostValue"
                    placeholder="R$ 0,00"
                    @update:modelValue="(value) => updateCostAdjustment(proc, index, 'professionalCostValue', value)"
                  />
                </div>
              </div>
              <div class="co-field">
                <label>Motivo do ajuste</label>
                <input
                  :value="getCostAdjustment(proc, index).costOverrideReason"
                  type="text"
                  class="co-input"
                  maxlength="300"
                  placeholder="Opcional"
                  @input="(event) => updateCostAdjustment(proc, index, 'costOverrideReason', event.target.value)"
                />
              </div>
            </div>
          </div>
        </details>
      </section>

      <!-- ETAPA 2 -->
      <section v-if="activeStep === 2" class="co-section co-gap-16">
        <div class="co-heading-row">
          <div class="co-heading">
            <h3>Recebimento agora</h3>
            <p>Registre uma ou mais formas de pagamento.</p>
          </div>
          <Switch v-model="paidNow" label="Receber agora" class="co-switch is-label-first" />
        </div>

        <div class="co-grid-2">
          <div class="co-money">
            <span><Check :size="14" aria-hidden="true" />Total recebido</span>
            <strong class="text-green">{{ formatCurrency(totalPaid) }}</strong>
          </div>
          <div class="co-money">
            <span><Clock :size="14" aria-hidden="true" />Falta receber</span>
            <strong :class="hasPendingBalance ? 'text-red' : 'text-green'">{{ formatCurrency(remainingAmount) }}</strong>
          </div>
        </div>

        <template v-if="paidNow">
          <div class="co-card co-pad co-new-payment">
            <span class="co-small-title">Novo pagamento</span>
            <div class="co-methods" role="radiogroup" aria-label="Forma de pagamento">
              <button
                v-for="option in paymentMethodOptions"
                :key="option.value"
                type="button"
                role="radio"
                class="co-method"
                :class="{ 'is-on': currentPayment.method === option.value }"
                :aria-checked="currentPayment.method === option.value"
                @click="currentPayment.method = option.value"
              >{{ option.short || option.label }}</button>
            </div>

            <div class="co-amount-grid" :class="{ 'has-credit': currentPayment.method === 'CARTAO_CREDITO' }">
              <div class="co-field">
                <label for="checkout-amount">Valor recebido</label>
                <div class="co-amount">
                  <span>R$</span>
                  <input
                    id="checkout-amount"
                    v-model="displayAmount"
                    type="text"
                    inputmode="decimal"
                    placeholder="0,00"
                    @input="handleAmountInput"
                    @focus="handleAmountFocus"
                    @blur="handleAmountBlur"
                  />
                </div>
              </div>
              <div v-if="currentPayment.method === 'CARTAO_CREDITO'" class="co-field">
                <label>Parcelas no cartão</label>
                <StyledSelect v-model="currentPayment.installments" :options="cardInstallmentOptions" />
              </div>
            </div>

            <div v-if="remainingAmount > 0" class="co-quick">
              <button type="button" class="is-primary" @click="fillRemainingAmount">Receber {{ formatCurrency(remainingAmount) }}</button>
              <button type="button" @click="fillHalfRemainingAmount">Metade {{ formatCurrency(remainingAmount / 2) }}</button>
            </div>

            <button type="button" class="co-btn co-btn-primary co-btn-block" :disabled="currentPayment.amount <= 0" @click="confirmPayment">
              <Plus :size="16" aria-hidden="true" />Adicionar pagamento
            </button>
          </div>

          <div v-if="confirmedPayments.length" class="co-received">
            <span class="co-small-title">Pagamentos recebidos · {{ confirmedPayments.length }}</span>
            <div v-for="(payment, index) in confirmedPayments" :key="index" class="co-card co-received-row">
              <div class="co-row-main">
                <span class="co-row-title">{{ methodLabel(payment.method) }}</span>
                <span class="co-row-meta">
                  <template v-if="payment.method === 'CARTAO_CREDITO' && payment.installments > 1">{{ payment.installments }}x de {{ formatCurrency(payment.amount / payment.installments) }} · </template>Recebido às {{ payment.receivedAt }}
                </span>
              </div>
              <div class="co-received-actions">
                <span class="co-strong text-green">{{ formatCurrency(payment.amount) }}</span>
                <button type="button" class="co-icon-btn" aria-label="Remover pagamento" @click="removeConfirmedPayment(index)"><X :size="14" /></button>
              </div>
            </div>
          </div>
          <p v-if="showValidation && validationIssues.payments" class="co-error" role="alert">{{ validationIssues.payments }}</p>
        </template>

        <div v-else class="co-dashed">
          <strong>Nenhum valor será recebido agora</strong>
          <span>O total do atendimento vai para saldo pendente.</span>
        </div>
      </section>

      <!-- ETAPA 3 -->
      <section v-if="activeStep === 3" class="co-section co-gap-16">
        <div class="co-heading">
          <h3>Saldo pendente</h3>
          <p>Defina como o restante será cobrado.</p>
        </div>

        <div v-if="hasPendingBalance" class="co-card">
          <div class="co-pending-head">
            <span>Saldo em A receber</span>
            <strong>{{ formatCurrency(remainingAmount) }}</strong>
          </div>
          <div class="co-pending-body">
            <div class="co-grid-2">
              <div class="co-field">
                <label>Forma prevista</label>
                <StyledSelect v-model="expectedPaymentMethod" :options="paymentMethodOptions" />
                <span v-if="showValidation && validationIssues.expectedMethod" class="co-error" role="alert">{{ validationIssues.expectedMethod }}</span>
              </div>
              <div class="co-field">
                <label>Vencimento</label>
                <VueDatePicker
                  :model-value="dueDatePickerModel"
                  @update:model-value="dueDatePickerModel = $event"
                  class="co-date"
                  :class="{ 'has-error': showValidation && validationIssues.dueDate }"
                  :enable-time-picker="false"
                  locale="pt-BR"
                  format="dd/MM/yyyy"
                  placeholder="dd/mm/aaaa"
                  auto-apply
                  teleport="body"
                  :z-index="12000"
                  :clearable="false"
                />
                <span v-if="showValidation && validationIssues.dueDate" class="co-error" role="alert">{{ validationIssues.dueDate }}</span>
              </div>
            </div>

            <Switch v-model="useInstallments" label="Parcelar saldo pendente" class="co-switch" />

            <div v-if="useInstallments" class="co-installments">
              <div class="co-field">
                <label for="checkout-installments">Parcelas</label>
                <input id="checkout-installments" v-model.number="installmentCount" type="number" min="1" max="24" class="co-input" />
                <span v-if="showValidation && validationIssues.installments" class="co-error" role="alert">{{ validationIssues.installments }}</span>
              </div>
              <div class="co-installment-list">
                <div v-for="(installment, index) in generatedInstallments" :key="index">
                  <span>{{ index + 1 }}/{{ generatedInstallments.length }} · vence {{ new Date(`${installment.dueDate}T12:00:00`).toLocaleDateString('pt-BR') }}</span>
                  <span class="co-strong">{{ formatCurrency(installment.amount) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div v-else class="co-dashed">
          <strong>Atendimento quitado</strong>
          <span>Não há saldo para lançar em A receber.</span>
        </div>

        <div class="co-metrics">
          <div><span>Total</span><strong>{{ formatCurrency(totalAmount) }}</strong></div>
          <div><span>Recebido agora</span><strong class="text-green">{{ formatCurrency(totalPaid) }}</strong></div>
          <div><span>Pendente</span><strong :class="{ 'text-red': hasPendingBalance }">{{ formatCurrency(remainingAmount) }}</strong></div>
        </div>
      </section>
    </div>

    <template #footer>
      <footer class="co-footer">
        <div v-if="submitError" class="co-alert" role="alert">
          <AlertCircle :size="16" aria-hidden="true" />
          <span><strong>Não foi possível finalizar.</strong> {{ submitError }}</span>
        </div>
        <div class="co-footer-row">
          <button type="button" class="co-btn co-btn-muted" :disabled="isLoading" @click="activeStep > 1 ? previousStep() : $emit('close')">
            <ArrowLeft :size="16" aria-hidden="true" /><span class="co-btn-label">Voltar</span>
          </button>
          <button type="button" class="co-btn co-btn-outline" :disabled="isLoading" aria-label="Agendar retorno" @click="emit('schedule-return')">
            <Calendar :size="16" aria-hidden="true" /><span class="co-label-long">Agendar retorno</span><span class="co-label-short" aria-hidden="true">Retorno</span>
          </button>
          <span class="co-spacer"></span>
          <button v-if="activeStep < 3" type="button" class="co-btn co-btn-primary" :disabled="isLoading" @click="nextStep">
            Continuar<ChevronRight :size="16" aria-hidden="true" />
          </button>
          <button v-else type="button" class="co-btn co-btn-primary" :disabled="isLoading" :aria-busy="isLoading" @click="handleSubmit">
            <LoaderCircle v-if="isLoading" :size="16" class="co-spin" aria-hidden="true" />
            <Check v-else :size="16" aria-hidden="true" />
            {{ isLoading ? 'Finalizando…' : submitError ? 'Tentar finalizar de novo' : 'Finalizar' }}
          </button>
        </div>
      </footer>
    </template>
  </SideDrawer>
</template>


<style scoped>
/* Layout fiel à página Checkout do artefato "Atendimento do médico — Redesenho".
   Documentação: docs/atendimento.md#checkout */
:global(.drawer-body.checkout-body) { padding: 0; gap: 0; }

.text-red { color: #b91c1c; }
.text-green { color: #047857; }
.strong { font-weight: 600; }
.muted { color: #64748b; }
.co-strong { font-weight: 600; font-variant-numeric: tabular-nums; }

.co-header {
  padding: 20px 24px 16px;
  display: flex;
  align-items: flex-start;
  gap: 16px;
  border-bottom: 1px solid #eef1f5;
  color: #0f172a;
}
.co-header-text { flex: 1; min-width: 0; }
.co-header-text h2 { margin: 0; font-size: 20px; font-weight: 600; }
.co-header-text p { margin: 4px 0 0; color: #64748b; font-size: 14px; }
.co-header-total { text-align: right; }
.co-header-total span { font-size: 12px; color: #64748b; }
.co-header-total strong { display: block; font-size: 22px; font-weight: 650; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }
.co-close {
  width: 36px; height: 36px; border: none; border-radius: 8px; background: #f3f4f6; color: #334155;
  display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
}
.co-close:hover { background: #e5e7eb; }

.co-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 16px 24px;
  border-bottom: 1px solid #eef1f5;
}
.co-step { display: flex; flex-direction: column; gap: 8px; border: none; background: none; padding: 0; text-align: left; cursor: pointer; font-family: inherit; min-width: 0; }
.co-step-bar { display: block; height: 4px; border-radius: 999px; background: #e6eaf0; transition: background-color 250ms ease; }
.co-step.is-current .co-step-bar { background: #0057ff; }
.co-step.is-done .co-step-bar { background: #10b981; }
.co-step-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.co-step-label { font-size: 14px; font-weight: 500; color: #64748b; }
.co-step.is-current .co-step-label { font-weight: 600; color: #0f172a; }
.co-step.is-done .co-step-label { color: #047857; }
.co-step-desc { font-size: 12px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.co-body { padding: 20px 24px; display: flex; flex-direction: column; gap: 20px; color: #0f172a; font-size: 14px; }
.co-section { display: flex; flex-direction: column; gap: 12px; animation: co-in 220ms cubic-bezier(0.16, 1, 0.3, 1); }
.co-gap-16 { gap: 16px; }
@keyframes co-in { from { opacity: 0; transform: translate3d(0, 4px, 0); } to { opacity: 1; transform: none; } }
.co-heading h3 { margin: 0; font-size: 15px; font-weight: 600; }
.co-heading p { margin: 2px 0 0; font-size: 13px; color: #64748b; }
.co-heading-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }

.co-card { border: 1px solid #e6eaf0; border-radius: 12px; background: #fff; }
.co-pad { padding: 16px; }
.co-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 16px; }
.co-row + .co-row { border-top: 1px solid #eef1f5; }
.co-row-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.co-row-title { font-weight: 500; }
.co-row-meta { font-size: 12px; color: #64748b; }
.co-row-values { text-align: right; flex-shrink: 0; }
.co-strike { font-size: 12px; color: #64748b; text-decoration: line-through; font-variant-numeric: tabular-nums; }

.co-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid #e6eaf0; border-radius: 12px; overflow: hidden; }
.co-metrics > div { padding: 12px 16px; display: flex; flex-direction: column; gap: 2px; }
.co-metrics > div + div { border-left: 1px solid #eef1f5; }
.co-metrics span { font-size: 12px; color: #64748b; }
.co-metrics strong { font-weight: 600; font-variant-numeric: tabular-nums; }

.co-details summary {
  display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; cursor: pointer; font-weight: 500; list-style: none;
}
.co-details summary::-webkit-details-marker { display: none; }
.co-summary-label { display: flex; align-items: center; gap: 8px; }
.co-summary-chevron { transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1); }
.co-details[open] .co-summary-chevron { transform: rotate(90deg); }
.co-summary-value { font-variant-numeric: tabular-nums; color: #334155; }
.co-details-body { padding: 0 16px 16px; display: flex; flex-direction: column; gap: 16px; }
.co-cost-item { display: flex; flex-direction: column; gap: 12px; }
.co-cost-item + .co-cost-item { border-top: 1px solid #eef1f5; padding-top: 16px; }
.co-cost-head { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; }

.co-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.co-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.co-field > label { font-size: 13px; font-weight: 500; color: #334155; }
.co-input {
  height: 44px; border: 1px solid #e5e7eb; border-radius: 12px; padding: 0 14px; font-size: 15px; color: #0f172a;
  font-family: inherit; background: #fff; outline: none; box-sizing: border-box; width: 100%; transition: border-color 150ms ease, box-shadow 150ms ease;
}
.co-input:focus { border-color: #0057ff; box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.3); }
.co-input::placeholder { color: #94a3b8; }

.co-money { border: 1px solid #e6eaf0; border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; }
.co-money span { font-size: 12px; color: #64748b; display: flex; align-items: center; gap: 6px; }
.co-money strong { font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }

.co-new-payment { display: flex; flex-direction: column; gap: 14px; }
.co-small-title { font-size: 13px; font-weight: 600; color: #334155; }
.co-methods { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.co-method {
  height: 44px; border-radius: 10px; font-size: 14px; cursor: pointer; font-family: inherit;
  border: 1px solid #e5e7eb; background: #fff; color: #334155; font-weight: 500;
  transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;
}
.co-method:hover { border-color: #c7d7fe; }
.co-method.is-on { border-color: #0057ff; background: #eef2ff; color: #0046cc; font-weight: 600; box-shadow: inset 0 0 0 1px #0057ff; }
.co-amount-grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
.co-amount-grid.has-credit { grid-template-columns: 1fr 1fr; }
.co-amount {
  height: 48px; border: 1px solid #e5e7eb; border-radius: 12px; display: flex; align-items: center; gap: 8px; padding: 0 14px;
  box-sizing: border-box; transition: border-color 150ms ease, box-shadow 150ms ease;
}
.co-amount:focus-within { border-color: #0057ff; box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.3); }
.co-amount span { color: #64748b; font-weight: 500; font-size: 15px; }
.co-amount input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; font-family: inherit; font-weight: 600; font-size: 17px; color: #0f172a; font-variant-numeric: tabular-nums; }
.co-quick { display: flex; gap: 8px; flex-wrap: wrap; }
.co-quick button {
  height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid #e5e7eb; background: #fff; color: #334155;
  font-size: 13px; font-weight: 500; cursor: pointer; font-family: inherit; transition: background-color 150ms ease;
}
.co-quick button:hover { background: #f5f7fa; }
.co-quick button.is-primary { border-color: #c7d7fe; background: #eef2ff; color: #0046cc; }

.co-received { display: flex; flex-direction: column; gap: 8px; }
.co-received-row { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; gap: 12px; }
.co-received-actions { display: flex; align-items: center; gap: 12px; }
.co-icon-btn {
  width: 32px; height: 32px; border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; color: #64748b;
  display: flex; align-items: center; justify-content: center; cursor: pointer;
}
.co-icon-btn:hover { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }

.co-dashed { border: 1px dashed #cbd5e1; border-radius: 12px; padding: 28px; text-align: center; display: flex; flex-direction: column; gap: 4px; }
.co-dashed strong { font-weight: 600; }
.co-dashed span { color: #64748b; }

.co-pending-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; background: #fffbeb; border-bottom: 1px solid #fde68a; border-radius: 12px 12px 0 0; color: #78350f; }
.co-pending-head span { font-weight: 500; }
.co-pending-head strong { font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }
.co-pending-body { padding: 16px; display: flex; flex-direction: column; gap: 14px; }
.co-installments { display: grid; grid-template-columns: 160px 1fr; gap: 12px; align-items: start; }
.co-installment-list { border: 1px solid #eef1f5; border-radius: 12px; }
.co-installment-list > div { display: flex; justify-content: space-between; gap: 12px; padding: 10px 14px; }
.co-installment-list > div + div { border-top: 1px solid #eef1f5; }

.co-date :deep(.dp__input) { height: 44px; border-radius: 12px; border-color: #e5e7eb; font-size: 15px; font-family: inherit; }
.co-date.has-error :deep(.dp__input) { border-color: #ef4444; box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.2); }
.co-error { margin: 0; font-size: 13px; font-weight: 400; color: #dc2626; line-height: 1.4; }

/* Switch: rótulo à esquerda em "Receber agora", menor como no desenho. */
.co-switch { align-self: flex-start; align-items: center !important; font-size: 14px; font-weight: 500; color: #334155; }
.co-switch.is-label-first { flex-direction: row-reverse; align-self: auto; }
.co-switch :deep(.switch-wrapper) { width: 40px; height: 22px; }
.co-switch :deep(.switch-label) { font-size: 14px; font-weight: 500; color: #334155; padding-top: 0; }
.co-switch :deep(.switch-toggle::before) { width: 16px; height: 16px; left: 3px; bottom: 3px; }
.co-switch :deep(.switch-input:checked + .switch-toggle::before) { transform: translateX(18px); }

.co-footer { border-top: 1px solid #eef1f5; padding: 14px 24px; display: flex; flex-direction: column; gap: 12px; background: #fff; }
.co-alert {
  display: flex; gap: 10px; padding: 10px 12px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca;
  color: #7f1d1d; font-size: 13px; line-height: 1.5; animation: co-in 220ms cubic-bezier(0.16, 1, 0.3, 1);
}
.co-alert svg { flex-shrink: 0; margin-top: 2px; }
.co-alert strong { font-weight: 600; }
.co-footer-row { display: flex; align-items: center; gap: 8px; }
.co-spacer { flex: 1; }
.co-label-short { display: none; }
.co-btn {
  height: 40px; padding: 0 14px; border-radius: 8px; font-weight: 500; font-size: 14px; font-family: inherit;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap;
  transition: filter 150ms ease, background-color 150ms ease, transform 150ms ease;
}
.co-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.co-btn:active:not(:disabled) { transform: scale(0.98); }
.co-btn-muted { border: 1px solid #e5e7eb; background: #f3f4f6; color: #374151; }
.co-btn-muted:hover:not(:disabled) { background: #e5e7eb; }
.co-btn-outline { border: 1px solid #e5e7eb; background: #fff; color: #334155; }
.co-btn-outline:hover:not(:disabled) { background: #f5f7fa; }
.co-btn-primary { padding: 0 18px; border: none; background: linear-gradient(180deg, #5b8bf7 0%, #0057ff 100%); color: #fff; font-weight: 600; }
.co-btn-primary:hover:not(:disabled) { filter: brightness(1.05); }
.co-btn-block { width: 100%; }
.co-spin { animation: co-spin 1s linear infinite; }
@keyframes co-spin { to { transform: rotate(360deg); } }

.co-step:focus-visible, .co-method:focus-visible, .co-btn:focus-visible, .co-close:focus-visible, .co-quick button:focus-visible,
.co-icon-btn:focus-visible, .co-details summary:focus-visible { outline: 2px solid #0057ff; outline-offset: 2px; }

@media (max-width: 640px) {
  .co-header, .co-steps, .co-body, .co-footer { padding-left: 16px; padding-right: 16px; }
  .co-methods { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .co-grid-2, .co-amount-grid.has-credit, .co-installments { grid-template-columns: 1fr; }
  .co-metrics { grid-template-columns: 1fr; }
  .co-metrics > div + div { border-left: none; border-top: 1px solid #eef1f5; }
  .co-heading-row { flex-direction: column; align-items: flex-start; }
  /* Os 3 botões numa linha: Voltar só com ícone, "Retorno" curto e o principal ocupa o resto. */
  .co-step-label { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .co-footer { padding-bottom: calc(14px + env(safe-area-inset-bottom)); }
  .co-footer-row { flex-wrap: nowrap; }
  .co-footer-row .co-btn { height: 44px; }
  .co-footer-row .co-btn-muted { width: 44px; padding: 0; flex-shrink: 0; }
  .co-btn-label, .co-label-long, .co-step-desc { display: none; }
  .co-label-short { display: inline; }
  .co-spacer { display: none; }
  .co-footer-row .co-btn-primary { flex: 1; min-width: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .co-section, .co-alert, .co-spin { animation: none; }
  .co-step-bar, .co-method, .co-btn, .co-summary-chevron { transition: none; }
}
</style>

