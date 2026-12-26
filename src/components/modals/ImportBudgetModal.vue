<script setup>
import { useMoneyMask } from '@/composables/useMoneyMask'
import { ref, computed, onMounted, watch } from 'vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import MoneyLines from '@/components/global/MoneyLines.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import StatusPill from '@/components/global/StatusPill.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { useBudgetsStore } from '@/stores/budgets'
import { BUDGET_STATUS as statusLabels, formatDay, isBudgetExpired, toCents } from '@/utils/budgets'
import { useToast } from '@/lib/toast'
import { formatDate as formatShortDate } from '@/utils/format'
import { formatCurrency as formatMoney } from '@/utils/format'

// Painel de etapa única no padrão das sidebars (StepDrawer, sem barras de etapa).
// Documentação: docs/sidebar-etapas.md e docs/atendimento.md#aba-procedimentos.
const props = defineProps({
  patientId: {
    type: String,
    required: true,
  },
  appointmentId: {
    type: String,
    required: true,
  },
  // Orçamento já marcado ao abrir (o "Importar" do aviso de orçamento aprovado).
  initialBudgetId: {
    type: String,
    default: null,
  },
})

const emit = defineEmits(['close', 'imported'])

const budgetsStore = useBudgetsStore()
const toast = useToast()

const isLoading = ref(false)
const selectedBudgetId = ref(props.initialBudgetId)
const submitError = ref('')
const loadError = ref('')

// Falhas ao listar e ao importar ficam no próprio painel (lista e faixa do rodapé), nunca em toast.
const LOAD_ERROR = 'Não foi possível carregar os orçamentos do paciente. Tente de novo em instantes.'
const IMPORT_ERROR = 'O orçamento não foi importado e nenhum procedimento foi adicionado. Tente de novo.'

async function loadBudgets() {
  loadError.value = ''
  const result = await budgetsStore.fetchBudgetsByPatient(props.patientId)
  if (!result.success) loadError.value = LOAD_ERROR
}

onMounted(loadBudgets)

const availableBudgets = computed(() => {
  return budgetsStore.budgets.filter(b => !['IMPORTED', 'REJECTED'].includes(b.status))
})
// Vencido só entra depois de a pessoa confirmar que o preço ainda vale.
const confirmExpired = ref(false)
const selectedExpired = computed(() => isBudgetExpired(availableBudgets.value.find((b) => b._id === selectedBudgetId.value)))
watch(selectedBudgetId, () => { confirmExpired.value = false })

const { maskMoney, canSeeValues } = useMoneyMask()
const formatCurrency = (value) => maskMoney(value, formatMoney)

const count = (total) => `${total} ${total === 1 ? 'procedimento' : 'procedimentos'}`
const options = computed(() => availableBudgets.value.map((budget) => ({
  value: budget._id,
  label: budget.name,
  detail: [count(budget.procedures?.length || 0), formatShortDate(budget.createdAt, '')].filter(Boolean).join(', '),
  total: formatCurrency(budget.totalFinal),
  status: isBudgetExpired(budget) ? `Venceu em ${formatDay(budget.validUntil)}` : statusLabels[budget.status]?.text || 'Em análise',
  tone: isBudgetExpired(budget) ? 'danger' : budget.status === 'APPROVED' ? 'success' : 'neutral',
})))
const selectedBudget = computed(() => availableBudgets.value.find((budget) => budget._id === selectedBudgetId.value))
// Desconto dado no orçamento inteiro: sem esta linha, a soma dos itens não fecha com o total.
const totalDiscount = computed(() => {
  const { procedures = [], totalFinal } = selectedBudget.value || {}
  return canSeeValues() ? (procedures.reduce((sum, line) => sum + toCents(line.finalValue), 0) - toCents(totalFinal)) / 100 : 0
})
const contents = computed(() => [
  ...(selectedBudget.value?.procedures || []).map((line, index) => ({ key: line._id || index, label: line.quantity > 1 ? `${line.name} (${Number(line.quantity).toLocaleString('pt-BR')})` : line.name, value: formatCurrency(line.finalValue) })),
  ...(totalDiscount.value > 0 ? [{ key: 'discount', label: 'Desconto no total', value: formatCurrency(totalDiscount.value), isLess: true }] : []),
  { key: 'total', label: 'Total', value: formatCurrency(selectedBudget.value?.totalFinal), isTotal: true },
])
function selectBudget(budgetId) {
  selectedBudgetId.value = selectedBudgetId.value === budgetId ? null : budgetId
  submitError.value = ''
}

async function handleImport() {
  if (!selectedBudgetId.value || isLoading.value) return

  isLoading.value = true
  submitError.value = ''
  const result = await budgetsStore.importBudgetToAppointment(
    selectedBudgetId.value,
    props.appointmentId,
    { confirmExpired: confirmExpired.value },
  )
  isLoading.value = false

  if (result.success) {
    toast.success(`Orçamento importado! ${result.data?.proceduresAdded || ''} procedimento(s) adicionado(s).`)
    emit('imported', result.data)
    emit('close')
  } else {
    // O motivo (atendimento finalizado, outro paciente etc.) vem da API.
    submitError.value = result.error || IMPORT_ERROR
  }
}
</script>

<template>
  <StepDrawer
    title="Importar orçamento"
    subtitle="Os procedimentos dele entram neste atendimento."
    size="lg"
    finish-label="Importar orçamento"
    :finish-icon="stepIcon('download')"
    retry-label="Tentar importar de novo"
    error-title="Não foi possível importar."
    :loading="isLoading"
    :finish-disabled="!selectedBudgetId || isLoading || (selectedExpired && !confirmExpired)"
    :error="submitError"
    @finish="handleImport"
    @close="$emit('close')"
  >
    <PatientPanel title="Orçamentos do paciente" flush>
      <ChoiceList
        :model-value="selectedBudgetId"
        clearable
        :options="options"
        label="Orçamentos do paciente"
        placeholder="Buscar orçamento"
        :loading="budgetsStore.isLoading"
        :failure="loadError"
        empty="Nenhum orçamento para importar. Os já importados e os rejeitados não aparecem aqui."
        @update:model-value="selectBudget($event || selectedBudgetId)"
        @retry="loadBudgets"
      >
        <template #after="{ option }"><span class="side"><b>{{ option.total }}</b><StatusPill :tone="option.tone">{{ option.status }}</StatusPill></span></template>
      </ChoiceList>
    </PatientPanel>

    <PatientPanel v-if="selectedBudget" title="O que entra no atendimento" flush>
      <MoneyLines :rows="contents" />
      <div v-if="selectedExpired" class="expired">
        <FormInput v-model="confirmExpired" type="checkbox" name="confirm-expired" label="Este orçamento está vencido. Confirmo que os valores ainda valem." />
      </div>
    </PatientPanel>
  </StepDrawer>
</template>

<style scoped>
.side { display: grid; justify-items: end; gap: var(--ds-space-1); }
b { font-weight: 600; font-variant-numeric: tabular-nums; }
.expired { padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.expired > * { margin: 0; }
@media (max-width: 640px) { .expired { padding-inline: var(--ds-space-3); } }
</style>
