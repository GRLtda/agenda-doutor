<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import {
  Save,
  Plus,
  Trash2,
  CreditCard,
  FileText,
  Calendar,
} from 'lucide-vue-next'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { formatCatalogPrice, procedureLabel } from '@/utils/procedureCatalog'
import AppButton from '@/components/global/AppButton.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import FormInput from '@/components/global/FormInput.vue'
import { useProceduresStore } from '@/stores/procedures'
import { useBudgetsStore } from '@/stores/budgets'
import { useToast } from 'vue-toastification'

const props = defineProps({
  patientId: {
    type: String,
    required: true,
  },
  budget: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['close', 'saved'])

const proceduresStore = useProceduresStore()
const budgetsStore = useBudgetsStore()
const toast = useToast()

const isLoading = ref(false)

// Stepper Configuration
const currentStep = ref(1)
const steps = computed(() => [
  { label: 'Identificação', description: budgetName.value.trim() || 'Dados básicos' },
  { label: 'Procedimentos', description: `${selectedProcedures.value.length} ${selectedProcedures.value.length === 1 ? 'item' : 'itens'}` },
  { label: 'Pagamento', description: 'Conclusão' },
])

// Form State
const budgetName = ref('')
const selectedProcedures = ref([])
const paymentMethods = ref([])
const observations = ref('')
const validUntil = ref('')
const globalDiscountMode = ref('fixed')
const globalDiscountPercentage = ref(0)
const globalDiscountValue = ref(0)

// New Procedure Form
const showAddProcedure = ref(false)
const newProcedureId = ref('')
const newProcedureQuantity = ref(1)
const newProcedureDiscountMode = ref('percentage')
const newProcedureDiscountPercentage = ref(0)
const newProcedureDiscountValue = ref(0)

// Payment Method Options
const paymentMethodOptions = [
  { value: 'DINHEIRO', label: 'Dinheiro' },
  { value: 'PIX', label: 'PIX' },
  { value: 'CARTAO_CREDITO', label: 'Cartão de Crédito' },
  { value: 'CARTAO_DEBITO', label: 'Cartão de Débito' },
  { value: 'BOLETO', label: 'Boleto' },
]

// Load procedures on mount
onMounted(async () => {
  if (proceduresStore.procedures.length === 0) {
    await proceduresStore.fetchProcedures()
  }

  // If editing, populate form
  if (props.budget) {
    budgetName.value = props.budget.name || ''
    selectedProcedures.value = (props.budget.procedures || []).map(p => ({ ...p }))
    paymentMethods.value = (props.budget.paymentMethods || []).map(pm => ({ ...pm }))
    observations.value = props.budget.observations || ''
    validUntil.value = props.budget.validUntil ? props.budget.validUntil.split('T')[0] : ''
    globalDiscountPercentage.value = props.budget.globalDiscountPercentage || 0
    globalDiscountValue.value = props.budget.globalDiscountValue || 0
    globalDiscountMode.value = globalDiscountPercentage.value > 0 ? 'percentage' : 'fixed'
  } else {
    // Default valid until: 1 month from now
    const date = new Date()
    date.setMonth(date.getMonth() + 1)
    validUntil.value = date.toISOString().split('T')[0]
  }
})

const procedures = computed(() => proceduresStore.procedures)

const procedureOptions = computed(() => {
  return procedures.value.map((proc) => ({
    label: `${procedureLabel(proc)} - ${formatCatalogPrice(proc.baseValue || proc.pricePerUnit)}`,
    value: proc._id,
  }))
})

const selectedProcedureData = computed(() => {
  return procedures.value.find((p) => p._id === newProcedureId.value)
})

const newProcedureOriginalValue = computed(() => {
  if (!selectedProcedureData.value) return 0
  const price = selectedProcedureData.value.baseValue || selectedProcedureData.value.pricePerUnit || 0
  if (selectedProcedureData.value.pricingType === 'UNIT' || selectedProcedureData.value.pricingType === 'ML') {
    return price * newProcedureQuantity.value
  }
  return price
})

const newProcedureFinalValue = computed(() => {
  const value = newProcedureOriginalValue.value
  if (newProcedureDiscountMode.value === 'fixed') {
    return Math.max(0, value - newProcedureDiscountValue.value)
  }
  if (newProcedureDiscountPercentage.value > 0) {
    return value * (1 - newProcedureDiscountPercentage.value / 100)
  }
  return value
})

// Totals
const totalOriginal = computed(() => {
  return selectedProcedures.value.reduce((sum, p) => sum + (p.originalValue || 0), 0)
})

const proceduresTotal = computed(() => {
  return selectedProcedures.value.reduce((sum, p) => sum + (p.finalValue || 0), 0)
})

const procedureDiscount = computed(() => Math.max(totalOriginal.value - proceduresTotal.value, 0))

const globalDiscount = computed(() => {
  if (globalDiscountMode.value === 'percentage') {
    return Math.min(proceduresTotal.value, proceduresTotal.value * (globalDiscountPercentage.value || 0) / 100)
  }
  return Math.min(proceduresTotal.value, globalDiscountValue.value || 0)
})

const totalFinal = computed(() => Math.max(0, proceduresTotal.value - globalDiscount.value))

const totalDiscount = computed(() => {
  return procedureDiscount.value + globalDiscount.value
})

// Helpers
// Sem financeiro.valores: valores viram "*" e os campos de desconto não existem.
const { maskMoney, canSeeValues } = useMoneyMask()
function formatCurrency(value) {
  return maskMoney(value, (v) => new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(v) || 0))
}

// Add procedure to list
function handleAddProcedure() {
  if (!newProcedureId.value || !selectedProcedureData.value) return

  selectedProcedures.value.push({
    procedureId: newProcedureId.value,
    name: selectedProcedureData.value.name,
    originalValue: newProcedureOriginalValue.value,
    discountPercentage: newProcedureDiscountMode.value === 'percentage' ? newProcedureDiscountPercentage.value : 0,
    discountValue: newProcedureDiscountMode.value === 'fixed' ? newProcedureDiscountValue.value : 0,
    finalValue: newProcedureFinalValue.value,
    quantity: newProcedureQuantity.value,
    unitType: selectedProcedureData.value.pricingType || 'FIXED',
  })

  // Reset form
  newProcedureId.value = ''
  newProcedureQuantity.value = 1
  newProcedureDiscountMode.value = 'percentage'
  newProcedureDiscountPercentage.value = 0
  newProcedureDiscountValue.value = 0
  showAddProcedure.value = false
}

function removeProcedure(index) {
  selectedProcedures.value.splice(index, 1)
}

function toggleGlobalDiscountMode() {
  globalDiscountMode.value = globalDiscountMode.value === 'percentage' ? 'fixed' : 'percentage'
  globalDiscountPercentage.value = 0
  globalDiscountValue.value = 0
}

// Payment Methods
function addPaymentMethod() {
  paymentMethods.value.unshift({
    method: 'PIX',
    installments: 1,
    description: '',
  })
}

function removePaymentMethod(index) {
  paymentMethods.value.splice(index, 1)
}

const submitError = ref('')
const nameError = ref('')
watch(budgetName, () => { nameError.value = '' })

// Bloqueia o Continuar da etapa (StepDrawer :before-next). Devolve false para ficar na etapa.
function validateStep(step) {
  if (step === 1 && !budgetName.value.trim()) {
    toast.warning('Digite um nome para o orçamento.')
    return false
  }
  if (step === 2 && selectedProcedures.value.length === 0) {
    toast.warning('Adicione pelo menos um procedimento.')
    return false
  }
  return true
}

// Submit
async function handleSubmit() {
  if (!budgetName.value.trim()) {
    toast.warning('Digite um nome para o orçamento.')
    return
  }
  if (selectedProcedures.value.length === 0) {
    toast.warning('Adicione pelo menos um procedimento.')
    return
  }

  isLoading.value = true
  submitError.value = ''
  nameError.value = ''

  const budgetData = {
    patientId: props.patientId,
    name: budgetName.value,
    procedures: selectedProcedures.value,
    paymentMethods: paymentMethods.value.filter(pm => pm.method),
    observations: observations.value,
    validUntil: validUntil.value || null,
    globalDiscountPercentage: globalDiscountMode.value === 'percentage' ? globalDiscountPercentage.value : 0,
    globalDiscountValue: globalDiscountMode.value === 'fixed' ? globalDiscountValue.value : 0,
  }

  let result
  if (props.budget?._id) {
    result = await budgetsStore.updateBudget(props.budget._id, budgetData)
  } else {
    result = await budgetsStore.createBudget(budgetData)
  }

  isLoading.value = false

  if (result.success) {
    toast.success(props.budget ? 'Orçamento atualizado!' : 'Orçamento criado!')
    emit('saved', result.data)
    emit('close')
  } else {
    // A falha fica no painel; recusa do nome volta para o campo dele.
    nameError.value = result.fields?.name || ''
    if (nameError.value) currentStep.value = 1
    else submitError.value = result.error
  }
}

// Watchers
watch(newProcedureDiscountPercentage, (val) => {
  if (val > 100) newProcedureDiscountPercentage.value = 100
  if (val < 0) newProcedureDiscountPercentage.value = 0
})

watch(newProcedureDiscountMode, () => {
  newProcedureDiscountPercentage.value = 0
  newProcedureDiscountValue.value = 0
})

watch(globalDiscountPercentage, (val) => {
  if (val > 100) globalDiscountPercentage.value = 100
  if (val < 0) globalDiscountPercentage.value = 0
})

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
    <div class="drawer-body-content">
      <!-- Step 1: Identificação -->
      <div v-show="currentStep === 1" class="step-content">
        <div class="form-section">
          <div class="form-group">
            <label class="form-label">
              <FileText :size="14" />
              Nome do Orçamento <span class="required-asterisk">*</span>
            </label>
            <input
              v-model="budgetName"
              class="form-input"
              placeholder="Ex: Tratamento Facial Completo"
              required
              autofocus
              :aria-invalid="Boolean(nameError)"
            />
            <p v-if="nameError" class="field-error" role="alert">{{ nameError }}</p>
          </div>
        </div>

        <div class="form-section">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">
                <Calendar :size="14" />
                Validade do Orçamento
              </label>
              <input
                v-model="validUntil"
                type="date"
                class="form-input"
              />
            </div>
          </div>
        </div>

        <div class="form-section">
          <label class="form-label">
            <FileText :size="14" />
            Observações
          </label>
          <textarea
            v-model="observations"
            class="form-textarea"
            placeholder="Informações adicionais sobre o orçamento..."
            rows="3"
          ></textarea>
        </div>
      </div>

      <!-- Step 2: Procedimentos -->
      <div v-show="currentStep === 2" class="step-content">
        <div class="form-section">
          <div class="section-header">
            <h3 class="section-title">Procedimentos</h3>
            <AppButton
              variant="ghost"
              size="sm"
              @click="showAddProcedure = true"
              v-if="!showAddProcedure"
            >
              <Plus :size="16" />
              Adicionar
            </AppButton>
          </div>

          <!-- Add Procedure Form -->
          <div v-if="showAddProcedure" class="add-procedure-form">
            <div class="form-row">
              <div class="form-group flex-2">
                <label class="form-label">Procedimento</label>
                <StyledSelect
                  v-model="newProcedureId"
                  :options="procedureOptions"
                  placeholder="Selecione..."
                />
              </div>
              <div
                class="form-group"
                v-if="selectedProcedureData?.pricingType === 'UNIT' || selectedProcedureData?.pricingType === 'ML'"
              >
                <label class="form-label">Qtd</label>
                <input
                  v-model.number="newProcedureQuantity"
                  type="number"
                  min="0.1"
                  step="0.1"
                  class="form-input"
                />
              </div>
            </div>

            <div class="form-row" v-if="newProcedureId">
              <div v-if="canSeeValues()" class="form-group">
                <div class="label-row">
                  <label class="form-label">Desconto</label>
                  <button
                    class="toggle-mode-btn"
                    @click="newProcedureDiscountMode = newProcedureDiscountMode === 'percentage' ? 'fixed' : 'percentage'"
                  >
                    {{ newProcedureDiscountMode === 'percentage' ? 'Usar R$' : 'Usar %' }}
                  </button>
                </div>
                <div class="input-wrapper">
                  <span class="prefix" v-if="newProcedureDiscountMode === 'fixed'">R$</span>
                  <input
                    v-if="newProcedureDiscountMode === 'percentage'"
                    v-model.number="newProcedureDiscountPercentage"
                    type="number"
                    min="0"
                    max="100"
                    class="form-input"
                    placeholder="0"
                  />
                  <input
                    v-else
                    v-model.number="newProcedureDiscountValue"
                    type="number"
                    min="0"
                    step="0.01"
                    class="form-input pl-10"
                    placeholder="0,00"
                  />
                  <span class="suffix" v-if="newProcedureDiscountMode === 'percentage'">%</span>
                </div>
              </div>

              <div v-if="canSeeValues()" class="form-group values-preview">
                <div class="preview-row">
                  <span>Original:</span>
                  <strong>{{ formatCurrency(newProcedureOriginalValue) }}</strong>
                </div>
                <div class="preview-row final">
                  <span>Final:</span>
                  <strong>{{ formatCurrency(newProcedureFinalValue) }}</strong>
                </div>
              </div>
            </div>

            <div class="add-procedure-actions">
              <AppButton variant="default" size="sm" @click="showAddProcedure = false">
                Cancelar
              </AppButton>
              <AppButton
                variant="primary"
                size="sm"
                @click="handleAddProcedure"
                :disabled="!newProcedureId"
              >
                Adicionar
              </AppButton>
            </div>
          </div>

          <!-- Procedures List -->
          <div v-if="selectedProcedures.length > 0" class="procedures-list">
            <div
              v-for="(proc, index) in selectedProcedures"
              :key="index"
              class="procedure-item"
            >
              <div class="proc-info">
                <span class="proc-name">{{ proc.name }}</span>
                <span class="proc-details">
                  {{ proc.quantity > 1 ? `${proc.quantity}x` : '' }}
                  <span v-if="canSeeValues() && proc.discountPercentage > 0" class="discount-badge">
                    -{{ proc.discountPercentage }}%
                  </span>
                </span>
              </div>
              <div class="proc-values">
                <span v-if="canSeeValues() && proc.originalValue > proc.finalValue" class="original-price">
                  {{ formatCurrency(proc.originalValue) }}
                </span>
                <span class="final-price">{{ formatCurrency(proc.finalValue) }}</span>
                <button @click="removeProcedure(index)" class="remove-btn">
                  <Trash2 :size="14" />
                </button>
              </div>
            </div>
          </div>

          <div v-else-if="!showAddProcedure" class="empty-list">
            Nenhum procedimento adicionado.
          </div>
        </div>

        <!-- Totals -->
        <div v-if="selectedProcedures.length > 0" class="totals-section sticky-footer">
          <div class="total-row">
            <span>Subtotal:</span>
            <span>{{ formatCurrency(totalOriginal) }}</span>
          </div>
          <div v-if="canSeeValues() && totalDiscount > 0" class="total-row discount">
            <span>Desconto:</span>
            <span>-{{ formatCurrency(totalDiscount) }}</span>
          </div>
          <div class="total-row final">
            <span>Total:</span>
            <strong>{{ formatCurrency(totalFinal) }}</strong>
          </div>
        </div>
      </div>

      <!-- Step 3: Pagamento -->
      <div v-show="currentStep === 3" class="step-content">
        <div v-if="canSeeValues()" class="form-section global-discount-section">
          <div class="section-header">
            <h3 class="section-title">Desconto no total</h3>
            <button
              type="button"
              class="toggle-mode-btn"
              @click="toggleGlobalDiscountMode"
            >
              {{ globalDiscountMode === 'percentage' ? 'Usar R$' : 'Usar %' }}
            </button>
          </div>
          <div class="global-discount-input">
            <span v-if="globalDiscountMode === 'fixed'" class="prefix">R$</span>
            <input
              v-if="globalDiscountMode === 'percentage'"
              v-model.number="globalDiscountPercentage"
              type="number"
              min="0"
              max="100"
              step="0.01"
              class="form-input"
              placeholder="0"
            />
            <input
              v-else
              v-model.number="globalDiscountValue"
              type="number"
              min="0"
              step="0.01"
              class="form-input"
              placeholder="0,00"
            />
            <span v-if="globalDiscountMode === 'percentage'" class="suffix">%</span>
          </div>
          <p class="form-hint">Aplicado ao final, depois dos descontos em cada procedimento.</p>
        </div>

        <div class="form-section">
          <div class="section-header">
            <h3 class="section-title">
              <CreditCard :size="16" />
              Formas de Pagamento
            </h3>
            <AppButton variant="ghost" size="sm" @click="addPaymentMethod">
              <Plus :size="16" />
              Adicionar
            </AppButton>
          </div>

          <div v-if="paymentMethods.length > 0" class="payment-methods-list">
            <div
              v-for="(pm, index) in paymentMethods"
              :key="index"
              class="payment-method-item"
            >
              <StyledSelect
                v-model="pm.method"
                :options="paymentMethodOptions"
                class="flex-1"
              />
              <input
                v-if="pm.method === 'CARTAO_CREDITO'"
                v-model.number="pm.installments"
                type="number"
                min="1"
                max="12"
                class="form-input installments-input"
                placeholder="Parcelas"
              />
              <button @click="removePaymentMethod(index)" class="remove-btn">
                <Trash2 :size="14" />
              </button>
            </div>
          </div>
          <div v-else class="empty-list">
            Nenhuma forma de pagamento definida.
          </div>
        </div>

        <!-- Totals Summary for Payment Step -->
        <div class="totals-section summary sticky-footer">
          <div class="total-row">
            <span>Subtotal:</span>
            <span>{{ formatCurrency(totalOriginal) }}</span>
          </div>
          <div v-if="totalDiscount > 0" class="total-row discount">
            <span>Desconto:</span>
            <span>-{{ formatCurrency(totalDiscount) }}</span>
          </div>
          <div v-if="globalDiscount > 0" class="total-row discount-detail">
            <span>Desconto no total:</span>
            <span>-{{ formatCurrency(globalDiscount) }}</span>
          </div>
          <div class="total-row final">
            <span>Total do Orçamento:</span>
            <strong>{{ formatCurrency(totalFinal) }}</strong>
          </div>
        </div>
      </div>
    </div>

  </StepDrawer>
</template>

<style scoped>
.field-error {
  margin: 0.25rem 0 0;
  font-size: 0.8125rem;
  color: var(--ds-red-600, #dc2626);
}

.step-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(5px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Hide number input spinners */
input[type=number]::-webkit-inner-spin-button,
input[type=number]::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
input[type=number] {
  -moz-appearance: textfield;
  appearance: none;
}

.drawer-body-content {
  display: flex;
  flex-direction: column;
  /* gap: 1.5rem; Removed global gap to control spacing per step */
}

.form-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.section-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--ds-slate-700);
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.form-row {
  display: flex;
  gap: 1rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1;
}

.form-group.flex-2 {
  flex: 2;
}

.form-label {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--ds-slate-700);
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

/*.form-label svg {
  color: var(--azul-principal);
}*/

.required-asterisk {
  color: var(--ds-red-600);
}


.label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.toggle-mode-btn {
  background: none;
  border: none;
  font-size: 0.75rem;
  color: var(--azul-principal);
  cursor: pointer;
  font-weight: 500;
  padding: 0;
}

.toggle-mode-btn:hover {
  text-decoration: underline;
}

.global-discount-section {
  padding: 1rem;
  border: 1px solid var(--ds-brand-100);
  border-radius: 0.75rem;
  background: var(--ds-slate-50);
}

.global-discount-input {
  position: relative;
  display: flex;
  align-items: center;
}

.global-discount-input .form-input {
  width: 100%;
}

.global-discount-input .prefix + .form-input {
  padding-left: 2.5rem;
}

.global-discount-input .form-input:has(+ .suffix) {
  padding-right: 2.5rem;
}

.form-hint {
  margin: 0.5rem 0 0;
  color: var(--ds-slate-500);
  font-size: 0.75rem;
}

.discount-detail {
  color: var(--ds-red-700);
  font-size: 0.8125rem;
}

.form-input,
.form-textarea {
  padding: 0.75rem 1rem;
  border: 1px solid var(--ds-slate-300);
  border-radius: 0.75rem;
  font-size: 0.9375rem;
  transition: all 0.2s ease;
  font-family: inherit;
  width: 100%;
  color: var(--ds-slate-900);
  background-color: var(--branco);
}

.form-input {
  height: 44px;
}

.form-input:focus,
.form-textarea:focus {
  outline: none;
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-textarea {
  resize: none;
  min-height: 80px;
}

.input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.prefix {
  position: absolute;
  left: 1rem;
  color: var(--ds-slate-500);
  pointer-events: none;
  font-weight: 500;
}

.suffix {
  position: absolute;
  right: 1rem;
  color: var(--ds-slate-500);
  pointer-events: none;
  font-weight: 500;
}

.pl-10 {
  padding-left: 2.5rem;
}

.add-procedure-form {
  background: var(--ds-slate-50);
  border-radius: 0.75rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  border: 1px solid var(--ds-slate-200);
}



.preview-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.8125rem;
  color: var(--ds-slate-500);
}

.preview-row.final {
  color: var(--ds-slate-900);
  font-weight: 600;
}

.add-procedure-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.payment-methods-list,
.procedures-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 400px;
  overflow-y: auto;
  padding-right: 0.25rem;
}

.procedure-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: var(--ds-slate-50);
  border-radius: 0.75rem;
  border: 1px solid var(--ds-slate-200);
}

.proc-info {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  flex: 1; /* Allow it to take available space */
  min-width: 0; /* Critical for text truncation in flex items */
  padding-right: 0.5rem; /* Add some spacing from the right side */
}

.proc-name {
  font-weight: 600;
  color: var(--ds-slate-900);
  font-size: 0.9375rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.proc-details {
  font-size: 0.75rem;
  color: var(--ds-slate-500);
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.discount-badge {
  background: var(--ds-red-50);
  color: var(--ds-red-600);
  padding: 0.125rem 0.375rem;
  border-radius: 0.25rem;
  font-size: 0.6875rem;
  font-weight: 600;
}

.proc-values {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.original-price {
  font-size: 0.8125rem;
  color: var(--ds-slate-400);
  text-decoration: line-through;
}

.final-price {
  font-weight: 700;
  color: var(--ds-slate-900);
  font-size: 0.9375rem;
}

.remove-btn {
  background: none;
  border: none;
  color: var(--ds-slate-400);
  cursor: pointer;
  padding: 0.375rem;
  border-radius: 0.375rem;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.remove-btn:hover {
  color: var(--ds-red-600);
  background: var(--ds-red-50);
}

.empty-list {
  padding: 1rem;
  text-align: center;
  color: var(--ds-slate-400);
  font-size: 0.875rem;
  background: var(--ds-slate-50);
  border-radius: 0.75rem;
  border: 1px dashed var(--ds-slate-300);
}

.totals-section {
  background: var(--branco);
  border-radius: 0.75rem;
  padding: 1rem 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  border: 1px solid var(--ds-slate-200);
}

.totals-section.sticky-footer {
  position: sticky;
  bottom: 0;
  z-index: 10;
  margin-top: auto;
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
}

.totals-section.sticky-footer .total-row {
  max-width: 100%;
}

.totals-section.summary {
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
}

.mb-4 {
  margin-bottom: 1rem;
}

.total-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.9375rem;
  color: var(--ds-slate-500);
}

.total-row.discount {
  color: var(--ds-red-600);
}

/* Style for non-sticky divider */
.total-row.final {
  border-top: 1px solid var(--ds-slate-200);
  padding-top: 0.5rem;
  font-weight: 700;
  color: var(--ds-slate-900);
  font-size: 1.125rem;
  margin-top: 0.25rem;
}

/* Specifics for sticky footer / summary final row */
.totals-section.sticky-footer .total-row.final,
.totals-section.summary .total-row.final {
  border-top: none;
  font-size: 1.10rem; /* Larger font */
  color: var(--azul-principal);
  align-items: center;
}

.payment-method-item {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.flex-1 {
  flex: 1;
}

.installments-input {
  width: 100px;
}

/* Fix values-preview to be sticky at the bottom of the container if needed */
.values-preview {
  background: var(--branco);
  padding: 0.75rem;
  border-radius: 0.5rem;
  border: 1px solid var(--ds-slate-200);
  gap: 0.25rem;
  /* Sticky positioning */
  position: sticky;
  bottom: 0;
  z-index: 5;
  box-shadow: 0 -2px 10px rgba(0,0,0,0.05); /* Subtle shadow to indicate lifting */
  margin-top: auto; /* Push to bottom if flex container expands */
}
</style>
