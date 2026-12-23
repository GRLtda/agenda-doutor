<script setup>
/** Criar e editar orçamento. Regras e erros: docs/orcamentos.md. */
import { computed, onMounted, ref, watch } from 'vue'
import { Pencil, Plus, Save, Trash2 } from 'lucide-vue-next'
import { useToast } from 'vue-toastification'
import AppButton from '@/components/global/AppButton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import BudgetPayments from '@/components/pages/orcamentos/BudgetPayments.vue'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { useBudgetsStore } from '@/stores/budgets'
import { useProceduresStore } from '@/stores/procedures'
import { paymentDifference, paymentErrors, paymentPayload, toCents } from '@/utils/budgets'
import { formatCatalogPrice, procedureLabel } from '@/utils/procedureCatalog'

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
  { label: 'Identificação', description: budgetName.value.trim() || 'Dados básicos' },
  { label: 'Procedimentos', description: `${lines.value.length} ${lines.value.length === 1 ? 'item' : 'itens'}` },
  { label: 'Pagamento', description: 'Conclusão' },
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
  if (!proceduresStore.procedures.length) await proceduresStore.fetchProcedures()
})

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
  ...(canSeeValues() ? [{ value: CUSTOM_ITEM, label: 'Item fora do catálogo' }] : []),
  ...proceduresStore.procedures.map((procedure) => ({
    value: procedure._id,
    label: `${procedureLabel(procedure)} - ${formatCatalogPrice(procedure.baseValue || procedure.pricePerUnit)}`,
  })),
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
    size="xl"
    :title="budget ? 'Editar orçamento' : 'Novo orçamento'"
    :subtitle="budget ? 'Edite as informações do orçamento.' : 'Preencha as informações para criar o orçamento.'"
    :steps="steps"
    :finish-label="budget ? 'Salvar alterações' : 'Criar orçamento'"
    :finish-icon="Save"
    :loading="isLoading"
    :error="submitError"
    error-title="Não foi possível salvar o orçamento."
    :before-next="validateStep"
    @finish="handleSubmit"
    @close="$emit('close')"
  >
    <div v-show="currentStep === 1" class="step">
      <FormInput v-model="budgetName" label="Nome do orçamento" placeholder="Ex.: Tratamento facial completo" required :input-attrs="{ maxlength: 200 }" :error="errors.name || ''" />
      <FormInput v-model="validUntil" type="date" label="Validade" :error="errors.validUntil || ''" />
      <AppTextarea v-model="observations" label="Observações" placeholder="Informações que devem aparecer no orçamento" :maxlength="5000" :error="errors.observations || ''" />
    </div>

    <div v-show="currentStep === 2" class="step">
      <div class="head">
        <h3>Procedimentos</h3>
        <AppButton v-if="!item" variant="ghost" size="sm" @click="openItem()"><Plus :size="16" /> Adicionar</AppButton>
      </div>

      <div v-if="item" class="item-form">
        <StyledSelect
          v-if="item.index < 0"
          :model-value="item.procedureId"
          label="Procedimento"
          :options="itemOptions"
          placeholder="Selecione"
          :error="itemError.procedureId || ''"
          @update:model-value="chooseProcedure"
        />
        <strong v-else-if="!isCustom">{{ item.name }}</strong>
        <template v-if="item.procedureId">
          <FormInput v-if="isCustom" v-model="item.name" label="Nome do item" :input-attrs="{ maxlength: 200 }" :error="itemError.name || ''" />
          <div class="row">
            <FormInput v-if="hasQuantity" v-model="item.quantity" type="number" label="Quantidade" :input-attrs="{ min: 0.1, step: 0.1, inputmode: 'decimal' }" :error="itemError.quantity || ''" />
            <div v-if="isCustom" class="field">
              <span class="field-label">Valor por unidade</span>
              <CurrencyInput v-model="item.unitPrice" aria-label="Valor por unidade" />
            </div>
            <div v-if="canSeeValues()" class="field">
              <span class="field-label">
                Desconto
                <button type="button" class="link" @click="toggleDiscountMode('item')">{{ item.discountMode === 'percentage' ? 'Usar R$' : 'Usar %' }}</button>
              </span>
              <FormInput v-if="item.discountMode === 'percentage'" v-model="item.discount" type="number" :input-attrs="{ min: 0, max: 100, step: 0.01, 'aria-label': 'Desconto em porcentagem' }" :error="itemError.discount || ''" />
              <template v-else>
                <CurrencyInput v-model="item.discount" aria-label="Desconto em reais" :class="{ 'has-error': itemError.discount }" />
                <span v-if="itemError.discount" class="error-text" role="alert">{{ itemError.discount }}</span>
              </template>
            </div>
          </div>
          <p v-if="canSeeValues()" class="preview">Valor final: <strong>{{ formatCurrency(itemFinal) }}</strong></p>
        </template>
        <div class="item-actions">
          <AppButton variant="default" size="sm" @click="item = null">Cancelar</AppButton>
          <AppButton variant="primary" size="sm" @click="saveItem">{{ item.index >= 0 ? 'Salvar item' : 'Adicionar item' }}</AppButton>
        </div>
      </div>

      <ul v-if="lines.length" class="lines">
        <li v-for="(line, index) in lines" :key="line._id || index">
          <div class="line-info">
            <span class="line-name">{{ line.name }}</span>
            <span class="line-meta">
              <template v-if="line.quantity > 1">{{ line.quantity }}x</template>
              <template v-if="canSeeValues() && line.discountPercentage > 0"> -{{ line.discountPercentage }}%</template>
            </span>
            <span v-if="lineError(index)" class="error-text" role="alert">{{ lineError(index) }}</span>
          </div>
          <div class="line-values">
            <span v-if="canSeeValues() && line.originalValue > line.finalValue" class="strike">{{ formatCurrency(line.originalValue) }}</span>
            <strong>{{ formatCurrency(line.finalValue) }}</strong>
            <button v-if="canSeeValues()" type="button" class="icon-btn" :aria-label="`Editar ${line.name}`" @click="openItem(index)"><Pencil :size="14" /></button>
            <button type="button" class="icon-btn is-danger" :aria-label="`Remover ${line.name}`" @click="removeLine(index)"><Trash2 :size="14" /></button>
          </div>
        </li>
      </ul>
      <p v-else-if="!item" class="empty">Nenhum procedimento adicionado.</p>
      <p v-if="errors.procedures" class="error-text" role="alert">{{ errors.procedures }}</p>
    </div>

    <div v-show="currentStep === 3" class="step">
      <template v-if="canSeeValues()">
        <div class="field discount">
          <span class="field-label">
            Desconto no total
            <button type="button" class="link" @click="toggleDiscountMode('total')">{{ discountMode === 'percentage' ? 'Usar R$' : 'Usar %' }}</button>
          </span>
          <FormInput v-if="discountMode === 'percentage'" v-model="globalDiscount" type="number" :input-attrs="{ min: 0, max: 100, step: 0.01, 'aria-label': 'Desconto no total em porcentagem' }" :error="discountError" />
          <template v-else>
            <CurrencyInput :model-value="Number(globalDiscount) || 0" aria-label="Desconto no total em reais" :class="{ 'has-error': discountError }" @update:model-value="globalDiscount = $event" />
            <span v-if="discountError" class="error-text" role="alert">{{ discountError }}</span>
          </template>
          <span class="hint">Aplicado depois dos descontos de cada procedimento.</span>
        </div>
        <BudgetPayments v-model="payments" :total="totalFinal" :errors="paymentFieldErrors" :error="errors.paymentMethods || ''" />
      </template>
      <p v-else class="empty">Descontos e formas de pagamento são definidos por quem tem permissão para ver valores.</p>
    </div>

    <dl v-if="currentStep > 1 && lines.length" class="totals">
      <dt>Subtotal</dt><dd>{{ formatCurrency(totalOriginal) }}</dd>
      <template v-if="canSeeValues() && totalDiscount > 0"><dt>Desconto</dt><dd class="discount-value">-{{ formatCurrency(totalDiscount) }}</dd></template>
      <dt class="final">Total</dt><dd class="final">{{ formatCurrency(totalFinal) }}</dd>
    </dl>
  </StepDrawer>
</template>

<style scoped>
.step { display: flex; flex-direction: column; gap: 1.25rem; }
.step :deep(.form-group) { margin-bottom: 0; }
.head, .line-values, .item-actions { display: flex; align-items: center; gap: 0.5rem; }
.head { justify-content: space-between; }
h3 { margin: 0; font-size: 0.875rem; font-weight: 600; color: var(--ds-slate-700); }
.item-form { display: flex; flex-direction: column; gap: 1rem; padding: 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; background: var(--ds-slate-50); }
.item-actions { justify-content: flex-end; }
.row { display: flex; gap: 0.75rem; align-items: flex-start; }
.row > * { flex: 1; min-width: 0; }
.field { display: flex; flex-direction: column; gap: 0.5rem; }
.field-label { display: flex; justify-content: space-between; font-size: 0.875rem; font-weight: 500; color: var(--ds-slate-700); }
.link { border: 0; padding: 0; background: none; color: var(--azul-principal); font: inherit; font-size: 0.8125rem; cursor: pointer; }
.link:hover { text-decoration: underline; }
.hint, .line-meta { font-size: 0.8125rem; color: var(--ds-slate-500); }
.preview { margin: 0; font-size: 0.875rem; color: var(--ds-slate-700); }
.lines { display: flex; flex-direction: column; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
.lines li { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.75rem 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; background: var(--ds-slate-50); }
.line-info { display: flex; flex-direction: column; min-width: 0; }
.line-name { font-weight: 600; color: var(--ds-slate-900); overflow-wrap: anywhere; }
.strike { font-size: 0.8125rem; color: var(--ds-slate-500); text-decoration: line-through; }
.icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 0; border-radius: 0.5rem; background: none; color: var(--ds-slate-500); cursor: pointer; }
.icon-btn:hover { background: var(--ds-slate-100); color: var(--ds-slate-900); }
.icon-btn.is-danger:hover { background: var(--ds-red-50); color: var(--ds-red-600); }
.icon-btn:focus-visible, .link:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.empty { margin: 0; padding: 1rem; text-align: center; font-size: 0.875rem; color: var(--ds-slate-500); background: var(--ds-slate-50); border: 1px dashed var(--ds-slate-300); border-radius: 0.75rem; }
.error-text { margin: 0; font-size: 0.8125rem; color: var(--ds-red-600); }
.totals { display: grid; grid-template-columns: 1fr auto; gap: 0.5rem 1rem; margin: 1.25rem 0 0; padding: 1rem 1.25rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; font-size: 0.9375rem; color: var(--ds-slate-500); }
.totals dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
.discount-value { color: var(--ds-red-600); }
.final { font-weight: 700; font-size: 1.125rem; color: var(--ds-slate-900); }
@media (max-width: 600px) { .row { flex-direction: column; align-items: stretch; } }
</style>
