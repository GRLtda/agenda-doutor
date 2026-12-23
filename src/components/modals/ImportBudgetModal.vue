<script setup>
import { useMoneyMask } from '@/composables/useMoneyMask'
import { ref, computed, onMounted, watch } from 'vue'
import { Download, Package, Receipt, Check } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import { useBudgetsStore } from '@/stores/budgets'
import { BUDGET_STATUS as statusLabels, formatDay, isBudgetExpired } from '@/utils/budgets'
import { useToast } from 'vue-toastification'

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
const LOAD_ERROR = 'Não foi possível carregar os orçamentos do paciente. Feche o painel e abra de novo em instantes.'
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

const steps = [{ label: 'Orçamento' }]

const { maskMoney } = useMoneyMask()
function formatCurrency(value) {
  return maskMoney(value, (v) => new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(v) || 0))
}

function formatDate(dateString) {
  if (!dateString) return ''
  return new Date(dateString).toLocaleDateString('pt-BR')
}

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
    subtitle="Selecione um orçamento para importar os procedimentos para este atendimento."
    :steps="steps"
    finish-label="Importar orçamento"
    :finish-icon="Download"
    retry-label="Tentar importar de novo"
    error-title="Não foi possível importar."
    :loading="isLoading"
    :finish-disabled="!selectedBudgetId || isLoading || (selectedExpired && !confirmExpired)"
    :error="submitError"
    @finish="handleImport"
    @close="$emit('close')"
  >
    <div class="import-body">
      <div v-if="budgetsStore.isLoading" class="loading-state">
        Carregando orçamentos...
      </div>

      <div v-else-if="loadError" class="empty-state" role="alert">
        <Receipt :size="40" />
        <p>{{ loadError }}</p>
      </div>

      <div v-else-if="availableBudgets.length === 0" class="empty-state">
        <Receipt :size="40" />
        <p>Nenhum orçamento disponível para importar.</p>
        <span class="hint">Orçamentos já importados ou rejeitados não aparecem nesta lista.</span>
      </div>

      <ul v-else class="budgets-list">
        <li
          v-for="budget in availableBudgets"
          :key="budget._id"
          :class="['budget-item', { selected: selectedBudgetId === budget._id }]"
          @click="selectBudget(budget._id)"
        >
          <div class="budget-checkbox">
            <div class="checkbox-indicator">
              <Check v-if="selectedBudgetId === budget._id" :size="14" />
            </div>
          </div>

          <div class="budget-content">
            <div class="budget-header">
              <span class="budget-name">{{ budget.name }}</span>
              <span :class="['status-badge', statusLabels[budget.status]?.class]">
                {{ statusLabels[budget.status]?.text || 'Em análise' }}
              </span>
              <span v-if="isBudgetExpired(budget)" class="status-badge status-rejected">Vencido em {{ formatDay(budget.validUntil) }}</span>
            </div>

            <div class="budget-meta">
              <span class="meta-item">
                <Package :size="12" />
                {{ budget.procedures?.length || 0 }} procedimento(s)
              </span>
              <span class="meta-item">{{ formatDate(budget.createdAt) }}</span>
            </div>

            <div class="budget-value">
              {{ formatCurrency(budget.totalFinal) }}
            </div>
          </div>
        </li>
      </ul>
      <FormInput
        v-if="selectedExpired"
        v-model="confirmExpired"
        type="checkbox"
        name="confirm-expired"
        label="Este orçamento está vencido. Confirmo que os valores ainda valem."
      />
    </div>
  </StepDrawer>
</template>

<style scoped>
.import-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.loading-state {
  padding: 2rem;
  text-align: center;
  color: var(--ds-slate-500);
}

.empty-state {
  padding: 2rem;
  text-align: center;
  color: var(--ds-slate-400);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.empty-state p {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--ds-slate-500);
}

.empty-state .hint {
  font-size: 0.75rem;
  color: var(--ds-slate-400);
}

.budgets-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.budget-item {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1rem;
  background: var(--ds-slate-50);
  border: 2px solid transparent;
  border-radius: 0.75rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.budget-item:hover {
  background: var(--ds-slate-100);
}

.budget-item.selected {
  background: var(--ds-brand-75);
  border-color: var(--ds-blue-500);
}

.budget-checkbox {
  flex-shrink: 0;
  padding-top: 0.125rem;
}

.checkbox-indicator {
  width: 20px;
  height: 20px;
  border: 2px solid var(--ds-slate-300);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--branco);
  transition: all 0.2s ease;
}

.budget-item.selected .checkbox-indicator {
  background: var(--ds-blue-500);
  border-color: var(--ds-blue-500);
  color: var(--branco);
}

.budget-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.budget-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.budget-name {
  font-weight: 600;
  color: var(--ds-slate-900);
  font-size: 0.9375rem;
}

.status-badge {
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.625rem;
  font-weight: 600;
  text-transform: uppercase;
}

.status-draft {
  background: var(--ds-slate-100);
  color: var(--ds-slate-500);
}

.status-sent {
  background: var(--ds-brand-100);
  color: var(--ds-brand-700);
}

.status-approved {
  background: var(--ds-emerald-100);
  color: var(--ds-emerald-600);
}

.status-rejected {
  background: var(--ds-red-100);
  color: var(--ds-red-600);
}

.budget-meta {
  display: flex;
  align-items: center;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--ds-slate-500);
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.budget-value {
  font-size: 1rem;
  font-weight: 700;
  color: var(--ds-slate-900);
  margin-top: 0.25rem;
}
</style>
