<script setup>
// Janela de criar e editar um procedimento do catálogo. Documentação: docs/procedimentos.md
import { computed, ref } from 'vue'
import ProcedureSplit from './ProcedureSplit.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { useToast } from '@/lib/toast'
import { useProceduresStore } from '@/stores/procedures'
import { formatCurrency as formatMoney } from '@/utils/format'
import { hasSameName } from '@/utils/procedureCatalog'

const props = defineProps({
  procedure: { type: Object, default: null }, // sem ele, cria um novo
  catalog: { type: Array, default: () => [] },
  startAtPrice: Boolean,
})
const emit = defineEmits(['close', 'saved']) // saved: o procedimento gravado
const proceduresStore = useProceduresStore()
const toast = useToast()
const { canSeeValues } = useMoneyMask()
const showPrice = computed(() => canSeeValues())
const isSaving = ref(false)

const BLANK = {
  name: '',
  description: '',
  category: '',
  baseValue: 0,
  pricingType: 'FIXED',
  costType: 'FIXED',
  defaultCostCents: 0,
  costPerUnitCents: 0,
  defaultCostValue: 0,
  costPerUnitValue: 0,
  professionalCommissionType: 'NONE',
  professionalCommissionValue: 0,
  professionalCommissionFixedValue: 0,
}
const selectedProcedure = ref(props.procedure ? hydrateProcedureForm(props.procedure) : { ...BLANK })
const currentStep = ref(props.startAtPrice && showPrice.value ? 2 : 1)
const duplicatedName = computed(() => hasSameName(props.catalog, selectedProcedure.value))

// Sem `financeiro.valores` a etapa de preço não existe (a API também não devolve os valores).
const formSteps = computed(() => [
  { label: 'Dados', description: 'Identificação' },
  ...(showPrice.value ? [{ label: 'Preço', description: 'Cobrança' }] : []),
  { label: 'Revisão', description: 'Confirmar' },
])
const priceStep = computed(() => (showPrice.value ? 2 : 0))
const reviewStep = computed(() => formSteps.value.length)

const pricingOptions = [
  { value: 'FIXED', label: 'Preço Fixo' },
  { value: 'UNIT', label: 'Por Unidade' },
  { value: 'ML', label: 'Por mL' },
]

const costTypeOptions = [
  { value: 'FIXED', label: 'Custo fixo' },
  { value: 'UNIT', label: 'Por unidade' },
  { value: 'ML', label: 'Por mL' },
]

const commissionOptions = [
  { value: 'NONE', label: 'Sem comissão' },
  { value: 'FIXED', label: 'Valor fixo' },
  { value: 'PERCENT', label: 'Percentual' },
]

/** Os campos em reais viram os centavos que a API guarda. */
const inCents = ({ defaultCostValue, costPerUnitValue, professionalCommissionFixedValue, ...procedure }) => ({
  ...procedure,
  defaultCostCents: Math.round(Number(defaultCostValue || 0) * 100),
  costPerUnitCents: Math.round(Number(costPerUnitValue || 0) * 100),
  professionalCommissionValue: procedure.professionalCommissionType === 'FIXED' ? Math.round(Number(professionalCommissionFixedValue || 0) * 100) : Number(procedure.professionalCommissionValue || 0),
})

// Categorias já usadas, sugeridas no campo para manter os nomes iguais.
const procedureCategories = computed(() => [...new Set(props.catalog.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')))

function hydrateProcedureForm(procedure) {
  const commissionType = procedure.professionalCommissionType || 'NONE'
  return {
    ...procedure,
    costType: procedure.costType || procedure.pricingType || 'FIXED',
    defaultCostCents: Number(procedure.defaultCostCents || 0),
    costPerUnitCents: Number(procedure.costPerUnitCents || 0),
    defaultCostValue: Number(procedure.defaultCostCents || 0) / 100,
    costPerUnitValue: Number(procedure.costPerUnitCents || 0) / 100,
    professionalCommissionType: commissionType,
    professionalCommissionValue: commissionType === 'PERCENT' ? Number(procedure.professionalCommissionValue || 0) : 0,
    professionalCommissionFixedValue: commissionType === 'FIXED' ? Number(procedure.professionalCommissionValue || 0) / 100 : 0,
  }
}

// Bloqueia o Continuar da etapa (StepDrawer :before-next). Devolve false para ficar na etapa.
function validateStep(step) {
  if (step === 1 && !selectedProcedure.value?.name?.trim()) {
    toast.error('O nome do procedimento é obrigatório.')
    return false
  }

  if (step === priceStep.value && selectedProcedure.value.baseValue <= 0) {
    toast.error('O valor deve ser maior que zero.')
    return false
  }

  return true
}

async function handleSave() {
  if (isSaving.value) return
  
  if (!selectedProcedure.value.name) {
    toast.error('O nome do procedimento é obrigatório.')
    return
  }
  
  if (showPrice.value && selectedProcedure.value.baseValue <= 0) {
    toast.error('O valor deve ser maior que zero.')
    return
  }

  isSaving.value = true
  // Antes de salvar: depois, o próprio item novo já está na lista.
  const sameName = duplicatedName.value

  try {
    const procedureData = inCents(selectedProcedure.value)
    procedureData.category = (procedureData.category || '').trim()
    if (!showPrice.value) {
      // Sem a permissão a tela nunca viu esses valores: não os devolve (evita zerar o que existe).
      for (const k of ['baseValue', 'defaultCostCents', 'costPerUnitCents', 'professionalCommissionType', 'professionalCommissionValue', 'costType', 'pricingType']) delete procedureData[k]
    }
    
    let result
    if (procedureData._id) {
      result = await proceduresStore.updateProcedure(procedureData._id, procedureData)
      if (result.success) {
        toast.success('Procedimento atualizado com sucesso!')
      }
    } else {
      result = await proceduresStore.createProcedure(procedureData)
      if (result.success) {
        toast.success('Procedimento criado com sucesso!')
      }
    }

    if (result.success && sameName) {
      toast.warning('Já existe um procedimento com esse nome. Use a categoria para diferenciar.')
    }

    if (!result.success) {
      toast.error(proceduresStore.error || 'Erro ao salvar procedimento.')
    } else {
      emit('saved', result.data)
    }
  } finally {
    isSaving.value = false
  }
}

// Sem permissão de valores a API não envia o preço.
const formatCurrency = (value) => (value === undefined || value === null || value === '' || Number.isNaN(Number(value)) ? '*' : formatMoney(value))

const getPricingTypeInfo = (type) => {
  switch (type) {
    case 'FIXED':
      return { label: 'Preço Fixo' }
    case 'ML':
      return { label: 'Por ML' }
    case 'UNIT':
      return { label: 'Unidade' }
    default:
      return { label: type || 'N/A' }
  }
}
</script>

<template>
  <StepDrawer
    v-model:step="currentStep"
    size="xl"
    :title="selectedProcedure._id ? 'Editar procedimento' : 'Novo procedimento'"
    :subtitle="selectedProcedure._id ? 'Atualize os dados e a precificação do procedimento.' : 'Cadastre o serviço com dados claros e preço base.'"
    :steps="formSteps"
    :finish-label="selectedProcedure._id ? 'Salvar alterações' : 'Criar procedimento'"
    :loading="isSaving"
    :before-next="validateStep"
    @finish="handleSave"
    @close="emit('close')"
  >
    <div class="procedure-create-body">
      <section v-show="currentStep === 1" class="procedure-create-step">
        <div class="procedure-create-card">
          <div class="procedure-create-card-header">
            <div>
              <h3>Dados do procedimento</h3>
              <p>Nome e descrição que aparecem nas telas clínicas e financeiras.</p>
            </div>
          </div>

          <div class="procedure-create-field">
            <label for="procedure-name">Nome do procedimento <span>*</span></label>
            <input
              id="procedure-name"
              v-model="selectedProcedure.name"
              type="text"
              class="procedure-create-input"
              placeholder="Ex: Consulta, Limpeza, Bioestimulador"
              required
              autofocus
            />
            <small v-if="duplicatedName" class="procedure-create-warning" role="status">
              Já existe um procedimento com esse nome. Você pode salvar assim; a categoria ajuda a diferenciar.
            </small>
          </div>

          <div class="procedure-create-field">
            <label for="procedure-category">Categoria</label>
            <input
              id="procedure-category"
              v-model="selectedProcedure.category"
              type="text"
              class="procedure-create-input"
              list="procedure-category-options"
              maxlength="40"
              placeholder="Ex: Toxina, Preenchedores, Pele"
            />
            <datalist id="procedure-category-options">
              <option v-for="c in procedureCategories" :key="c" :value="c" />
            </datalist>
            <small class="procedure-create-help">Agrupa a lista ao adicionar o procedimento no atendimento. Opcional.</small>
          </div>

          <div class="procedure-create-field">
            <label for="procedure-description">Descrição</label>
            <textarea
              id="procedure-description"
              v-model="selectedProcedure.description"
              class="procedure-create-textarea"
              placeholder="Descrição opcional do procedimento"
              rows="4"
            ></textarea>
          </div>
        </div>
      </section>

      <section v-if="showPrice" v-show="currentStep === priceStep" class="procedure-create-step">
        <div class="procedure-create-card">
          <div class="procedure-create-card-header">
            <div>
              <h3>Precificação</h3>
              <p>Defina como o procedimento será cobrado nos atendimentos e orçamentos.</p>
            </div>
          </div>

          <div class="procedure-create-price-grid">
            <div class="procedure-create-field">
              <label>Tipo de cobrança</label>
              <StyledSelect v-model="selectedProcedure.pricingType" :options="pricingOptions" />
            </div>

            <div class="procedure-create-field">
              <label>Valor base <span>*</span></label>
              <CurrencyInput v-model="selectedProcedure.baseValue" placeholder="R$ 0,00" />
            </div>
          </div>

          <div class="procedure-create-card-header">
            <div>
              <h3>Custos e comissão</h3>
              <p>Defina o custo padrão usado na lucratividade dos atendimentos.</p>
            </div>
          </div>

          <div class="procedure-create-price-grid">
            <div class="procedure-create-field">
              <label>Tipo de custo</label>
              <StyledSelect v-model="selectedProcedure.costType" :options="costTypeOptions" />
            </div>

            <div class="procedure-create-field">
              <label>{{ selectedProcedure.costType === 'FIXED' ? 'Custo padrão' : 'Custo por unidade/ml' }}</label>
              <CurrencyInput
                v-if="selectedProcedure.costType === 'FIXED'"
                v-model="selectedProcedure.defaultCostValue"
                placeholder="R$ 0,00"
              />
              <CurrencyInput
                v-else
                v-model="selectedProcedure.costPerUnitValue"
                placeholder="R$ 0,00"
              />
            </div>
          </div>

          <div class="procedure-create-price-grid">
            <div class="procedure-create-field">
              <label>Comissão profissional</label>
              <StyledSelect v-model="selectedProcedure.professionalCommissionType" :options="commissionOptions" />
            </div>

            <div class="procedure-create-field" v-if="selectedProcedure.professionalCommissionType !== 'NONE'">
              <label>{{ selectedProcedure.professionalCommissionType === 'PERCENT' ? 'Percentual' : 'Valor fixo' }}</label>
              <div v-if="selectedProcedure.professionalCommissionType === 'PERCENT'" class="percent-input-wrapper">
                <input
                  v-model.number="selectedProcedure.professionalCommissionValue"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  class="procedure-create-input"
                />
                <span>%</span>
              </div>
              <CurrencyInput
                v-else
                v-model="selectedProcedure.professionalCommissionFixedValue"
                placeholder="R$ 0,00"
              />
            </div>
          </div>
        </div>

        <div class="procedure-create-summary">
          <span>Prévia</span>
          <strong>{{ selectedProcedure.name || 'Novo procedimento' }}</strong>
          <p>{{ getPricingTypeInfo(selectedProcedure.pricingType).label }} · {{ formatCurrency(selectedProcedure.baseValue || 0) }}</p>
          <ProcedureSplit class="procedure-create-split" :procedure="inCents(selectedProcedure)" />
        </div>
      </section>

      <section v-show="currentStep === reviewStep" class="procedure-create-step">
        <div class="procedure-create-review">
          <div class="procedure-create-review-main">
            <span>Procedimento</span>
            <strong>{{ selectedProcedure.name }}</strong>
            <p>{{ selectedProcedure.description || 'Sem descrição informada.' }}</p>
          </div>

          <div v-if="showPrice" class="procedure-create-review-grid">
            <div>
              <span>Tipo de cobrança</span>
              <strong>{{ getPricingTypeInfo(selectedProcedure.pricingType).label }}</strong>
            </div>
            <div>
              <span>Valor base</span>
              <strong>{{ formatCurrency(selectedProcedure.baseValue || 0) }}</strong>
            </div>
          </div>
        </div>
      </section>
    </div>

  </StepDrawer>
</template>

<style scoped>
/* Cabeçalho, etapas e rodapé da sidebar: StepDrawer (docs/sidebar-etapas.md). */
.procedure-create-body {
  display: flex;
  flex-direction: column;
}

.procedure-create-step {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  animation: procedureStepIn 0.25s ease;
}

@keyframes procedureStepIn {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.procedure-create-card,
.procedure-create-summary,
.procedure-create-review {
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1.25rem;
}

.procedure-create-card {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.procedure-create-card-header h3 {
  color: var(--ds-slate-900);
  font-size: 0.95rem;
  font-weight: 700;
  margin: 0;
}

.procedure-create-card-header p {
  color: var(--ds-slate-500);
  font-size: 0.8125rem;
  margin: 0.25rem 0 0;
  line-height: 1.4;
}

.procedure-create-field {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.procedure-create-field label {
  color: var(--ds-slate-700);
  font-size: 0.8125rem;
  font-weight: 600;
}

.procedure-create-field label span {
  color: var(--ds-red-600);
}

.procedure-create-warning {
  color: var(--ds-warning-text);
  font-size: 0.75rem;
}

.procedure-create-help {
  color: var(--ds-slate-500);
  font-size: 0.75rem;
}

.procedure-create-input,
.procedure-create-textarea {
  width: 100%;
  border: 1px solid var(--ds-slate-300);
  border-radius: 0.75rem;
  background: var(--branco);
  color: var(--ds-slate-900);
  font-family: inherit;
  font-size: 0.9375rem;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.procedure-create-input {
  height: 44px;
  padding: 0 1rem;
}

.procedure-create-textarea {
  min-height: 104px;
  resize: vertical;
  padding: 0.75rem 1rem;
}

.procedure-create-input::placeholder,
.procedure-create-textarea::placeholder {
  color: var(--ds-slate-400);
}

.procedure-create-input:focus,
.procedure-create-textarea:focus {
  outline: none;
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.procedure-create-price-grid,
.procedure-create-review-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.procedure-create-summary {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.procedure-create-summary > span,
.procedure-create-review span {
  color: var(--ds-slate-400);
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
}

.procedure-create-summary > strong,
.procedure-create-review strong {
  color: var(--ds-slate-900);
  font-size: 1rem;
}

.procedure-create-summary > p,
.procedure-create-review p {
  color: var(--ds-slate-500);
  margin: 0;
  line-height: 1.4;
}

.percent-input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.percent-input-wrapper .procedure-create-input {
  padding-right: 2.5rem;
}

.percent-input-wrapper span {
  position: absolute;
  right: 1rem;
  color: var(--ds-slate-500);
  font-weight: 700;
}

.procedure-create-split {
  margin-top: 0.85rem;
}

.procedure-create-review {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.procedure-create-review-main {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.procedure-create-review-grid > div {
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  background: var(--ds-slate-50);
}

@media (max-width: 768px) {
  .procedure-create-card,
  .procedure-create-summary,
  .procedure-create-review {
    padding: 1rem;
  }

  .procedure-create-price-grid,
  .procedure-create-review-grid {
    grid-template-columns: 1fr;
  }
}
</style>
