<script setup>
import { ref, computed, nextTick, watch } from 'vue'
import { addMonths } from 'date-fns'
// Novo visual e erros no lugar certo: docs/atendimento.md#checkout
import { useMoneyMask } from '@/composables/useMoneyMask'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDateField from '@/components/global/AppDateField.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import MoneyLines from '@/components/global/MoneyLines.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import SwitchRow from '@/components/global/SwitchRow.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { formatDay, installmentText, paymentMethodLabel } from '@/utils/budgets'
import StyledSelect from '@/components/global/StyledSelect.vue'
import { returnOptions } from '@/utils/appointmentReturn'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import { formatCurrency as formatMoney } from '@/utils/format'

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
  // Formas combinadas no orçamento importado (budgets.paymentMethods). São sugestão: nada entra como recebido sozinho.
  agreedPayments: { type: Array, default: () => [] },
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
// Retorno recomendado (appointment.returnInDays). Vai fora do corpo do checkout.
const returnInDays = ref(0)
const currentPayment = ref({
  method: 'DINHEIRO',
  amount: 0,
  installments: 1,
})

const paymentMethodOptions = [
  { label: 'Dinheiro', value: 'DINHEIRO' },
  { label: 'Pix', value: 'PIX' },
  { label: 'Cartão de crédito', short: 'Crédito', value: 'CARTAO_CREDITO' },
  { label: 'Cartão de débito', short: 'Débito', value: 'CARTAO_DEBITO' },
  { label: 'Boleto', value: 'BOLETO' },
  { label: 'Transferência', value: 'TRANSFERENCIA' },
  { label: 'Outra forma', short: 'Outra', value: 'OUTRO' },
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

// Sem nada a cobrar, o atendimento é finalizado na primeira etapa.
const hasCharge = computed(() => totalAmount.value > 0)
const checkoutSteps = computed(() => (hasCharge.value ? [
  { id: 1, label: 'Resumo', description: `${props.procedures.length} procedimento${props.procedures.length === 1 ? '' : 's'}` },
  { id: 2, label: 'Recebimento', description: `${formatCurrency(totalPaid.value)} recebido` },
  { id: 3, label: 'Saldo pendente', description: hasPendingBalance.value ? `${formatCurrency(remainingAmount.value)} a receber` : 'Quitado' },
] : [{ id: 1, label: 'Resumo' }]))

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

    // Sempre a partir do dia original: 31/01, 28/02, 31/03 (o mês curto usa o último dia).
    const due = addMonths(firstDueDate, index)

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

/** Preenche o lançamento com o combinado e leva até ele. Quem recebe confere e adiciona. */
const paymentPanel = ref(null)
function useAgreed(agreed) {
  const amount = Math.min(agreed.amountCents > 0 ? agreed.amountCents / 100 : remainingAmount.value, remainingAmount.value)
  paidNow.value = true
  currentPayment.value = { method: agreed.method, amount, installments: agreed.method === 'CARTAO_CREDITO' ? agreed.installments || 1 : 1 }
  displayAmount.value = formatValueForDisplay(amount)
  const isCalm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  nextTick(() => paymentPanel.value?.$el.scrollIntoView?.({ block: 'start', behavior: isCalm ? 'auto' : 'smooth' }))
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

function handleSubmit() {
  if (props.isLoading) return
  if (!isValid.value) {
    showValidation.value = true
    if (validationIssues.value.payments) activeStep.value = 2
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
  }, { returnInDays: returnInDays.value })
}

// Sem financeiro.valores: todo valor vira "*"; custo e lucro nem existem no DOM.
const { maskMoney, canSeeValues } = useMoneyMask()
const formatCurrency = (value) => maskMoney(value, formatMoney)
const procedureDetail = (proc) => [
  Number(proc.quantity) > 1 ? `Quantidade ${Number(proc.quantity).toLocaleString('pt-BR')}` : '',
  proc.originalValue > proc.finalValue ? `de ${formatCurrency(proc.originalValue)}${proc.discountPercentage > 0 ? `, ${Number(proc.discountPercentage).toLocaleString('pt-BR')}% de desconto` : ''}` : '',
].filter(Boolean).join(', ')
const totals = computed(() => [
  ...(totalDiscount.value > 0 ? [
    { key: 'subtotal', label: 'Subtotal', value: formatCurrency(totalOriginalAmount.value) },
    { key: 'discount', label: 'Desconto', value: formatCurrency(totalDiscount.value), isLess: true },
  ] : []),
  { key: 'total', label: 'Total', value: formatCurrency(totalAmount.value), isTotal: true },
])
const balance = computed(() => [
  { key: 'total', label: 'Total do atendimento', value: formatCurrency(totalAmount.value) },
  { key: 'paid', label: 'Recebido agora', value: formatCurrency(totalPaid.value) },
  { key: 'left', label: 'Falta receber', value: formatCurrency(remainingAmount.value), isTotal: true },
])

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

/** Escreve no campo já com a máscara. Só ao digitar: entrar e sair do campo não muda o valor. */
function typeAmount(event) {
  handleAmountInput(event)
  if (event.target.value !== displayAmount.value) event.target.value = displayAmount.value
}

function toDateInput(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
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
  <!-- Cabeçalho, etapas e rodapé vêm do padrão: docs/sidebar-etapas.md -->
  <StepDrawer
    v-model:step="activeStep"
    title="Finalizar atendimento"
    :subtitle="`${patientName} · ${appointmentDate} às ${appointmentTime}`"
    :steps="checkoutSteps"
    finish-label="Finalizar"
    :loading="isLoading"
    :error="submitError"
    @finish="handleSubmit"
    @close="$emit('close')"
  >
    <template #aside>
      <span>Total</span>
      <strong>{{ formatCurrency(totalAmount) }}</strong>
    </template>

    <template #footer-middle>
      <StepDrawerAction :icon="stepIcon('calendar')" label="Agendar retorno" short-label="Retorno" :disabled="isLoading" @click="emit('schedule-return', returnInDays)" />
    </template>

    <!-- 1. Resumo -->
    <template v-if="activeStep === 1">
      <PatientPanel title="O que foi feito" flush>
        <ul v-if="proceduresWithCosts.length">
          <li v-for="(proc, index) in proceduresWithCosts" :key="proc._id || index">
            <span class="words"><strong>{{ proc.name }}</strong><small v-if="procedureDetail(proc)">{{ procedureDetail(proc) }}</small></span>
            <b>{{ formatCurrency(proc.finalValue) }}</b>
          </li>
        </ul>
        <p v-else class="empty">Nenhum procedimento lançado. Dá para finalizar sem cobrar.</p>
        <MoneyLines v-if="hasCharge" class="line" :rows="totals" />
      </PatientPanel>

      <PatientPanel v-if="canSeeValues() && proceduresWithCosts.length" title="Custo e lucro" hint="só quem vê valores" flush>
        <MoneyLines :rows="[{ key: 'cost', label: 'Custo estimado', value: formatCurrency(totalCost) }, { key: 'profit', label: 'Lucro estimado', value: formatCurrency(grossProfit) }]" />
        <details class="line">
          <summary>Ajustar custos deste atendimento<AnimatedIcon name="next" :size="16" /></summary>
          <div v-for="(proc, index) in proceduresWithCosts" :key="`cost-${proc._id || index}`" class="cost line">
            <p><strong>{{ proc.name }}</strong><small :class="{ 'is-bad': proc.grossProfitCents < 0 }">Lucro {{ formatCurrency(proc.grossProfitCents / 100) }} ({{ proc.marginPercent }}%)</small></p>
            <div class="fields">
              <div class="field">
                <span class="field-label">Custo do procedimento</span>
                <CurrencyInput :model-value="getCostAdjustment(proc, index).procedureCostValue" :aria-label="`Custo de ${proc.name}`" @update:model-value="updateCostAdjustment(proc, index, 'procedureCostValue', $event)" />
              </div>
              <div class="field">
                <span class="field-label">Comissão</span>
                <CurrencyInput :model-value="getCostAdjustment(proc, index).professionalCostValue" :aria-label="`Comissão de ${proc.name}`" @update:model-value="updateCostAdjustment(proc, index, 'professionalCostValue', $event)" />
              </div>
              <!-- onInput: sair do campo sem escrever não pode marcar o custo como ajustado. -->
              <FormInput
                class="wide"
                label="Motivo do ajuste (opcional)"
                :model-value="getCostAdjustment(proc, index).costOverrideReason"
                :input-attrs="{ maxlength: 300, onInput: (event) => updateCostAdjustment(proc, index, 'costOverrideReason', event.target.value) }"
              />
            </div>
          </div>
        </details>
      </PatientPanel>
    </template>

    <!-- 2. Recebimento -->
    <template v-if="activeStep === 2">
      <PatientPanel title="Conta" flush><MoneyLines :rows="balance" /></PatientPanel>

      <PatientPanel v-if="agreedPayments.length && canSeeValues()" title="Combinado no orçamento" flush>
        <ul>
          <li v-for="(agreed, index) in agreedPayments" :key="index">
            <span class="words">
              <strong>{{ agreed.isDownPayment ? 'Entrada: ' : '' }}{{ paymentMethodLabel(agreed.method) }}</strong>
              <small>{{ [installmentText(agreed, formatCurrency), agreed.dueDate && `vence em ${formatDay(agreed.dueDate)}`, agreed.description].filter(Boolean).join(', ') }}</small>
            </span>
            <b v-if="agreed.amountCents > 0">{{ formatCurrency(agreed.amountCents / 100) }}</b>
            <AppButton v-if="hasPendingBalance" variant="outline" size="sm" @click="useAgreed(agreed)">Usar</AppButton>
          </li>
        </ul>
      </PatientPanel>

      <PatientPanel ref="paymentPanel" title="Pagamento" flush>
        <SwitchRow v-model="paidNow" label="Receber agora" :detail="paidNow ? '' : 'O total fica em A receber'" />
        <div v-if="paidNow && hasPendingBalance" class="payment line">
          <div class="chips" role="radiogroup" aria-label="Forma de pagamento">
            <button
              v-for="option in paymentMethodOptions"
              :key="option.value"
              type="button"
              role="radio"
              :aria-checked="currentPayment.method === option.value"
              @click="currentPayment.method = option.value"
            >{{ option.short || option.label }}</button>
          </div>
          <div class="fields">
            <FormInput
              label="Valor recebido (R$)"
              :model-value="displayAmount"
              placeholder="0,00"
              :input-attrs="{ id: 'checkout-amount', inputmode: 'decimal', 'aria-label': 'Valor recebido', onInput: typeAmount, onFocus: handleAmountFocus, onBlur: handleAmountBlur }"
            />
            <StyledSelect v-if="currentPayment.method === 'CARTAO_CREDITO'" v-model="currentPayment.installments" label="Parcelas no cartão" :options="cardInstallmentOptions" />
          </div>
          <div class="chips">
            <button type="button" @click="fillRemainingAmount">Tudo, {{ formatCurrency(remainingAmount) }}</button>
            <button type="button" @click="fillHalfRemainingAmount">Metade, {{ formatCurrency(remainingAmount / 2) }}</button>
          </div>
          <AppButton variant="outline" size="lg" :disabled="currentPayment.amount <= 0" @click="confirmPayment"><AnimatedIcon name="add" :size="18" />Adicionar pagamento</AppButton>
        </div>
        <p v-else-if="paidNow" class="empty line">Tudo recebido.</p>
      </PatientPanel>

      <PatientPanel v-if="paidNow && confirmedPayments.length" title="Pagamentos recebidos" :hint="String(confirmedPayments.length)" flush>
        <ul>
          <li v-for="(payment, index) in confirmedPayments" :key="index" class="has-tool">
            <span class="words">
              <strong>{{ methodLabel(payment.method) }}</strong>
              <small><template v-if="payment.method === 'CARTAO_CREDITO' && payment.installments > 1">{{ payment.installments }}x de {{ formatCurrency(payment.amount / payment.installments) }}, </template>às {{ payment.receivedAt }}</small>
            </span>
            <b class="is-good">{{ formatCurrency(payment.amount) }}</b>
            <button type="button" class="tool" title="Remover" aria-label="Remover pagamento" @click="removeConfirmedPayment(index)"><AnimatedIcon name="trash" :size="18" /></button>
          </li>
        </ul>
      </PatientPanel>
      <p v-if="showValidation && validationIssues.payments" class="is-bad" role="alert">{{ validationIssues.payments }}</p>
    </template>

    <!-- 3. Saldo pendente -->
    <template v-if="activeStep === 3">
      <PatientPanel title="Conta" flush><MoneyLines :rows="balance" /></PatientPanel>

      <PatientPanel v-if="hasPendingBalance" title="Como vai cobrar o que falta" flush>
        <div class="fields inside">
          <StyledSelect v-model="expectedPaymentMethod" label="Forma prevista" :options="paymentMethodOptions" :error="(showValidation && validationIssues.expectedMethod) || ''" />
          <AppDateField v-model="dueDate" :label="useInstallments ? 'Primeiro vencimento' : 'Vencimento'" :error="(showValidation && validationIssues.dueDate) || ''" />
        </div>
        <SwitchRow v-model="useInstallments" class="line" label="Dividir em parcelas" detail="Uma por mês" />
        <template v-if="useInstallments">
          <div class="fields inside line"><FormInput v-model="installmentCount" type="number" label="Quantas parcelas" :input-attrs="{ id: 'checkout-installments', min: 1, max: 24, inputmode: 'numeric' }" :error="(showValidation && validationIssues.installments) || ''" /></div>
          <MoneyLines class="line" :rows="generatedInstallments.map((part, index) => ({ key: index, label: `${index + 1}ª, vence em ${formatDay(part.dueDate)}`, value: formatCurrency(part.amount) }))" />
        </template>
      </PatientPanel>
    </template>

    <PatientPanel v-if="activeStep === (hasCharge ? 3 : 1)" title="Retorno recomendado"><StyledSelect v-model="returnInDays" aria-label="Retorno recomendado" :options="returnOptions" /></PatientPanel>
  </StepDrawer>
</template>

<style scoped>
p, ul { margin: 0; padding: 0; list-style: none; }
.line { border-top: 1px solid var(--ds-border); }
li { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 56px; padding: 10px var(--ds-space-4); }
li + li { border-top: 1px solid var(--ds-border); }
.has-tool { padding-right: var(--ds-space-2); }
.words { flex: 1; display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
strong { font-weight: 500; }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
b { flex: none; font-weight: 600; font-variant-numeric: tabular-nums; }
.is-good { color: var(--ds-emerald-700); }
.is-bad { color: var(--ds-text-danger); }
.empty { padding: var(--ds-space-5) var(--ds-space-4); text-align: center; line-height: 1.5; color: var(--ds-text-muted); }

.field { display: grid; align-content: start; gap: 0.5rem; min-width: 0; }
.field-label { font-size: 0.875rem; font-weight: 500; }
.inside { padding: var(--ds-space-4); }
.payment { display: grid; gap: var(--ds-space-4); padding: var(--ds-space-4); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips button { height: var(--ds-control-height-md); padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); font: inherit; font-variant-numeric: tabular-nums; color: var(--ds-text-secondary); cursor: pointer; }
.chips button:hover { border-color: var(--ds-border-control-hover); }
.chips button[aria-checked='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.chips button:focus-visible, .tool:focus-visible, summary:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.tool { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: var(--ds-radius-control); background: none; color: var(--ds-text-muted); cursor: pointer; }
.tool:hover { background: var(--ds-surface-muted); color: var(--ds-text); }

summary { display: flex; align-items: center; justify-content: space-between; min-height: 48px; padding: 0 var(--ds-space-4); list-style: none; font-weight: 500; cursor: pointer; }
summary > :last-child { transition: transform .15s ease; }
details[open] > summary > :last-child { transform: rotate(90deg); }
.cost { display: grid; gap: var(--ds-space-3); padding: var(--ds-space-4); }
.cost p { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--ds-space-1) var(--ds-space-3); }
@media (prefers-reduced-motion: reduce) { summary > :last-child { transition: none; } }
@media (max-width: 640px) { li:not(.has-tool), .inside, .payment, .cost, summary { padding-inline: var(--ds-space-3); } .has-tool { padding-left: var(--ds-space-3); } }
</style>
