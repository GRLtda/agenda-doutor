<script setup>
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import { computed, ref, onMounted, watch } from 'vue'
import { Receipt, Plus, Check, Eye, Pencil, Send, Trash2, FileDown, Package, X } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import PatientTabHeader from '@/components/pages/pacientes/PatientTabHeader.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { useBudgetsStore } from '@/stores/budgets'
import { useCrmStore } from '@/stores/crm'
import { useToast } from 'vue-toastification'
import BudgetModal from '@/components/modals/BudgetModal.vue'
import BudgetDetailDrawer from '@/components/pages/orcamentos/BudgetDetailDrawer.vue'
import { BUDGET_STATUS as statusLabels, isBudgetExpired } from '@/utils/budgets'

const props = defineProps({
  patientId: {
    type: String,
    required: true,
  },
})

const { can } = usePermissions()
const { maskMoney, canSeeValues } = useMoneyMask()
const budgetsStore = useBudgetsStore()
const crmStore = useCrmStore()
const toast = useToast()

const showBudgetModal = ref(false)
const editingBudget = ref(null)
const sendingBudgetId = ref(null)
const whatsappUnavailableMessage = 'Não pode ser enviado agora. Vá em Marketing > Conexão e confira a conexão do WhatsApp.'
const canSendWhatsapp = computed(() => crmStore.status === 'connected')

onMounted(() => {
  if (props.patientId) {
    budgetsStore.fetchBudgetsByPatient(props.patientId)
  }
  crmStore.getInitialStatus()
})

watch(() => props.patientId, (newId) => {
  if (newId) {
    budgetsStore.clearBudgets()
    budgetsStore.fetchBudgetsByPatient(newId)
  }
})

const viewing = ref(null) // { budget, reject }
const deciding = ref(null)
const canEdit = (budget) => can('orcamentos.edit') && budget.status !== 'IMPORTED'

async function approve(budget) {
  // Vencido: os detalhes explicam o que falta.
  if (isBudgetExpired(budget)) {
    viewing.value = { budget, reject: false }
    return
  }
  deciding.value = budget._id
  const result = await budgetsStore.updateBudget(budget._id, { status: 'APPROVED' })
  deciding.value = null
  if (result.success) toast.success('Orçamento aprovado. Ele já pode ser importado no atendimento.')
  else toast.error(result.error)
}

function handleDecided(status) {
  viewing.value = null
  toast.success(status === 'APPROVED' ? 'Orçamento aprovado. Ele já pode ser importado no atendimento.' : 'Orçamento marcado como rejeitado.')
}

// Sem financeiro.valores: "*" no lugar do valor.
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

function handleCreateBudget() {
  editingBudget.value = null
  showBudgetModal.value = true
}

function handleEditBudget(budget) {
  if (budget.status === 'IMPORTED') {
    toast.warning('Orçamentos importados não podem ser editados.')
    return
  }
  editingBudget.value = budget
  showBudgetModal.value = true
}

function handleBudgetSaved() {
  showBudgetModal.value = false
  editingBudget.value = null
}

async function handleSendWhatsApp(budget) {
  if (!canSendWhatsapp.value) {
    toast.warning(whatsappUnavailableMessage)

    return
  }

  sendingBudgetId.value = budget._id
  const result = await budgetsStore.sendBudgetWhatsApp(budget._id)
  sendingBudgetId.value = null

  if (result.success) {
    // Quando o PDF não vai, a API avisa que seguiu só o texto.
    if (result.format === 'text') toast.info(result.message)
    else toast.success('Orçamento enviado pelo WhatsApp em PDF.')
  } else {
    toast.error(result.error)
  }
}

async function handleDeleteBudget(budget) {
  const warning = budget.status === 'IMPORTED' || budget.importedToAppointment
    ? ' Ele já foi importado para um atendimento: o que foi importado continua lá, mas o orçamento some.'
    : ''
  if (!confirm(`Tem certeza que deseja excluir o orçamento "${budget.name}"?${warning}`)) {
    return
  }

  const result = await budgetsStore.deleteBudget(budget._id)
  if (result.success) {
    toast.success('Orçamento excluído.')
  } else {
    toast.error(result.error)
  }
}

async function handleDownloadPdf(budget) {
  const result = await budgetsStore.downloadPdf(budget._id, budget.name)
  if (!result.success) {
    toast.error(result.error)
  }
}
</script>

<template>
  <div class="budgets-tab">
    <BudgetModal
      v-if="showBudgetModal"
      :patient-id="patientId"
      :budget="editingBudget"
      @close="showBudgetModal = false"
      @saved="handleBudgetSaved"
    />
    <BudgetDetailDrawer
      v-if="viewing"
      :budget="viewing.budget"
      :patient-id="patientId"
      :start-rejecting="viewing.reject"
      @close="viewing = null"
      @updated="handleDecided"
    />

    <PatientTabHeader
      :icon="Receipt"
      title="Orçamentos"
      subtitle="Propostas de valores para o paciente e o andamento de cada uma."
    >
      <template #actions>
        <AppButton v-if="can('orcamentos.edit')" @click="handleCreateBudget" variant="primary" size="sm">
          <Plus :size="16" />
          Criar Orçamento
        </AppButton>
      </template>
    </PatientTabHeader>

    <div v-if="budgetsStore.isLoading" class="loading-state">
      Carregando orçamentos...
    </div>

    <div v-else-if="budgetsStore.loadError" class="load-error" role="alert">
      <p>{{ budgetsStore.loadError }}</p>
      <AppButton variant="outline" size="sm" @click="budgetsStore.fetchBudgetsByPatient(patientId)">
        Tentar novamente
      </AppButton>
    </div>

    <ul v-else-if="budgetsStore.budgets.length > 0" class="budgets-list">
      <li v-for="budget in budgetsStore.budgets" :key="budget._id" class="budget-item">
        <div class="budget-main">
          <div class="budget-info">
            <div class="budget-header">
              <span class="budget-name">{{ budget.name }}</span>
              <span :class="['status-badge', statusLabels[budget.status]?.class]">
                {{ statusLabels[budget.status]?.text || 'Em análise' }}
              </span>
              <span v-if="isBudgetExpired(budget)" class="status-badge status-expired">Vencido</span>
            </div>
            <div class="budget-meta">
              <span class="meta-item">
                <Package :size="12" />
                {{ budget.procedures?.length || 0 }} procedimento(s)
              </span>
              <span class="meta-item">
                {{ formatDate(budget.createdAt) }}
              </span>
            </div>
          </div>

          <div class="budget-values">
            <div v-if="canSeeValues() && budget.totalDiscount > 0" class="discount-info">
              <span class="original-value">{{ formatCurrency(budget.totalOriginal) }}</span>
              <span class="discount-badge">-{{ formatCurrency(budget.totalDiscount) }}</span>
            </div>
            <span class="final-value">{{ formatCurrency(budget.totalFinal) }}</span>
          </div>
        </div>

        <!-- Desktop Actions -->
        <div class="budget-actions desktop-only">
          <button type="button" class="action-btn" title="Ver detalhes" aria-label="Ver detalhes" @click="viewing = { budget, reject: false }">
            <Eye :size="16" />
          </button>
          <button v-if="canEdit(budget) && budget.status !== 'APPROVED'" type="button" class="action-btn send-btn" title="Aprovar" aria-label="Aprovar" :disabled="deciding === budget._id" @click="approve(budget)">
            <Check :size="16" />
          </button>
          <button v-if="canEdit(budget) && budget.status !== 'REJECTED'" type="button" class="action-btn" title="Rejeitar" aria-label="Rejeitar" :disabled="deciding === budget._id" @click="viewing = { budget, reject: true }">
            <X :size="16" />
          </button>
          <button v-if="canEdit(budget)" type="button" class="action-btn" title="Editar" aria-label="Editar" @click="handleEditBudget(budget)">
            <Pencil :size="16" />
          </button>
          <button
            v-if="canSeeValues()"
            @click="handleDownloadPdf(budget)"
            class="action-btn"
            title="Baixar PDF"
          >
            <FileDown :size="16" />
          </button>
          <span v-if="can('orcamentos.edit') && can('marketing.enviar')" class="send-action-tooltip" :class="{ 'is-disabled': !canSendWhatsapp }">
            <button
              @click="handleSendWhatsApp(budget)"
              class="action-btn send-btn"
              aria-label="Enviar via WhatsApp"
              :disabled="sendingBudgetId === budget._id || !canSendWhatsapp"
            >
              <Send :size="16" />
            </button>
            <span v-if="!canSendWhatsapp" class="send-action-tooltip-content">
              {{ whatsappUnavailableMessage }}
            </span>
          </span>
          <button
            v-if="can('orcamentos.delete')"
            @click="handleDeleteBudget(budget)"
            class="action-btn delete-btn"
            title="Excluir"
            :disabled="budget.status === 'IMPORTED'"
          >
            <Trash2 :size="16" />
          </button>
        </div>

        <!-- Mobile Actions Menu -->
        <div class="mobile-only"><AppDropdownActions menu-width="200px">
          <template #default="{ close }">
            <button type="button" class="dropdown-item" @click="close(), viewing = { budget, reject: false }">
              <Eye :size="16" /><span>Ver detalhes</span>
            </button>
            <button v-if="canEdit(budget) && budget.status !== 'APPROVED'" type="button" class="dropdown-item" :disabled="deciding === budget._id" @click="close(), approve(budget)">
              <Check :size="16" /><span>Aprovar</span>
            </button>
            <button v-if="canEdit(budget) && budget.status !== 'REJECTED'" type="button" class="dropdown-item" @click="close(), viewing = { budget, reject: true }">
              <X :size="16" /><span>Rejeitar</span>
            </button>
            <button v-if="canEdit(budget)" type="button" class="dropdown-item" @click="close(), handleEditBudget(budget)">
              <Pencil :size="16" /><span>Editar</span>
            </button>
            <button
              v-if="canSeeValues()"
              @click="close(), handleDownloadPdf(budget)"
              class="dropdown-item"
            >
              <FileDown :size="16" />
              <span>Baixar PDF</span>
            </button>
            <span v-if="can('orcamentos.edit') && can('marketing.enviar')" class="dropdown-tooltip-wrapper" :class="{ 'is-disabled': !canSendWhatsapp }">
              <button
                @click="close(), handleSendWhatsApp(budget)"
                class="dropdown-item"
                :disabled="sendingBudgetId === budget._id || !canSendWhatsapp"
              >
                <Send :size="16" />
                <span>Enviar WhatsApp</span>
              </button>
              <span v-if="!canSendWhatsapp" class="send-action-tooltip-content dropdown-tooltip-content">
                {{ whatsappUnavailableMessage }}
              </span>
            </span>
            <button
              v-if="can('orcamentos.delete')"
              @click="close(), handleDeleteBudget(budget)"
              class="dropdown-item delete-item"
              :disabled="budget.status === 'IMPORTED'"
            >
              <Trash2 :size="16" />
              <span>Excluir</span>
            </button>
          </template>
        </AppDropdownActions></div>
      </li>
    </ul>

    <div v-else class="empty-state-card">
      <div class="empty-state-icon">
        <Receipt :size="40" />
      </div>
      <h4 class="empty-state-title">Nenhum orçamento cadastrado</h4>
      <p class="empty-state-text">
        {{ can('orcamentos.edit') ? 'Crie orçamentos para o paciente e envie diretamente via WhatsApp.' : 'Os orçamentos do paciente aparecerão aqui.' }}
      </p>
      <AppButton v-if="can('orcamentos.edit')" @click="handleCreateBudget" variant="primary" size="sm">
        <Plus :size="16" />
        Criar Orçamento
      </AppButton>
    </div>
  </div>
</template>

<style scoped>
.budgets-tab {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.load-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2rem;
  text-align: center;
  color: var(--ds-slate-500);
}

.loading-state {
  padding: 2rem;
  text-align: center;
  color: var(--ds-slate-500);
}

.budgets-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.budget-item {
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1rem 1.25rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  transition: all 0.2s ease;
  position: relative; /* Context for absolute dropdown */
}

.budget-item:hover {
  border-color: var(--ds-slate-300);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}

.budget-main {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex: 1;
  min-width: 0;
}

.budget-info {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  min-width: 0;
}

.budget-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap; /* Allow wrapping on small screens */
}

.budget-name {
  font-weight: 600;
  color: var(--ds-slate-900);
  font-size: 0.9375rem;
}

.status-badge {
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.6875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.025em;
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

.status-expired {
  background: var(--ds-red-100);
  color: var(--ds-red-600);
}

.status-imported {
  background: var(--ds-amber-100);
  color: var(--ds-amber-700);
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

.budget-values {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.125rem;
}

.discount-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.original-value {
  font-size: 0.75rem;
  color: var(--ds-slate-400);
  text-decoration: line-through;
}

.discount-badge {
  font-size: 0.6875rem;
  color: var(--ds-red-600);
  font-weight: 600;
}

.final-value {
  font-size: 1rem;
  font-weight: 700;
  color: var(--ds-slate-900);
}

.budget-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.action-btn {
  background: none;
  border: none;
  padding: 0.5rem;
  cursor: pointer;
  color: var(--ds-slate-500);
  border-radius: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.action-btn:hover:not(:disabled) {
  background: var(--ds-slate-100);
  color: var(--ds-slate-900);
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.action-btn.send-btn:hover:not(:disabled) {
  background: var(--ds-green-100);
  color: var(--ds-green-600);
}

.send-action-tooltip,
.dropdown-tooltip-wrapper {
  display: inline-flex;
  position: relative;
}

.send-action-tooltip-content {
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 6px;
  bottom: calc(100% + 0.5rem);
  box-shadow: 0 10px 25px rgba(15, 23, 42, 0.18);
  color: var(--ds-slate-700);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.35;
  max-width: 260px;
  opacity: 0;
  padding: 0.45rem 0.6rem;
  pointer-events: none;
  position: absolute;
  right: 0;
  text-align: center;
  transform: translateY(4px);
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
  visibility: hidden;
  width: 260px;
  z-index: 9999;
}

.send-action-tooltip-content::after {
  border: 5px solid transparent;
  border-top-color: var(--branco);
  content: '';
  position: absolute;
  right: 0.75rem;
  top: 100%;
}

.send-action-tooltip.is-disabled:hover .send-action-tooltip-content,
.dropdown-tooltip-wrapper.is-disabled:hover .send-action-tooltip-content {
  opacity: 1;
  transform: translateY(0);
  visibility: visible;
}

.action-btn.delete-btn:hover:not(:disabled) {
  background: var(--ds-red-50);
  color: var(--ds-red-600);
}

.empty-state-card {
  background: var(--ds-slate-50);
  border: 1px dashed var(--ds-slate-300);
  border-radius: 0.75rem;
  padding: 2rem;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.empty-state-icon {
  color: var(--ds-slate-400);
  margin-bottom: 0.5rem;
}

.empty-state-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--ds-slate-700);
  margin: 0;
}

.empty-state-text {
  font-size: 0.875rem;
  color: var(--ds-slate-500);
  margin: 0;
  max-width: 280px;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(-0.25rem); }
  to { opacity: 1; transform: translateY(0); }
}

.dropdown-tooltip-wrapper {
  width: 100%;
  flex-direction: column;
}

.dropdown-tooltip-content {
  position: static;
  display: none;
  width: auto;
  max-width: 100%;
  margin-top: .5rem;
  transform: none;
}

.dropdown-tooltip-wrapper.is-disabled:hover .dropdown-tooltip-content { display: block; }
.dropdown-tooltip-content::after { display: none; }

/* Responsiveness */
.mobile-only {
  display: none;
}

@media (max-width: 768px) {
  .desktop-only {
    display: none !important;
  }

  .mobile-only {
    display: block;
  }

  .budget-item {
    padding: 0.75rem;
  }

  .budget-main {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
  }

  .budget-values {
    width: 100%;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid var(--ds-slate-100);
    padding-top: 0.5rem;
    margin-top: 0.25rem;
  }

  .budget-meta {
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
  }
}
</style>
