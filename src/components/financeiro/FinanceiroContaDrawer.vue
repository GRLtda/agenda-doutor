<script setup>
// Criar e editar conta a pagar ou a receber. Documentação: docs/financeiro-contas.md
import { computed, onMounted, reactive, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDateField from '@/components/global/AppDateField.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import FormInput from '@/components/global/FormInput.vue'
import MoneyField from '@/components/global/MoneyField.vue'
import RowTool from '@/components/global/RowTool.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import SwitchRow from '@/components/global/SwitchRow.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { useFinanceiroStore } from '@/stores/financeiro'
import { usePermissions } from '@/composables/usePermissions'
import { usePatientsStore } from '@/stores/patients'
import { localDateForApi } from '@/utils/financialDate'
import { formatCents } from '@/utils/cents'
import { phoneLabel } from '@/utils/patientSituation'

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
const categoryToDelete = ref(null)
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

const categoryOptions = computed(() => [
  { label: 'Sem categoria', value: '' },
  ...props.categorias.map((categoria) => ({
    label: categoria.name,
    value: categoria._id || categoria.id,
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
    detail: phoneLabel(patient),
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
  { label: 'Próximos 6 meses', value: 6 },
  { label: 'Próximos 12 meses', value: 12 },
  { label: 'Próximos 24 meses', value: 24 },
  { label: 'Próximos 36 meses', value: 36 },
]

function dateForInput(value) {
  return localDateForApi(value)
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

  categoryError.value = ''
  const result = await financeiroStore.deleteCategoria(option.value)
  categoryToDelete.value = null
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

// Depois de escolhido, o paciente fica sozinho à vista; "Trocar" reabre a busca.
const pickedPatient = computed(() => patientOptions.value.find(({ value }) => value === form.patientId))
function changePatient() {
  form.patientId = ''
  handlePatientSearch('')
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

// Campo em reais por cima do texto que a conta guarda.
const amount = computed({ get: () => reaisToCents(form.amount) / 100, set: value => { form.amount = value ? value.toFixed(2) : '' } })
const formatDay = value => value.split('-').reverse().join('/')
const labelOf = (options, wanted) => (wanted ? options.find(({ value }) => value === wanted)?.label : '')
const isReady = computed(() => Boolean(form.dueDate) && amount.value > 0)
const steps = computed(() => [
  { label: 'Identificação', description: form.title.trim() || 'O que é e de quem' },
  { label: 'Valores', description: isReady.value ? `${formatCents(reaisToCents(form.amount))}, ${formatDay(form.dueDate).slice(0, 5)}` : 'Quanto e quando' },
  { label: 'Conferir', description: form.recurrenceEnabled ? 'Todo mês' : canUseRecurrence.value ? 'Repetição e observações' : 'Resumo e observações' },
])
const summary = computed(() => [
  { key: 'conta', label: 'Conta', value: form.title.trim() },
  { key: 'pessoa', label: isReceivable.value ? 'Paciente' : 'Fornecedor', value: isReceivable.value ? selectedPatientName() : form.partyName.trim() },
  { key: 'valor', label: 'Valor', value: formatCents(reaisToCents(form.amount)) },
  { key: 'vencimento', label: 'Vencimento', value: formatDay(form.dueDate) },
  { key: 'competencia', label: 'Competência', value: form.competenceDate !== form.dueDate && formatDay(form.competenceDate) },
  { key: 'categoria', label: 'Categoria', value: labelOf(categoryOptions.value, form.categoryId) },
  { key: 'forma', label: 'Forma prevista', value: labelOf(paymentOptions, form.expectedPaymentMethod) },
])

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
    :title="title"
    :subtitle="tipo === 'RECEIVABLE' ? 'Receita prevista ou em aberto.' : 'Despesa prevista ou em aberto.'"
    :steps="steps"
    :finish-label="isEditing ? 'Salvar alterações' : 'Adicionar'"
    :finish-icon="stepIcon('tick')"
    :loading="loading"
    :error="error"
    error-title="Não foi possível salvar a conta."
    :before-next="validateStep"
    @finish="submit"
    @close="$emit('close')"
  >
    <template v-if="currentStep === 1">
      <PatientPanel title="Conta">
        <div class="fields">
          <FormInput v-model="form.title" :class="{ wide: isReceivable }" label="Título" :placeholder="isReceivable ? 'Ex.: Consulta particular' : 'Ex.: Aluguel'" required :error="fieldErrors.title" />
          <FormInput v-if="!isReceivable" v-model="form.partyName" label="Fornecedor" placeholder="Nome do fornecedor" required :error="fieldErrors.partyName" />
        </div>
      </PatientPanel>

      <PatientPanel v-if="isReceivable" title="Paciente" flush>
        <div v-if="pickedPatient" class="picked">
          <PatientInitials :name="pickedPatient.label" :size="40" />
          <span><strong>{{ pickedPatient.label }}</strong><small v-if="pickedPatient.detail">{{ pickedPatient.detail }}</small></span>
          <AppButton size="sm" variant="outline" @click="changePatient">Trocar</AppButton>
        </div>
        <ChoiceList
          v-else
          v-model="form.patientId"
          class="patients"
          remote
          :options="patientOptions"
          label="Paciente"
          placeholder="Buscar por nome ou telefone"
          :loading="patientsStore.isLoading"
          :failure="patientsStore.error || ''"
          empty="Nenhum paciente cadastrado ainda."
          :error="fieldErrors.patientId"
          @search="handlePatientSearch"
          @retry="patientSearchQuery ? handlePatientSearch(patientSearchQuery) : patientsStore.fetchAllPatients(1, 20)"
        >
          <template #before="{ option }"><PatientInitials :name="option.label" :size="36" /></template>
          <template #waiting><AppSkeleton width="36px" height="36px" border-radius="50%" /></template>
        </ChoiceList>
      </PatientPanel>

      <PatientPanel title="Categoria" flush>
        <template v-if="can('financeiro.create') && !showCategoryForm" #actions><AppButton size="sm" variant="outline" @click="openCategoryForm()"><AnimatedIcon name="add" :size="16" />Nova</AppButton></template>
        <div v-if="showCategoryForm" class="category-form">
          <FormInput v-model="newCategory.name" :label="renamingCategory ? 'Novo nome da categoria' : 'Nome da categoria'" :error="categoryError" :input-attrs="{ onKeydown: event => { if (event.key === 'Enter') saveCategory() } }" />
          <div><AppButton size="sm" variant="outline" @click="closeCategoryForm">Cancelar</AppButton><AppButton size="sm" variant="primary" :loading="financeiroStore.loadingCategorias" @click="saveCategory">{{ renamingCategory ? 'Renomear' : 'Criar' }}</AppButton></div>
        </div>
        <ChoiceList v-else v-model="form.categoryId" class="categories" :options="categoryOptions" label="Categoria" placeholder="Buscar categoria" :search-from="8" :error="categoryError || fieldErrors.categoryId">
          <template #after="{ option }">
            <RowTool v-if="option.canDelete && can('financeiro.edit')" icon="edit" :label="`Renomear ${option.label}`" @click.prevent="openCategoryForm(option)" />
            <RowTool v-if="option.canDelete && can('financeiro.delete')" icon="trash" class="erase" :label="`Excluir ${option.label}`" @click.prevent="categoryToDelete = option" />
          </template>
        </ChoiceList>
      </PatientPanel>
    </template>

    <PatientPanel v-if="currentStep === 2" title="Valor e datas">
      <div class="fields">
        <MoneyField v-model="amount" label="Valor" required :error="fieldErrors.amount" />
        <StyledSelect v-model="form.expectedPaymentMethod" label="Forma prevista" :options="paymentOptions" />
        <AppDateField v-model="form.dueDate" label="Vencimento" required :error="fieldErrors.dueDate" />
        <div>
          <AppDateField v-model="form.competenceDate" label="Competência" :error="apiErrors.competenceDate" />
          <p class="help">Mês em que a conta entra nos relatórios.</p>
        </div>
      </div>
    </PatientPanel>

    <template v-if="currentStep === 3">
      <PatientPanel title="Confira" flush><SummaryRows :rows="summary" /></PatientPanel>
      <PatientPanel v-if="repeats || canUseRecurrence" title="Repetição" flush>
        <SwitchRow v-if="repeats" v-model="form.applyToNext" label="Mudar também as próximas" detail="Vale para as próximas contas desta repetição." />
        <SwitchRow v-else v-model="form.recurrenceEnabled" label="Repetir todo mês" detail="As próximas contas são criadas sozinhas." />
        <div v-if="form.recurrenceEnabled" class="fields repetition">
          <StyledSelect v-model="form.recurrenceMonthsAhead" label="Criar contas para" :options="recurrenceWindowOptions" />
          <AppDateField v-model="form.recurrenceEndDate" label="Repetir até (opcional)" />
        </div>
      </PatientPanel>
      <PatientPanel title="Observações"><AppTextarea v-model="form.notes" aria-label="Observações" placeholder="Só a equipe vê" :rows="2" /></PatientPanel>
    </template>
  </StepDrawer>
  <AppConfirmDialog
    :model-value="Boolean(categoryToDelete)"
    title="Excluir categoria?"
    :description="`A categoria ${categoryToDelete?.label || ''} sai da lista.`"
    confirm-label="Excluir"
    :loading="financeiroStore.loadingCategorias"
    @update:model-value="categoryToDelete = null"
    @confirm="deleteCategory(categoryToDelete)"
  />
</template>

<style scoped>
.patients { --choice-height: 262px; }
.categories { --choice-height: 262px; }
.picked { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); }
.picked > span:not([aria-hidden]) { flex: 1; display: grid; gap: 2px; min-width: 0; }
.picked strong { overflow-wrap: anywhere; font-weight: 600; }
.picked small, .help { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.help { margin: 6px 0 0; line-height: 1.4; }
.category-form { display: grid; gap: var(--ds-space-3); padding: var(--ds-space-4); }
.category-form > div:last-child { display: flex; justify-content: flex-end; gap: var(--ds-space-2); }
.erase { margin-left: calc(var(--ds-space-3) * -1); }
.repetition { padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
@media (max-width: 640px) { .picked, .category-form, .repetition { padding-inline: var(--ds-space-3); } }
</style>
