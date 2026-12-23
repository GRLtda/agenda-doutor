<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import {
  Calendar,
  CreditCard,
  DollarSign,
  FileText,
  Pencil,
  Plus,
  Repeat,
  Save,
  StickyNote,
  Tag,
  Trash2,
  User,
} from 'lucide-vue-next'
import VueDatePicker from '@vuepic/vue-datepicker'
import '@vuepic/vue-datepicker/dist/main.css'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import SearchableSelect from '@/components/global/SearchableSelect.vue'
import { useFinanceiroStore } from '@/stores/financeiro'
import { usePermissions } from '@/composables/usePermissions'
import { usePatientsStore } from '@/stores/patients'
import { localDateForApi } from '@/utils/financialDate'

const props = defineProps({
  tipo: {
    type: String,
    required: true,
    validator: (value) => ['RECEIVABLE', 'PAYABLE'].includes(value),
  },
  conta: {
    type: Object,
    default: null,
  },
  categorias: {
    type: Array,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: false,
  },
  // Recusa da API: por campo e geral.
  errors: {
    type: Object,
    default: () => ({}),
  },
  error: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['close', 'save'])
const financeiroStore = useFinanceiroStore()
const { can } = usePermissions()
const patientsStore = usePatientsStore()

const form = reactive({
  title: '',
  patientId: '',
  partyName: '',
  categoryId: '',
  amount: '',
  dueDate: '',
  competenceDate: '',
  expectedPaymentMethod: '',
  notes: '',
  recurrenceEnabled: false,
  recurrenceEndDate: '',
  recurrenceMonthsAhead: 12,
  applyToNext: false,
})

// Categoria que está sendo renomeada; null cria uma nova.
const renamingCategory = ref(null)
const showCategoryForm = ref(false)
const categoryError = ref('')
const patientSearchQuery = ref('')
const currentStep = ref(1)
const attemptedSteps = reactive({
  1: false,
  2: false,
  3: false,
})
let patientSearchTimeout = null
const newCategory = reactive({
  name: '',
})

const steps = [
  { label: 'Identificação', description: 'Dados básicos' },
  { label: 'Valores', description: 'Datas e pagamento' },
  { label: 'Detalhes', description: 'Recorrência e notas' },
]

const isEditing = computed(() => Boolean(props.conta?._id))
const title = computed(() => {
  if (isEditing.value) return 'Editar conta'
  return props.tipo === 'RECEIVABLE' ? 'Nova conta a receber' : 'Nova despesa'
})
const canUseRecurrence = computed(() => props.tipo === 'PAYABLE' && !isEditing.value)
const repeats = computed(() => isEditing.value && props.conta?.recurrence?.active === true)
const categoryType = computed(() => props.tipo === 'RECEIVABLE' ? 'REVENUE' : 'EXPENSE')
const isReceivable = computed(() => props.tipo === 'RECEIVABLE')

const fieldErrors = computed(() => {
  const amountCents = reaisToCents(form.amount)
  const partyName = isReceivable.value ? selectedPatientName() : form.partyName.trim()

  return {
    title: attemptedSteps[1] && !form.title.trim() ? 'Informe o título.' : apiErrors.value.title || '',
    categoryId: apiErrors.value.categoryId || '',
    patientId: attemptedSteps[1] && isReceivable.value && !form.patientId ? 'Selecione o paciente.' : apiErrors.value['party.patientId'] || '',
    partyName: attemptedSteps[1] && !isReceivable.value && !partyName ? 'Informe o fornecedor.' : apiErrors.value['party.name'] || '',
    amount: attemptedSteps[2] && amountCents <= 0 ? 'Informe um valor maior que zero.' : apiErrors.value.amountCents || '',
    dueDate: attemptedSteps[2] && !form.dueDate ? 'Informe o vencimento.' : apiErrors.value.dueDate || '',
  }
})

// Erro da API some quando o campo muda e leva à etapa em que ele está.
const apiErrors = ref({})
watch(() => props.errors, (errors) => {
  apiErrors.value = { ...errors }
  const keys = Object.keys(apiErrors.value)
  if (!keys.length) return
  if (keys.some((key) => key === 'title' || key === 'categoryId' || key.startsWith('party'))) currentStep.value = 1
  else if (keys.some((key) => ['amountCents', 'dueDate', 'competenceDate', 'expectedPaymentMethod'].includes(key))) currentStep.value = 2
  else currentStep.value = 3
})
watch(form, () => { apiErrors.value = {} })

const dueDatePickerModel = computed({
  get: () => parseLocalDate(form.dueDate),
  set: (value) => {
    form.dueDate = formatDateForApi(value)
  },
})

const competenceDatePickerModel = computed({
  get: () => parseLocalDate(form.competenceDate),
  set: (value) => {
    form.competenceDate = formatDateForApi(value)
  },
})

const recurrenceEndDatePickerModel = computed({
  get: () => parseLocalDate(form.recurrenceEndDate),
  set: (value) => {
    form.recurrenceEndDate = formatDateForApi(value)
  },
})

const categoryOptions = computed(() => [
  { label: 'Sem categoria', value: '' },
  ...props.categorias.map((categoria) => ({
    label: categoria.name,
    value: categoria._id || categoria.id,
    isDefault: categoria.isDefault,
    canDelete: !categoria.isDefault,
  })),
])

const patientOptions = computed(() => {
  const source = patientSearchQuery.value.trim().length > 0
    ? patientsStore.searchResults
    : patientsStore.allPatients
  const options = (source || []).map((patient) => ({
    value: patient._id,
    label: patient.name,
  }))

  const currentPatientId = getId(props.conta?.party?.patientId)
  const currentPatientName = getCurrentPatientName()
  if (currentPatientId && currentPatientName && !options.some((option) => option.value === currentPatientId)) {
    options.unshift({
      value: currentPatientId,
      label: currentPatientName,
    })
  }

  return options
})

const paymentOptions = [
  { label: 'Não informado', value: '' },
  { label: 'Dinheiro', value: 'DINHEIRO' },
  { label: 'PIX', value: 'PIX' },
  { label: 'Cartão de crédito', value: 'CARTAO_CREDITO' },
  { label: 'Cartão de débito', value: 'CARTAO_DEBITO' },
  { label: 'Boleto', value: 'BOLETO' },
  { label: 'Transferência', value: 'TRANSFERENCIA' },
  { label: 'Outro', value: 'OUTRO' },
]

const recurrenceWindowOptions = [
  { label: 'Proximos 6 meses', value: 6 },
  { label: 'Proximos 12 meses', value: 12 },
  { label: 'Proximos 24 meses', value: 24 },
  { label: 'Proximos 36 meses', value: 36 },
]

function dateForInput(value) {
  return localDateForApi(value)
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
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function centsToReais(value) {
  const cents = Number(value || 0)
  return (cents / 100).toFixed(2)
}

function reaisToCents(value) {
  const raw = String(value || '').trim()
  if (!raw) return 0
  const normalized = raw.includes(',')
    ? raw.replace(/\./g, '').replace(',', '.')
    : raw
  const numeric = Number(normalized)
  return Number.isFinite(numeric) ? Math.round(numeric * 100) : 0
}

function getId(value) {
  if (!value) return ''
  return typeof value === 'object' ? (value._id || value.id || '') : value
}

function getCurrentPatientName() {
  const patient = props.conta?.party?.patientId
  return typeof patient === 'object' ? (patient.name || props.conta?.party?.name || '') : (props.conta?.party?.name || '')
}

function resetForm() {
  form.title = props.conta?.title || ''
  form.patientId = getId(props.conta?.party?.patientId)
  form.partyName = props.conta?.party?.name || ''
  form.categoryId = props.conta?.categoryId?._id || props.conta?.categoryId || ''
  form.amount = props.conta ? centsToReais(props.conta.amountCents) : ''
  form.dueDate = dateForInput(props.conta?.dueDate)
  form.competenceDate = dateForInput(props.conta?.competenceDate || props.conta?.dueDate)
  form.expectedPaymentMethod = props.conta?.expectedPaymentMethod || ''
  form.notes = props.conta?.notes || ''
  form.recurrenceEnabled = false
  form.recurrenceEndDate = ''
  form.recurrenceMonthsAhead = 12
  form.applyToNext = false
  renamingCategory.value = null
  showCategoryForm.value = false
  categoryError.value = ''
  patientSearchQuery.value = ''
  newCategory.name = ''
  currentStep.value = 1
  attemptedSteps[1] = false
  attemptedSteps[2] = false
  attemptedSteps[3] = false
}

function openCategoryForm(option = null) {
  renamingCategory.value = option?.value || null
  newCategory.name = option?.label || ''
  categoryError.value = ''
  showCategoryForm.value = true
}

function closeCategoryForm() {
  showCategoryForm.value = false
  renamingCategory.value = null
  newCategory.name = ''
  categoryError.value = ''
}

async function saveCategory() {
  const name = newCategory.name.trim()
  if (name.length < 2) {
    categoryError.value = 'Informe um nome com pelo menos 2 caracteres.'
    return
  }

  categoryError.value = ''
  const result = renamingCategory.value
    ? await financeiroStore.updateCategoria(renamingCategory.value, { name })
    : await financeiroStore.createCategoria({ type: categoryType.value, name })

  if (!result.success) {
    categoryError.value = result.error
    return
  }

  if (!renamingCategory.value) form.categoryId = result.data?._id || ''
  closeCategoryForm()
}

async function deleteCategory(option) {
  if (!option?.value || option.isDefault) return
  const confirmed = window.confirm(`Excluir a categoria "${option.label}"?`)
  if (!confirmed) return

  categoryError.value = ''
  const result = await financeiroStore.deleteCategoria(option.value)
  if (!result.success) {
    categoryError.value = result.error
    return
  }

  if (form.categoryId === option.value) {
    form.categoryId = ''
  }
}

function handlePatientSearch(query) {
  patientSearchQuery.value = query || ''
  clearTimeout(patientSearchTimeout)

  if (!query) {
    patientSearchTimeout = setTimeout(() => {
      if (patientsStore.allPatients.length === 0 && !patientsStore.isLoading) {
        patientsStore.fetchAllPatients(1, 20)
      }
    }, 120)
    return
  }

  patientSearchTimeout = setTimeout(() => {
    patientsStore.searchPatients(query)
  }, 280)
}

function selectedPatientName() {
  return patientOptions.value.find((option) => option.value === form.patientId)?.label || form.partyName
}

function canAdvanceStep(step) {
  if (step === 1) {
    return !fieldErrors.value.title && !fieldErrors.value.patientId && !fieldErrors.value.partyName
  }

  if (step === 2) {
    return !fieldErrors.value.amount && !fieldErrors.value.dueDate
  }

  return true
}

// Bloqueia o Continuar da etapa (StepDrawer :before-next) e mostra os erros nos campos.
function validateStep(step) {
  attemptedSteps[step] = true
  return canAdvanceStep(step)
}

/** Mantém quem já estava na conta (ex.: repasse a profissional); só o nome é editável. */
function partyPayload(name) {
  if (isReceivable.value) return { type: 'PATIENT', name, patientId: form.patientId }
  const current = props.conta?.party
  if (!current?.type || current.type === 'PATIENT') return { type: 'SUPPLIER', name }
  const { type, document, phone } = current
  const userId = getId(current.userId)
  return { type, name, ...(document ? { document } : {}), ...(phone ? { phone } : {}), ...(userId ? { userId } : {}) }
}

function submit() {
  attemptedSteps[1] = true
  attemptedSteps[2] = true
  attemptedSteps[3] = true

  const amountCents = reaisToCents(form.amount)
  const partyName = isReceivable.value ? selectedPatientName() : form.partyName.trim()
  if (!form.title.trim() || !partyName || (isReceivable.value && !form.patientId)) {
    currentStep.value = 1
    return
  }
  if (!form.dueDate || amountCents <= 0) {
    currentStep.value = 2
    return
  }

  const payload = {
    type: props.tipo,
    title: form.title.trim(),
    amountCents,
    dueDate: form.dueDate,
    competenceDate: form.competenceDate || form.dueDate,
    party: partyPayload(partyName),
    source: {
      type: props.tipo === 'PAYABLE' ? 'EXPENSE' : 'MANUAL',
    },
    notes: form.notes?.trim() || undefined,
  }

  if (form.categoryId) payload.categoryId = form.categoryId
  if (form.expectedPaymentMethod) payload.expectedPaymentMethod = form.expectedPaymentMethod
  if (isEditing.value) {
    // Ao editar, `null` limpa o que a pessoa apagou. Tipo e origem não mudam.
    delete payload.type
    delete payload.source
    payload.categoryId = form.categoryId || null
    payload.expectedPaymentMethod = form.expectedPaymentMethod || null
    payload.notes = form.notes?.trim() || null
    payload.scope = repeats.value && form.applyToNext ? 'FUTURE' : 'ONE'
  }
  if (canUseRecurrence.value && form.recurrenceEnabled) {
    payload.recurrence = {
      enabled: true,
      frequency: 'MONTHLY',
      monthsAhead: Number(form.recurrenceMonthsAhead) || 12,
    }
    if (form.recurrenceEndDate) payload.recurrence.endDate = form.recurrenceEndDate
  }

  emit('save', payload)
}

watch(() => props.conta, resetForm, { immediate: true })
watch(() => props.tipo, resetForm)

onMounted(() => {
  if (isReceivable.value && patientsStore.allPatients.length === 0) {
    patientsStore.fetchAllPatients(1, 20)
  }
})
</script>

<template>
  <!-- Cabeçalho, etapas e rodapé vêm do padrão: docs/sidebar-etapas.md -->
  <StepDrawer
    v-model:step="currentStep"
    size="xl"
    :title="title"
    :subtitle="tipo === 'RECEIVABLE' ? 'Receita prevista ou em aberto.' : 'Despesa prevista ou em aberto.'"
    :steps="steps"
    :finish-label="isEditing ? 'Salvar alterações' : 'Adicionar'"
    :finish-icon="Save"
    :loading="loading"
    :error="error"
    error-title="Não foi possível salvar a conta."
    :before-next="validateStep"
    @finish="submit"
    @close="$emit('close')"
  >
    <form class="finance-form" @submit.prevent="submit">
      <div class="drawer-body-content">
        <div v-show="currentStep === 1" class="step-content">
          <section class="form-section">
          <div class="form-group">
            <label class="form-label">
              <FileText :size="14" />
              Título <span class="required-asterisk">*</span>
            </label>
            <input
              v-model="form.title"
              class="form-input"
              :class="{ 'has-error': fieldErrors.title }"
              type="text"
              placeholder="Ex: Consulta particular"
              required
            />
            <span v-if="fieldErrors.title" class="field-error">{{ fieldErrors.title }}</span>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label">
                <User :size="14" />
                {{ tipo === 'RECEIVABLE' ? 'Paciente' : 'Fornecedor' }}
                <span class="required-asterisk">*</span>
              </label>
              <SearchableSelect
                v-if="isReceivable"
                v-model="form.patientId"
                :options="patientOptions"
                :loading="patientsStore.isLoading"
                :search-value="patientSearchQuery"
                :error="Boolean(fieldErrors.patientId)"
                empty-label="Buscar paciente"
                required
                @search="handlePatientSearch"
              />
              <input
                v-else
                v-model="form.partyName"
                class="form-input"
                :class="{ 'has-error': fieldErrors.partyName }"
                type="text"
                placeholder="Nome do fornecedor"
                required
              />
              <span v-if="fieldErrors.patientId" class="field-error">{{ fieldErrors.patientId }}</span>
              <span v-if="fieldErrors.partyName" class="field-error">{{ fieldErrors.partyName }}</span>
            </div>
            <div class="form-group">
              <label class="form-label">
                <Tag :size="14" />
                Categoria
              </label>
              <StyledSelect
                v-model="form.categoryId"
                :options="categoryOptions"
                placeholder="Sem categoria"
              >
                <template v-if="can('financeiro.create') || showCategoryForm" #footer>
                  <div class="category-select-footer">
                    <button
                      v-if="!showCategoryForm"
                      type="button"
                      class="category-footer-action"
                      @click.stop="openCategoryForm()"
                    >
                      <Plus :size="14" />
                      Criar nova categoria
                    </button>

                    <div v-else class="category-footer-form">
                      <input
                        v-model="newCategory.name"
                        class="category-footer-input"
                        type="text"
                        placeholder="Nome da categoria"
                        @keydown.enter.prevent="saveCategory"
                      />
                      <div class="category-footer-actions">
                        <button
                          type="button"
                          class="category-footer-save"
                          :disabled="financeiroStore.loadingCategorias"
                          @click.stop="saveCategory"
                        >
                          {{ renamingCategory ? 'Renomear' : 'Criar' }}
                        </button>
                        <button type="button" class="category-footer-cancel" @click.stop="closeCategoryForm">
                          Cancelar
                        </button>
                      </div>
                      <span v-if="categoryError" class="inline-error">{{ categoryError }}</span>
                    </div>
                  </div>
                </template>
                <template #option-action="{ option }">
                  <button
                    v-if="option.canDelete && can('financeiro.edit')"
                    type="button"
                    class="category-option-delete category-option-rename"
                    title="Renomear categoria"
                    :aria-label="`Renomear ${option.label}`"
                    @mousedown.prevent.stop="openCategoryForm(option)"
                  >
                    <Pencil :size="13" />
                  </button>
                  <button
                    v-if="option.canDelete && can('financeiro.delete')"
                    type="button"
                    class="category-option-delete"
                    title="Excluir categoria"
                    @mousedown.prevent.stop="deleteCategory(option)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </template>
              </StyledSelect>
              <span v-if="categoryError && !showCategoryForm" class="inline-error">{{ categoryError }}</span>
              <span v-if="fieldErrors.categoryId" class="field-error">{{ fieldErrors.categoryId }}</span>
            </div>
          </div>
          </section>
        </div>

        <div v-show="currentStep === 2" class="step-content">
          <section class="form-section">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">
                <DollarSign :size="14" />
                Valor <span class="required-asterisk">*</span>
              </label>
              <input
                v-model="form.amount"
                class="form-input"
                :class="{ 'has-error': fieldErrors.amount }"
                type="number"
                min="0"
                step="0.01"
                placeholder="0,00"
                required
              />
              <span v-if="fieldErrors.amount" class="field-error">{{ fieldErrors.amount }}</span>
            </div>
            <div class="form-group">
              <label class="form-label">
                <Calendar :size="14" />
                Vencimento <span class="required-asterisk">*</span>
              </label>
              <VueDatePicker
                :model-value="dueDatePickerModel"
                @update:model-value="dueDatePickerModel = $event"
                class="date-picker-field"
                :class="{ 'has-error': fieldErrors.dueDate }"
                :enable-time-picker="false"
                locale="pt-BR"
                format="dd/MM/yyyy"
                placeholder="dd/mm/aaaa"
                auto-apply
                teleport="body"
                :z-index="12000"
                :clearable="false"
                :hide-input-icon="true"
              />
              <span v-if="fieldErrors.dueDate" class="field-error">{{ fieldErrors.dueDate }}</span>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label">
                <Calendar :size="14" />
                Competência
              </label>
              <VueDatePicker
                :model-value="competenceDatePickerModel"
                @update:model-value="competenceDatePickerModel = $event"
                class="date-picker-field"
                :enable-time-picker="false"
                locale="pt-BR"
                format="dd/MM/yyyy"
                placeholder="dd/mm/aaaa"
                auto-apply
                teleport="body"
                :z-index="12000"
                :hide-input-icon="true"
              />
            </div>
            <div class="form-group">
              <label class="form-label">
                <CreditCard :size="14" />
                Forma prevista
              </label>
              <StyledSelect
                v-model="form.expectedPaymentMethod"
                :options="paymentOptions"
                placeholder="Não informado"
              />
            </div>
          </div>
          </section>
        </div>

        <div v-show="currentStep === 3" class="step-content">
          <section class="form-section">
            <FormInput
              v-if="repeats"
              v-model="form.applyToNext"
              type="checkbox"
              name="apply-to-next"
              label="Aplicar também às próximas contas desta repetição"
            />

            <div v-if="canUseRecurrence" class="recurrence-inline" :class="{ 'is-active': form.recurrenceEnabled }">
              <div class="recurrence-head">
                <button type="button" class="recurrence-toggle" @click="form.recurrenceEnabled = !form.recurrenceEnabled">
                  <span class="mini-switch" :class="{ 'is-on': form.recurrenceEnabled }"></span>
                  <span class="recurrence-label">
                    <Repeat :size="15" />
                    Repetir todo mês
                  </span>
                </button>
                <span class="recurrence-helper">
                  Gere despesas mensais automaticamente.
                </span>
              </div>

              <div v-if="form.recurrenceEnabled" class="recurrence-options">
                <StyledSelect
                  v-model="form.recurrenceMonthsAhead"
                  :options="recurrenceWindowOptions"
                  placeholder="Proximos 12 meses"
                  dropdown-direction="up"
                />
                <VueDatePicker
                  :model-value="recurrenceEndDatePickerModel"
                  @update:model-value="recurrenceEndDatePickerModel = $event"
                  class="date-picker-field recurrence-date"
                  :enable-time-picker="false"
                  locale="pt-BR"
                  format="dd/MM/yyyy"
                  placeholder="Sem data final"
                  auto-apply
                  teleport="body"
                  :z-index="12000"
                  :hide-input-icon="true"
                />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">
                <StickyNote :size="14" />
                Observações
              </label>
              <textarea v-model="form.notes" class="form-textarea" rows="4" placeholder="Informações internas"></textarea>
            </div>
          </section>
        </div>
      </div>
    </form>

  </StepDrawer>
</template>

<style scoped>
.drawer-body-content,
.finance-form {
  display: flex;
  flex-direction: column;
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

.form-section {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-row {
  display: flex;
  gap: 1rem;
}

.form-group {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.form-label {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  color: var(--ds-slate-700);
  font-size: 0.8125rem;
  font-weight: 600;
}

.inline-error {
  color: var(--ds-red-600);
  font-size: 0.78rem;
  font-weight: 600;
}

.field-error {
  color: var(--ds-red-600);
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.25;
}

.category-select-footer {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.category-footer-action {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  border: 0;
  border-radius: 0.55rem;
  background: var(--ds-slate-50);
  color: var(--azul-principal);
  cursor: pointer;
  font-size: 0.84rem;
  font-weight: 700;
  padding: 0.62rem 0.75rem;
  text-align: left;
}

.category-footer-action:hover {
  background: var(--ds-brand-75);
}

.category-footer-form {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.category-footer-input {
  width: 100%;
  height: 38px;
  border: 1px solid var(--ds-slate-300);
  border-radius: 0.55rem;
  color: var(--ds-slate-900);
  font: inherit;
  padding: 0 0.75rem;
}

.category-footer-input:focus {
  outline: none;
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.1);
}

.category-footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.45rem;
}

.category-footer-save,
.category-footer-cancel {
  border: 0;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.8rem;
  font-weight: 700;
  min-height: 30px;
  padding: 0 0.65rem;
}

.category-footer-save {
  background: var(--azul-principal);
  color: var(--branco);
}

.category-footer-save:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.category-footer-cancel {
  background: transparent;
  color: var(--ds-slate-500);
}

.category-footer-cancel:hover {
  background: var(--ds-slate-100);
  color: var(--ds-slate-900);
}

.category-option-delete {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 0.45rem;
  background: transparent;
  color: var(--ds-slate-400);
  cursor: pointer;
  flex-shrink: 0;
  opacity: 0.76;
}

.category-option-rename:hover {
  background: var(--ds-slate-100);
  color: var(--ds-slate-700);
}
.category-option-delete:not(.category-option-rename):hover {
  background: var(--ds-red-100);
  color: var(--ds-red-600);
  opacity: 1;
}

.recurrence-inline {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--ds-slate-100);
  border-radius: 0.75rem;
  background: var(--ds-slate-50);
}

.recurrence-inline.is-active {
  border-color: rgba(0, 87, 255, 0.28);
  background: var(--ds-slate-50);
}

.recurrence-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-width: 0;
}

.recurrence-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ds-slate-500);
  cursor: pointer;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 700;
  padding: 0;
}

.recurrence-toggle:hover,
.recurrence-inline.is-active .recurrence-toggle {
  color: var(--ds-slate-900);
}

.mini-switch {
  width: 30px;
  height: 18px;
  border-radius: 999px;
  background: var(--ds-slate-300);
  position: relative;
  transition: background 0.18s ease;
}

.mini-switch::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: var(--branco);
  transition: transform 0.18s ease;
}

.mini-switch.is-on {
  background: var(--azul-principal);
}

.mini-switch.is-on::after {
  transform: translateX(12px);
}

.recurrence-label {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.recurrence-helper {
  color: var(--ds-slate-500);
  font-size: 0.8125rem;
  line-height: 1.35;
  text-align: right;
}

.recurrence-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  align-items: center;
}

.recurrence-options :deep(.form-group) {
  margin: 0;
}

.recurrence-date :deep(.dp__input) {
  min-height: var(--ds-control-height);
  border-radius: var(--ds-radius-control);
  font-size: 0.86rem;
}

.required-asterisk {
  color: var(--ds-red-600);
}

.form-input,
.form-textarea {
  width: 100%;
  border: 1px solid var(--ds-slate-300);
  border-radius: 0.75rem;
  background: var(--branco);
  color: var(--ds-slate-900);
  font-family: inherit;
  font-size: 0.9375rem;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.form-input {
  height: 44px;
  padding: 0.75rem 1rem;
}

.form-textarea {
  min-height: 90px;
  padding: 0.75rem 1rem;
  resize: none;
}

.form-input:focus,
.form-textarea:focus {
  outline: none;
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-input.has-error,
.form-textarea.has-error {
  border-color: var(--ds-red-600);
  box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.08);
}


.date-picker-field :deep(.dp__main) {
  width: 100%;
}

.date-picker-field :deep(.dp__input_wrap) {
  width: 100%;
}

.date-picker-field :deep(.dp__input) {
  min-height: 44px;
  border: 1px solid var(--ds-slate-300);
  border-radius: 0.75rem;
  color: var(--ds-slate-900);
  font-family: inherit;
  font-size: 0.9375rem;
  padding-left: 1rem;
  padding-right: 1rem;
  padding-top: 0;
  padding-bottom: 0;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.date-picker-field :deep(.dp__input:hover) {
  border-color: var(--ds-slate-400);
}

.date-picker-field :deep(.dp__input_focus) {
  border-color: var(--azul-principal);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.date-picker-field.has-error :deep(.dp__input) {
  border-color: var(--ds-red-600);
  box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.08);
}

.date-picker-field :deep(.dp__input_icon) {
  display: none;
}

input[type=number]::-webkit-inner-spin-button,
input[type=number]::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

input[type=number] {
  -moz-appearance: textfield;
  appearance: none;
}

@media (max-width: 768px) {
  .form-row {
    flex-direction: column;
  }

  .recurrence-inline {
    align-items: stretch;
    flex-direction: column;
  }

  .recurrence-head {
    align-items: flex-start;
    flex-direction: column;
    gap: 0.5rem;
  }

  .recurrence-helper {
    text-align: left;
  }

  .recurrence-options {
    grid-template-columns: 1fr;
    width: 100%;
  }

  .recurrence-toggle {
    justify-content: flex-start;
  }
}
</style>
