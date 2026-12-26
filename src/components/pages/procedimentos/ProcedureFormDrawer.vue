<script setup>
// Janela de criar e editar um procedimento do catálogo. Documentação: docs/procedimentos.md
import { computed, ref } from 'vue'
import ProcedureSplit from './ProcedureSplit.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import ChipChoice from '@/components/global/ChipChoice.vue'
import FormInput from '@/components/global/FormInput.vue'
import MoneyField from '@/components/global/MoneyField.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { useToast } from '@/lib/toast'
import { useProceduresStore } from '@/stores/procedures'
import { formatCurrency } from '@/utils/format'
import { hasSameName, priceUnit } from '@/utils/procedureCatalog'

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
const submitError = ref('')
const errors = ref({}) // { name, price }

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
const price = computed(() => [formatCurrency(selectedProcedure.value.baseValue || 0), priceUnit(selectedProcedure.value)].filter(Boolean).join(' '))
const formSteps = computed(() => [
  { label: 'Dados', description: selectedProcedure.value.name.trim() || 'Nome e categoria' },
  ...(showPrice.value ? [{ label: 'Preço', description: selectedProcedure.value.baseValue > 0 ? price.value : 'Cobrança e custo' }] : []),
  { label: 'Revisão', description: 'Confirmar' },
])
const priceStep = computed(() => (showPrice.value ? 2 : 0))
const reviewStep = computed(() => formSteps.value.length)

const pricingOptions = [
  { value: 'FIXED', label: 'Preço fechado' },
  { value: 'UNIT', label: 'Por unidade' },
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

// Categorias já usadas, sugeridas embaixo do campo para manter os nomes iguais. Escrever filtra.
const categories = computed(() => {
  const used = [...new Set(props.catalog.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const typed = (selectedProcedure.value.category || '').trim().toLowerCase()
  const found = used.filter((name) => name.toLowerCase().includes(typed))
  return (used.some((name) => name.toLowerCase() === typed) ? used : found).slice(0, 8).map((name) => ({ value: name, label: name }))
})

const summary = computed(() => {
  const { name, category, description, costType, defaultCostValue, costPerUnitValue, professionalCommissionType, professionalCommissionValue, professionalCommissionFixedValue } = selectedProcedure.value
  const cost = costType === 'FIXED' ? defaultCostValue : costPerUnitValue
  return [
    { key: 'nome', label: 'Procedimento', value: name },
    { key: 'categoria', label: 'Categoria', value: (category || '').trim() },
    { key: 'descricao', label: 'Descrição', value: description },
    ...(showPrice.value ? [
      { key: 'preco', label: 'Preço', value: price.value },
      { key: 'custo', label: 'Custo', value: cost > 0 ? [formatCurrency(cost), priceUnit({ pricingType: costType })].filter(Boolean).join(' ') : 'Não informado' },
      { key: 'comissao', label: 'Comissão', value: { FIXED: formatCurrency(professionalCommissionFixedValue || 0), PERCENT: `${Number(professionalCommissionValue || 0).toLocaleString('pt-BR')}% do preço` }[professionalCommissionType] || 'Sem comissão' },
    ] : []),
  ]
})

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
  errors.value = {
    ...(step === 1 && !selectedProcedure.value?.name?.trim() && { name: 'Escreva o nome do procedimento.' }),
    ...(step === priceStep.value && selectedProcedure.value.baseValue <= 0 && { price: 'O valor deve ser maior que zero.' }),
  }
  return !Object.keys(errors.value).length
}

async function handleSave() {
  if (isSaving.value) return
  submitError.value = ''

  // Falta algo: volta para a etapa e mostra no campo.
  const missing = !selectedProcedure.value.name ? 1 : showPrice.value && selectedProcedure.value.baseValue <= 0 ? priceStep.value : 0
  if (missing) {
    currentStep.value = missing
    validateStep(missing)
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
      submitError.value = proceduresStore.error || 'Confira a internet e tente de novo.'
    } else {
      emit('saved', result.data)
    }
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <!-- Cabeçalho, etapas e rodapé vêm do padrão: docs/sidebar-etapas.md -->
  <StepDrawer
    v-model:step="currentStep"
    :title="selectedProcedure._id ? 'Editar procedimento' : 'Novo procedimento'"
    :subtitle="selectedProcedure._id ? 'Mude os dados e o preço.' : 'Dê um nome e diga como ele é cobrado.'"
    :steps="formSteps"
    :finish-label="selectedProcedure._id ? 'Salvar alterações' : 'Criar procedimento'"
    :finish-icon="stepIcon('tick')"
    :loading="isSaving"
    :error="submitError"
    error-title="Não foi possível salvar."
    :before-next="validateStep"
    @finish="handleSave"
    @close="emit('close')"
  >
    <template v-if="currentStep === 1">
      <PatientPanel title="Procedimento">
        <div class="form">
          <div>
            <FormInput v-model="selectedProcedure.name" label="Nome" placeholder="Ex.: Limpeza de pele" required :error="errors.name" :input-attrs="{ id: 'procedure-name', autofocus: true }" @update:model-value="errors = {}" />
            <p v-if="duplicatedName" class="help is-warning" role="status">Já existe um com esse nome. Dá para salvar assim; a categoria ajuda a diferenciar.</p>
          </div>
          <AppTextarea v-model="selectedProcedure.description" label="Descrição (opcional)" placeholder="O que é, como é feito" :rows="3" />
        </div>
      </PatientPanel>
      <PatientPanel title="Categoria" hint="opcional">
        <div class="form">
          <FormInput v-model="selectedProcedure.category" placeholder="Ex.: Injetáveis, Pele" :input-attrs="{ id: 'procedure-category', maxlength: 40, 'aria-label': 'Categoria' }" />
          <ChipChoice v-if="categories.length" v-model="selectedProcedure.category" :options="categories" label="Categorias já usadas" />
        </div>
      </PatientPanel>
    </template>

    <template v-else-if="currentStep === priceStep">
      <PatientPanel title="Preço">
        <div class="form">
          <ChipChoice v-model="selectedProcedure.pricingType" :options="pricingOptions" label="Como é cobrado" />
          <div class="fields"><MoneyField v-model="selectedProcedure.baseValue" :label="['Valor', priceUnit(selectedProcedure)].filter(Boolean).join(' ')" required :error="errors.price" @update:model-value="errors = {}" /></div>
        </div>
      </PatientPanel>
      <PatientPanel title="Custo e comissão" hint="para saber quanto sobra">
        <div class="fields">
          <StyledSelect v-model="selectedProcedure.costType" label="Como é o custo" :options="costTypeOptions" />
          <MoneyField v-if="selectedProcedure.costType === 'FIXED'" v-model="selectedProcedure.defaultCostValue" label="Custo" />
          <MoneyField v-else v-model="selectedProcedure.costPerUnitValue" :label="`Custo ${priceUnit({ pricingType: selectedProcedure.costType })}`" />
          <StyledSelect v-model="selectedProcedure.professionalCommissionType" label="Comissão" :options="commissionOptions" />
          <FormInput v-if="selectedProcedure.professionalCommissionType === 'PERCENT'" v-model="selectedProcedure.professionalCommissionValue" type="number" label="Comissão em %" :input-attrs="{ min: 0, max: 100, step: 0.1, inputmode: 'decimal' }" />
          <MoneyField v-else-if="selectedProcedure.professionalCommissionType === 'FIXED'" v-model="selectedProcedure.professionalCommissionFixedValue" label="Valor da comissão" />
        </div>
      </PatientPanel>
      <PatientPanel title="Para onde vai o preço"><ProcedureSplit class="procedure-create-split" :procedure="inCents(selectedProcedure)" /></PatientPanel>
    </template>

    <PatientPanel v-else title="Confira" flush><SummaryRows :rows="summary" /></PatientPanel>
  </StepDrawer>
</template>

<style scoped>
.form { display: grid; gap: var(--ds-space-4); }
.help { margin: 6px 0 0; font-size: var(--ds-font-sm); line-height: 1.4; color: var(--ds-text-muted); }
.is-warning { color: var(--ds-warning-text); }
</style>
