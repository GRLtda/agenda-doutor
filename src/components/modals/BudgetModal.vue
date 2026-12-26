<script setup>
/** Criar e editar orçamento. Regras e erros: docs/orcamentos.md. */
import { computed, onMounted, ref, watch } from 'vue'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDateField from '@/components/global/AppDateField.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import MoneyLines from '@/components/global/MoneyLines.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import BudgetPayments from '@/components/pages/orcamentos/BudgetPayments.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import DiscountMode from './DiscountMode.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { useBudgetsStore } from '@/stores/budgets'
import { useProceduresStore } from '@/stores/procedures'
import { paymentDifference, paymentErrors, paymentPayload, toCents } from '@/utils/budgets'
import { formatCatalogPrice } from '@/utils/procedureCatalog'

const props = defineProps({
  patientId: { type: String, required: true },
  budget: { type: Object, default: null },
})
const emit = defineEmits(['close', 'saved'])

const CUSTOM_ITEM = 'custom'
const proceduresStore = useProceduresStore()
const budgetsStore = useBudgetsStore()
const toast = useToast()
// Sem financeiro.valores os valores viram "*" e os campos de valor não existem. A API também não os envia nem aceita.
const { maskMoney, canSeeValues } = useMoneyMask()
const plainMoney = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0)
const formatCurrency = (value) => maskMoney(value, plainMoney)

const isLoading = ref(false)
const currentStep = ref(1)
const budgetName = ref('')
const validUntil = ref('')
const observations = ref('')
const lines = ref([])
const payments = ref([])
const discountMode = ref('fixed')
const globalDiscount = ref(0)
const submitError = ref('')
// Erros da tela e da API, pelo caminho do campo ("name", "paymentMethods.0.amountCents").
const errors = ref({})

const steps = computed(() => [
  { label: 'Orçamento', description: budgetName.value.trim() || 'Nome e validade' },
  { label: 'Procedimentos', description: `${lines.value.length} ${lines.value.length === 1 ? 'item' : 'itens'}` },
  { label: 'Pagamento', description: canSeeValues() && lines.value.length ? formatCurrency(totalFinal.value) : 'Como vai pagar' },
])

const localDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

onMounted(async () => {
  const { budget } = props
  if (budget) {
    budgetName.value = budget.name || ''
    lines.value = (budget.procedures || []).map((line) => ({ ...line }))
    payments.value = (budget.paymentMethods || []).map((payment) => ({ ...payment }))
    observations.value = budget.observations || ''
    validUntil.value = String(budget.validUntil || '').slice(0, 10)
    discountMode.value = budget.globalDiscountPercentage > 0 ? 'percentage' : 'fixed'
    globalDiscount.value = budget.globalDiscountPercentage || budget.globalDiscountValue || 0
  } else {
    const date = new Date()
    date.setMonth(date.getMonth() + 1)
    validUntil.value = localDay(date)
  }
  if (!proceduresStore.procedures.length) loadProcedures()
})
const isLoadingProcedures = ref(false)
const proceduresFailure = ref('')
async function loadProcedures() {
  isLoadingProcedures.value = true
  const result = await proceduresStore.fetchProcedures()
  isLoadingProcedures.value = false
  proceduresFailure.value = result?.success === false ? 'Os procedimentos não carregaram. Confira a internet e tente de novo.' : ''
}

// ---------- Totais ----------
const sumOf = (field) => lines.value.reduce((sum, line) => sum + (Number(line[field]) || 0), 0)
const totalOriginal = computed(() => sumOf('originalValue'))
const linesTotal = computed(() => sumOf('finalValue'))
const globalDiscountAmount = computed(() => Math.min(linesTotal.value, discountMode.value === 'percentage'
  ? linesTotal.value * (Number(globalDiscount.value) || 0) / 100
  : Number(globalDiscount.value) || 0))
const totalFinal = computed(() => Math.max(0, linesTotal.value - globalDiscountAmount.value))
const totalDiscount = computed(() => Math.max(0, totalOriginal.value - totalFinal.value))

// ---------- Item ----------
const item = ref(null) // formulário aberto: { index, procedureId, name, unitPrice, quantity, unitType, discountMode, discount }
const itemError = ref({})
const itemOptions = computed(() => [
  ...(canSeeValues() ? [{ value: CUSTOM_ITEM, label: 'Item fora do catálogo', detail: 'Você escreve o nome e o valor' }] : []),
  ...proceduresStore.procedures.map((procedure) => ({
    value: procedure._id,
    label: procedure.name,
    detail: procedure.category,
    price: formatCatalogPrice(procedure.baseValue || procedure.pricePerUnit),
  })),
])
const UNIT_LABELS = { UNIT: 'U', ML: 'mL' }
const lineDetail = ({ quantity, unitType, discountPercentage, discountValue }) => [
  quantity > 1 || UNIT_LABELS[unitType] ? `${Number(quantity).toLocaleString('pt-BR')} ${UNIT_LABELS[unitType] || 'un'}` : '',
  canSeeValues() && discountPercentage > 0 ? `${Number(discountPercentage).toLocaleString('pt-BR')}% de desconto` : '',
  canSeeValues() && discountValue > 0 ? `${formatCurrency(discountValue)} de desconto` : '',
].filter(Boolean).join(', ')
const totals = computed(() => [
  { key: 'subtotal', label: 'Subtotal', value: formatCurrency(totalOriginal.value) },
  ...(canSeeValues() && totalDiscount.value > 0 ? [{ key: 'desconto', label: 'Desconto', value: formatCurrency(totalDiscount.value), isLess: true }] : []),
  { key: 'total', label: 'Total', value: formatCurrency(totalFinal.value), isTotal: true },
])
const isCustom = computed(() => item.value?.procedureId === CUSTOM_ITEM)
const hasQuantity = computed(() => isCustom.value || ['UNIT', 'ML'].includes(item.value?.unitType))
const itemOriginal = computed(() => (Number(item.value?.unitPrice) || 0) * (Number(item.value?.quantity) || 0))
const itemFinal = computed(() => {
  const discount = Number(item.value?.discount) || 0
  return Math.max(0, item.value?.discountMode === 'percentage' ? itemOriginal.value * (1 - discount / 100) : itemOriginal.value - discount)
})

function openItem(index = -1) {
  itemError.value = {}
  const line = lines.value[index]
  const quantity = line?.quantity || 1
  item.value = {
    index,
    procedureId: line ? line.procedureId || CUSTOM_ITEM : '',
    name: line?.name || '',
    quantity,
    unitPrice: line ? (line.originalValue || 0) / quantity : 0,
    unitType: line?.unitType || 'FIXED',
    discountMode: line?.discountValue > 0 && !(line.discountPercentage > 0) ? 'fixed' : 'percentage',
    discount: line?.discountPercentage || line?.discountValue || 0,
  }
}

function chooseProcedure(id) {
  const procedure = proceduresStore.procedures.find((candidate) => candidate._id === id)
  itemError.value = {}
  Object.assign(item.value, {
    procedureId: id,
    name: procedure?.name || '',
    unitPrice: procedure ? procedure.baseValue || procedure.pricePerUnit || 0 : 0,
    unitType: procedure?.pricingType || 'FIXED',
    quantity: 1,
    discount: 0,
  })
}

function saveItem() {
  const form = item.value
  const found = {}
  if (!form.procedureId) found.procedureId = 'Escolha um procedimento.'
  if (isCustom.value && !form.name.trim()) found.name = 'Dê um nome ao item.'
  if (!(Number(form.quantity) >= 0.1)) found.quantity = 'A quantidade precisa ser maior que zero.'
  const discount = Number(form.discount) || 0
  if (discount < 0) found.discount = 'O desconto não pode ser negativo.'
  else if (form.discountMode === 'percentage' && discount > 100) found.discount = 'O desconto vai de 0 a 100%.'
  else if (form.discountMode === 'fixed' && discount > itemOriginal.value) found.discount = 'O desconto passa do valor do item.'
  itemError.value = found
  if (Object.keys(found).length) return

  const line = {
    ...(lines.value[form.index] || {}),
    procedureId: isCustom.value ? undefined : form.procedureId,
    name: form.name.trim(),
    quantity: Number(form.quantity),
    unitType: form.unitType,
    originalValue: itemOriginal.value,
    finalValue: itemFinal.value,
    discountPercentage: form.discountMode === 'percentage' ? discount : 0,
    discountValue: form.discountMode === 'fixed' ? discount : 0,
  }
  if (form.index >= 0) lines.value.splice(form.index, 1, line)
  else lines.value.push(line)
  item.value = null
  clearErrors('procedures')
}

function removeLine(index) {
  lines.value.splice(index, 1)
  item.value = null
  clearErrors('procedures')
}

const lineError = (index) => Object.entries(errors.value).find(([key]) => key === `procedures.${index}` || key.startsWith(`procedures.${index}.`))?.[1]

// ---------- Erros ----------
function clearErrors(prefix) {
  errors.value = Object.fromEntries(Object.entries(errors.value).filter(([key]) => key !== prefix && !key.startsWith(`${prefix}.`)))
}
watch(budgetName, () => clearErrors('name'))
watch(validUntil, () => clearErrors('validUntil'))
watch(observations, () => clearErrors('observations'))
watch([payments, totalFinal], () => clearErrors('paymentMethods'))
watch([globalDiscount, discountMode], () => ['globalDiscountValue', 'globalDiscountPercentage'].forEach(clearErrors))

const paymentFieldErrors = computed(() => {
  const grouped = {}
  for (const [key, message] of Object.entries(errors.value)) {
    const [, index, field] = key.match(/^paymentMethods\.(\d+)\.(\w+)$/) || []
    if (field) grouped[index] = { ...grouped[index], [field]: message }
  }
  return grouped
})
const discountError = computed(() => errors.value.globalDiscountValue || errors.value.globalDiscountPercentage || '')

const stepOf = (key) => {
  if (['name', 'validUntil', 'observations'].includes(key)) return 1
  return key.startsWith('procedures') ? 2 : 3
}

function validateStep(step) {
  const found = {}
  if (step === 1 && !budgetName.value.trim()) found.name = 'Dê um nome ao orçamento.'
  if (step === 2 && !lines.value.length) found.procedures = 'Adicione pelo menos um item ao orçamento.'
  if (step === 2 && item.value) found.procedures = 'Conclua ou cancele o item que está aberto.'
  if (step === 3 && canSeeValues()) {
    const discount = Number(globalDiscount.value) || 0
    if (discount < 0 || (discountMode.value === 'percentage' && discount > 100)) found.globalDiscountPercentage = 'O desconto vai de 0 a 100%.'
    for (const [index, fields] of Object.entries(paymentErrors(payments.value))) {
      for (const [field, message] of Object.entries(fields)) found[`paymentMethods.${index}.${field}`] = message
    }
    const difference = paymentDifference(payments.value, toCents(totalFinal.value))
    if (!Object.keys(found).length && difference) {
      found.paymentMethods = difference > 0
        ? `Falta distribuir ${plainMoney(difference / 100)} entre as formas de pagamento.`
        : `As formas de pagamento passam ${plainMoney(-difference / 100)} do total do orçamento.`
    }
  }
  errors.value = found
  return Object.keys(found).length === 0
}

// ---------- Envio ----------
const VALUE_FIELDS = ['originalValue', 'finalValue', 'discountValue', 'discountPercentage']
const linePayload = (line) => {
  if (canSeeValues()) return line
  return Object.fromEntries(Object.entries(line).filter(([key]) => !VALUE_FIELDS.includes(key)))
}

async function handleSubmit() {
  for (const step of [1, 2, 3]) {
    if (!validateStep(step)) {
      currentStep.value = step
      return
    }
  }
  isLoading.value = true
  submitError.value = ''
  const payload = {
    patientId: props.patientId,
    name: budgetName.value.trim(),
    procedures: lines.value.map(linePayload),
    observations: observations.value,
    validUntil: validUntil.value || null,
    ...(canSeeValues() ? {
      paymentMethods: payments.value.map(paymentPayload),
      globalDiscountPercentage: discountMode.value === 'percentage' ? Number(globalDiscount.value) || 0 : 0,
      globalDiscountValue: discountMode.value === 'fixed' ? Number(globalDiscount.value) || 0 : 0,
    } : {}),
  }
  const wasApproved = props.budget?.status === 'APPROVED'
  const result = props.budget?._id
    ? await budgetsStore.updateBudget(props.budget._id, payload)
    : await budgetsStore.createBudget(payload)
  isLoading.value = false

  if (result.success) {
    if (wasApproved && result.data?.status === 'DRAFT') toast.info('O valor mudou, então o orçamento voltou para rascunho e precisa ser aprovado de novo.')
    else toast.success(props.budget ? 'Orçamento atualizado!' : 'Orçamento criado!')
    emit('saved', result.data)
    emit('close')
    return
  }
  // Erro de campo volta para o campo; o resto fica no painel.
  const fields = Object.entries(result.fields || {})
  if (fields.length) {
    errors.value = Object.fromEntries(fields)
    currentStep.value = Math.min(...fields.map(([key]) => stepOf(key)))
  } else {
    submitError.value = result.error
  }
}

function toggleDiscountMode(target) {
  if (target === 'item') Object.assign(item.value, { discountMode: item.value.discountMode === 'percentage' ? 'fixed' : 'percentage', discount: 0 })
  else {
    discountMode.value = discountMode.value === 'percentage' ? 'fixed' : 'percentage'
    globalDiscount.value = 0
  }
}
</script>

<template>
  <!-- Cabeçalho, etapas e rodapé vêm do padrão: docs/sidebar-etapas.md -->
  <StepDrawer
    v-model:step="currentStep"
    size="wide"
    :title="budget ? 'Editar orçamento' : 'Novo orçamento'"
    :subtitle="budget ? budget.name : 'Escolha os procedimentos e como vai ser pago.'"
    :steps="steps"
    :finish-label="budget ? 'Salvar alterações' : 'Criar orçamento'"
    :finish-icon="stepIcon('save')"
    :loading="isLoading"
    :error="submitError"
    error-title="Não foi possível salvar o orçamento."
    :before-next="validateStep"
    @finish="handleSubmit"
    @close="$emit('close')"
  >
    <PatientPanel v-show="currentStep === 1" title="Dados do orçamento">
      <div class="fields">
        <FormInput v-model="budgetName" label="Nome" placeholder="Ex.: Tratamento facial completo" required :input-attrs="{ maxlength: 200 }" :error="errors.name || ''" />
        <AppDateField v-model="validUntil" label="Vale até" :error="errors.validUntil || ''" />
        <AppTextarea v-model="observations" class="wide" label="Observações" placeholder="O que deve aparecer no orçamento" :rows="3" :maxlength="5000" :error="errors.observations || ''" />
      </div>
    </PatientPanel>

    <div v-show="currentStep === 2" class="step">
      <PatientPanel v-if="item" :title="item.index >= 0 ? 'Editar item' : 'Novo item'" flush>
        <template #actions><AppButton v-if="item.procedureId && item.index < 0" variant="outline" size="sm" @click="chooseProcedure('')">Trocar procedimento</AppButton></template>
        <ChoiceList
          v-if="!item.procedureId"
          class="catalog"
          :model-value="item.procedureId"
          :options="itemOptions"
          label="Procedimento"
          placeholder="Buscar procedimento"
          :loading="isLoadingProcedures"
          :failure="proceduresFailure"
          empty="Nenhum procedimento cadastrado."
          :error="itemError.procedureId || ''"
          @update:model-value="chooseProcedure"
          @retry="loadProcedures"
        >
          <template #after="{ option }"><span v-if="option.price" class="price">{{ option.price }}</span></template>
        </ChoiceList>
        <div v-else class="item-form">
          <FormInput v-if="isCustom" v-model="item.name" label="Nome do item" :input-attrs="{ maxlength: 200 }" :error="itemError.name || ''" />
          <strong v-else>{{ item.name }}</strong>
          <div class="fields">
            <FormInput v-if="hasQuantity" v-model="item.quantity" type="number" :label="UNIT_LABELS[item.unitType] ? `Quantidade (${UNIT_LABELS[item.unitType]})` : 'Quantidade'" :input-attrs="{ min: 0.1, step: 0.1, inputmode: 'decimal' }" :error="itemError.quantity || ''" />
            <div v-if="isCustom" class="field">
              <span class="field-label">Valor por unidade</span>
              <CurrencyInput v-model="item.unitPrice" aria-label="Valor por unidade" />
            </div>
            <div v-if="canSeeValues()" class="field">
              <span class="field-label">Desconto</span>
              <div class="discount">
                <DiscountMode :percent="item.discountMode === 'percentage'" @change="toggleDiscountMode('item')" />
                <FormInput v-if="item.discountMode === 'percentage'" v-model="item.discount" type="number" :input-attrs="{ min: 0, max: 100, step: 0.01, 'aria-label': 'Desconto em porcentagem' }" :error="itemError.discount || ''" />
                <CurrencyInput v-else v-model="item.discount" aria-label="Desconto em reais" :class="{ 'has-error': itemError.discount }" />
              </div>
              <span v-if="item.discountMode !== 'percentage' && itemError.discount" class="error-text" role="alert">{{ itemError.discount }}</span>
            </div>
          </div>
        </div>
        <footer class="item-actions">
          <p v-if="canSeeValues() && item.procedureId">Fica em <strong>{{ formatCurrency(itemFinal) }}</strong></p>
          <AppButton variant="outline" size="sm" @click="item = null">Cancelar</AppButton>
          <AppButton v-if="item.procedureId" variant="primary" size="sm" @click="saveItem">{{ item.index >= 0 ? 'Salvar item' : 'Adicionar item' }}</AppButton>
        </footer>
      </PatientPanel>

      <PatientPanel v-if="lines.length || !item" title="Itens" flush>
        <template #actions><AppButton v-if="!item && lines.length" variant="outline" size="sm" @click="openItem()"><AnimatedIcon name="add" :size="16" />Adicionar</AppButton></template>
        <ul v-if="lines.length">
          <li v-for="(line, index) in lines" :key="line._id || index">
            <div class="line-info">
              <strong>{{ line.name }}</strong>
              <small v-if="lineDetail(line)">{{ lineDetail(line) }}</small>
              <span v-if="lineError(index)" class="error-text" role="alert">{{ lineError(index) }}</span>
            </div>
            <span class="price">{{ formatCurrency(line.finalValue) }}</span>
            <span class="tools">
              <button v-if="canSeeValues()" type="button" :aria-label="`Editar ${line.name}`" title="Editar" @click="openItem(index)"><AnimatedIcon name="edit" :size="18" /></button>
              <button type="button" :aria-label="`Remover ${line.name}`" title="Remover" @click="removeLine(index)"><AnimatedIcon name="trash" :size="18" /></button>
            </span>
          </li>
        </ul>
        <div v-else class="empty">
          <p>Comece pelo primeiro procedimento.</p>
          <AppButton variant="outline" @click="openItem()"><AnimatedIcon name="add" :size="16" />Adicionar</AppButton>
        </div>
      </PatientPanel>
      <p v-if="errors.procedures" class="error-text" role="alert">{{ errors.procedures }}</p>
    </div>

    <div v-show="currentStep === 3" class="step">
      <template v-if="canSeeValues()">
        <PatientPanel title="Desconto no total" hint="depois do desconto de cada item">
          <div class="discount">
            <DiscountMode :percent="discountMode === 'percentage'" @change="toggleDiscountMode('total')" />
            <FormInput v-if="discountMode === 'percentage'" v-model="globalDiscount" type="number" :input-attrs="{ min: 0, max: 100, step: 0.01, 'aria-label': 'Desconto no total em porcentagem' }" :error="discountError" />
            <CurrencyInput v-else :model-value="Number(globalDiscount) || 0" aria-label="Desconto no total em reais" :class="{ 'has-error': discountError }" @update:model-value="globalDiscount = $event" />
          </div>
          <span v-if="discountMode !== 'percentage' && discountError" class="error-text" role="alert">{{ discountError }}</span>
        </PatientPanel>
        <BudgetPayments v-model="payments" :total="totalFinal" :errors="paymentFieldErrors" :error="errors.paymentMethods || ''" />
      </template>
      <p v-else class="empty">Desconto e pagamento ficam com quem pode ver os valores.</p>
    </div>

    <PatientPanel v-if="currentStep > 1 && lines.length" title="Total do orçamento" flush><MoneyLines :rows="totals" /></PatientPanel>
  </StepDrawer>
</template>

<style scoped>
p, ul { margin: 0; padding: 0; list-style: none; }
.step { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.catalog { --choice-height: 330px; }
.price { flex: none; font-weight: 600; font-variant-numeric: tabular-nums; }
.item-form { display: grid; gap: var(--ds-space-4); padding: var(--ds-space-4); }
.item-form > strong { font-size: var(--ds-font-md); font-weight: 600; }
.item-actions { display: flex; align-items: center; justify-content: flex-end; gap: var(--ds-space-2); padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.item-actions p { flex: 1; color: var(--ds-text-muted); }
.item-actions strong { font-weight: 600; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.field { display: grid; align-content: start; gap: 0.5rem; min-width: 0; }
.field-label { font-size: 0.875rem; font-weight: 500; }
.discount { display: flex; align-items: flex-start; gap: var(--ds-space-2); }
.discount > :last-child { flex: 1; min-width: 0; }
li { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 60px; padding: 10px var(--ds-space-2) 10px var(--ds-space-4); }
li + li { border-top: 1px solid var(--ds-border); }
.line-info { flex: 1; display: grid; gap: 2px; min-width: 0; }
.line-info strong { overflow-wrap: anywhere; font-weight: 500; }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.tools { display: flex; }
.tools button { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: var(--ds-radius-control); background: none; color: var(--ds-text-muted); cursor: pointer; }
.tools button:hover { background: var(--ds-surface-muted); color: var(--ds-text); }
.tools button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.empty { display: grid; justify-items: center; gap: var(--ds-space-3); padding: var(--ds-space-8) var(--ds-space-4); text-align: center; line-height: 1.5; color: var(--ds-text-muted); }
.error-text { display: block; margin-top: 6px; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
@media (max-width: 640px) {
  li { gap: var(--ds-space-2); padding-left: var(--ds-space-3); }
  .item-form, .item-actions { padding-inline: var(--ds-space-3); }
}
</style>
