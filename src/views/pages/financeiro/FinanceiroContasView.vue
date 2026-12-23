<script setup>
import { usePermissions } from '@/composables/usePermissions'
import AppDateRangePicker from '@/components/global/AppDateRangePicker.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import { AlertTriangle, ArrowDownCircle, Ban, CheckCircle2, CircleDashed, Clock3, Pencil, Plus, RotateCcw, SlidersHorizontal, Trash2, Users, X } from 'lucide-vue-next'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppPagination from '@/components/global/AppPagination.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import SearchableSelect from '@/components/global/SearchableSelect.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import FinanceiroContaDrawer from '@/components/financeiro/FinanceiroContaDrawer.vue'
import FinanceiroBaixaDrawer from '@/components/financeiro/FinanceiroBaixaDrawer.vue'
import FinanceiroResumoDrawer from '@/components/financeiro/FinanceiroResumoDrawer.vue'
import FinanceSummaryCard from '@/components/financeiro/FinanceSummaryCard.vue'
import { useFinanceiroStore } from '@/stores/financeiro'
import { useFinanceiroProfessionals } from '@/composables/useFinanceiroProfessionals'
import { usePatientsStore } from '@/stores/patients'
import { formatFinancialDate } from '@/utils/financialDate'

// Criar um formatador é lento; estes são reaproveitados em toda a tela.
const brlFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()

function canBaixarConta(conta) {
  return can('financeiro.baixar') && conta.remainingAmountCents > 0 && conta.status !== 'CANCELED'
}
// Cancelada: só reabre ou exclui. Com baixa, o cancelamento pede estorno antes (a API também barra).
const canEditConta = (conta) => can('financeiro.edit') && conta.status !== 'CANCELED'
const canCancelConta = (conta) => canEditConta(conta) && !conta.paidAmountCents
const canReopenConta = (conta) => can('financeiro.edit') && conta.status === 'CANCELED'
function hasRowActions(conta) {
  return canBaixarConta(conta) || can('financeiro.edit') || can('financeiro.delete')
}

const props = defineProps({
  tipo: {
    type: String,
    required: true,
  },
})

const toast = useToast()
const route = useRoute()
const router = useRouter()
const financeiroStore = useFinanceiroStore()
const { professionalOptions, showProfessionalFilter } = useFinanceiroProfessionals()
const patientsStore = usePatientsStore()

const filters = reactive({
  professionalId: '',
  status: '',
  search: '',
  dueStart: '',
  dueEnd: '',
  page: 1,
  limit: 20,
  sort: 'dueDate',
})

// No celular só a busca fica à vista; o resto abre no botão Filtros, que mostra quantos estão em uso.
const isFiltersOpen = ref(false)
const activeFilterCount = computed(() => [filters.professionalId, filters.status].filter(Boolean).length)

const showContaDrawer = ref(false)
const showBaixaDrawer = ref(false)
const showResumoDrawer = ref(false)
const editingConta = ref(null)
const selectedConta = ref(null)
const contaErrors = ref({})
const contaError = ref('')
const baixaError = ref('')
// Exclusão ou cancelamento à espera da confirmação: { conta, action }.
const pending = ref(null)
const alsoNext = ref(false)
const resumoContaId = ref(null)
const selectedPatientId = ref(null)
const patientSearchQuery = ref('')
const dateRange = ref([startOfMonthDate(), endOfMonthDate()])
const summaryCarouselIndex = ref(0)
const summaryCarouselDrag = createCarouselDragState()
let patientSearchTimeout = null
let accountSearchTimeout = null
let isUpdatingQuery = false

const isReceivable = computed(() => props.tipo === 'RECEIVABLE')
const pageTitle = computed(() => isReceivable.value ? 'Contas a receber' : 'Contas a pagar')
const pageSubtitle = computed(() => isReceivable.value
  ? 'Controle pagamentos de pacientes, convenios e receitas manuais.'
  : 'Controle fornecedores, despesas e vencimentos da clinica.'
)
const addLabel = computed(() => isReceivable.value ? 'Nova conta' : 'Nova despesa')
const partyLabel = computed(() => isReceivable.value ? 'Paciente/Convenio' : 'Fornecedor')
const drawerCategorias = computed(() => isReceivable.value
  ? financeiroStore.categoriasReceita
  : financeiroStore.categoriasDespesa
)

const statusOptions = [
  { label: 'Todos os status', value: '', icon: SlidersHorizontal },
  { label: 'Aberta', value: 'OPEN', icon: CircleDashed },
  { label: 'Parcial', value: 'PARTIAL', icon: Clock3 },
  { label: 'Paga', value: 'PAID', icon: CheckCircle2 },
  { label: 'Atrasada', value: 'OVERDUE', icon: AlertTriangle },
  { label: 'Cancelada', value: 'CANCELED', icon: Ban },
]

const patientOptions = computed(() => {
  const source =
    patientSearchQuery.value.trim().length > 0
      ? patientsStore.searchResults
      : patientsStore.allPatients.slice(0, 5)
  return (source || []).map((patient) => ({
    value: patient._id,
    label: patient.name,
    image: patient.profilePhotoUrl,
  }))
})

// Vem da API: soma o filtro inteiro, não só a página.
const summary = computed(() => {
  const { totalCents = 0, openCents = 0, overdueCents = 0, dueTodayCents = 0 } = financeiroStore.contasTotals || {}
  return { total: totalCents, open: openCents, overdue: overdueCents, dueToday: dueTodayCents }
})

const summaryCards = computed(() => [
  {
    key: 'total',
    label: isReceivable.value ? 'Valor previsto' : 'Despesas previstas',
    value: money(summary.value.total),
    sparkline: buildSparkline(summary.value.total, [0.56, 0.62, 0.6, 0.72, 0.7, 0.82, 0.78, 0.92]),
    sparklineTone: isReceivable.value ? 'green' : 'red',
  },
  {
    key: 'open',
    label: 'Em aberto',
    value: money(summary.value.open),
    subtext: 'Saldo pendente',
    sparkline: buildSparkline(summary.value.open, [0.72, 0.7, 0.78, 0.76, 0.84, 0.82, 0.9, 0.88]),
    sparklineTone: isReceivable.value ? 'green' : 'red',
  },
  {
    key: 'overdue',
    label: isReceivable.value ? 'Recebimentos vencidos' : 'Pagamentos vencidos',
    value: money(summary.value.overdue),
    valueColor: 'red',
    sparkline: buildSparkline(summary.value.overdue, [0.38, 0.52, 0.46, 0.62, 0.58, 0.7, 0.66, 0.74]),
    sparklineTone: 'red',
  },
  {
    key: 'today',
    label: 'Vence hoje',
    value: money(summary.value.dueToday),
    subtext: 'Atenção do dia',
    sparkline: buildSparkline(summary.value.dueToday, [0.5, 0.55, 0.52, 0.6, 0.58, 0.66, 0.62, 0.7]),
    sparklineTone: 'slate',
  },
])

const statusConfigMap = {
  OPEN: { icon: CircleDashed, label: 'Aberta', className: 'status-pill--open' },
  PARTIAL: { icon: Clock3, label: 'Parcial', className: 'status-pill--partial' },
  PAID: { icon: CheckCircle2, label: 'Paga', className: 'status-pill--paid' },
  OVERDUE: { icon: AlertTriangle, label: 'Atrasada', className: 'status-pill--overdue' },
  CANCELED: { icon: Ban, label: 'Cancelada', className: 'status-pill--canceled' },
}

const statusConfig = (status) => statusConfigMap[status] || statusConfigMap.OPEN

function startOfMonthDate() {
  const date = new Date()
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function endOfMonthDate() {
  const date = new Date()
  return new Date(date.getFullYear(), date.getMonth() + 1, 0)
}

function money(cents) {
  return brlFormat.format(Number(cents || 0) / 100)
}

function formatDate(value) {
  return formatFinancialDate(value) || '-'
}

function formatDateForApi(dateInput) {
  if (!dateInput) return ''
  const date = new Date(dateInput)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseApiDate(value) {
  if (!value) return null
  const [year, month, day] = String(value).split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}

function normalizeQueryValue(value) {
  return Array.isArray(value) ? value[0] : value
}

function positiveNumberQuery(value, fallback) {
  const number = Number(normalizeQueryValue(value))
  return Number.isFinite(number) && number > 0 ? number : fallback
}

function queryStringValue(value, fallback = '') {
  return normalizeQueryValue(value) || fallback
}

function queriesAreEqual(current, next) {
  const currentKeys = Object.keys(current).filter((key) => current[key] !== undefined)
  const nextKeys = Object.keys(next).filter((key) => next[key] !== undefined)
  if (currentKeys.length !== nextKeys.length) return false
  return nextKeys.every((key) => String(normalizeQueryValue(current[key]) ?? '') === String(next[key] ?? ''))
}

function applyQueryToFilters() {
  const query = route.query
  filters.professionalId = queryStringValue(query.professionalId)
  const dueStart = queryStringValue(query.dueStart, formatDateForApi(startOfMonthDate()))
  const dueEnd = queryStringValue(query.dueEnd, formatDateForApi(endOfMonthDate()))

  filters.status = queryStringValue(query.status)
  filters.search = queryStringValue(query.search)
  filters.dueStart = dueStart
  filters.dueEnd = dueEnd
  filters.page = positiveNumberQuery(query.page, 1)
  filters.limit = positiveNumberQuery(query.limit, 20)
  filters.sort = queryStringValue(query.sort, 'dueDate')

  selectedPatientId.value = null
  patientSearchQuery.value = filters.search
  dateRange.value = [
    parseApiDate(dueStart) || startOfMonthDate(),
    parseApiDate(dueEnd) || endOfMonthDate(),
  ]
}

function buildQueryFromFilters() {
  const query = {
    dueStart: filters.dueStart,
    dueEnd: filters.dueEnd,
  }

  if (filters.status) query.status = filters.status
  if (filters.professionalId) query.professionalId = filters.professionalId
  if (filters.search) query.search = filters.search
  if (filters.page > 1) query.page = String(filters.page)
  if (filters.limit !== 20) query.limit = String(filters.limit)
  if (filters.sort && filters.sort !== 'dueDate') query.sort = filters.sort

  return query
}

async function syncQueryFromFilters() {
  const query = buildQueryFromFilters()
  if (queriesAreEqual(route.query, query)) return

  isUpdatingQuery = true
  await router.replace({ query })
}

async function syncQueryAndLoad() {
  await syncQueryFromFilters()
  load()
}

function buildSparkline(value, multipliers) {
  const base = Math.max(Math.abs(Number(value || 0)), 1)
  return multipliers.map((multiplier, index) => Math.round(base * multiplier + index))
}

function createCarouselDragState() {
  return {
    pointerId: null,
    startX: 0,
    currentX: 0,
    offset: 0,
    isDragging: false,
    hasChanged: false,
    suppressClick: false,
  }
}

function wrapIndex(current, total, direction) {
  if (total <= 0) return 0
  const next = current + direction
  return (next + total) % total
}

function activateCarouselCard(nextIndex) {
  const total = summaryCards.value.length
  if (total <= 0) return
  summaryCarouselIndex.value = ((nextIndex % total) + total) % total
}

function handleCarouselPointerDown(event) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  summaryCarouselDrag.pointerId = event.pointerId
  summaryCarouselDrag.startX = event.clientX
  summaryCarouselDrag.currentX = event.clientX
  summaryCarouselDrag.offset = 0
  summaryCarouselDrag.isDragging = false
  summaryCarouselDrag.hasChanged = false
  summaryCarouselDrag.suppressClick = false

  if (event.currentTarget?.setPointerCapture) {
    event.currentTarget.setPointerCapture(event.pointerId)
  }
}

function handleCarouselPointerMove(event) {
  if (summaryCarouselDrag.pointerId !== event.pointerId) return
  summaryCarouselDrag.currentX = event.clientX
  const delta = summaryCarouselDrag.currentX - summaryCarouselDrag.startX
  summaryCarouselDrag.offset = delta
  if (Math.abs(delta) > 6) summaryCarouselDrag.isDragging = true

  if (!summaryCarouselDrag.hasChanged && Math.abs(delta) >= 42 && summaryCards.value.length > 1) {
    summaryCarouselIndex.value = delta < 0
      ? wrapIndex(summaryCarouselIndex.value, summaryCards.value.length, 1)
      : wrapIndex(summaryCarouselIndex.value, summaryCards.value.length, -1)
    summaryCarouselDrag.hasChanged = true
    summaryCarouselDrag.startX = event.clientX
    summaryCarouselDrag.currentX = event.clientX
    summaryCarouselDrag.offset = 0
  }
}

function handleCarouselPointerUp() {
  if (summaryCarouselDrag.pointerId === null) return
  const delta = summaryCarouselDrag.currentX - summaryCarouselDrag.startX
  const total = summaryCards.value.length

  if (!summaryCarouselDrag.hasChanged && Math.abs(delta) >= 42 && total > 1) {
    summaryCarouselIndex.value = delta < 0
      ? wrapIndex(summaryCarouselIndex.value, total, 1)
      : wrapIndex(summaryCarouselIndex.value, total, -1)
  }

  summaryCarouselDrag.pointerId = null
  summaryCarouselDrag.startX = 0
  summaryCarouselDrag.currentX = 0
  summaryCarouselDrag.offset = 0
  summaryCarouselDrag.hasChanged = false
  summaryCarouselDrag.suppressClick = true
  window.setTimeout(() => {
    summaryCarouselDrag.suppressClick = false
    summaryCarouselDrag.isDragging = false
  }, 0)
}

function handleCarouselPointerCancel() {
  summaryCarouselDrag.pointerId = null
  summaryCarouselDrag.startX = 0
  summaryCarouselDrag.currentX = 0
  summaryCarouselDrag.offset = 0
  summaryCarouselDrag.isDragging = false
  summaryCarouselDrag.hasChanged = false
  summaryCarouselDrag.suppressClick = false
}

function handleCarouselCardClick(index) {
  if (summaryCarouselDrag.suppressClick || summaryCarouselDrag.isDragging || summaryCards.value.length <= 1) return
  activateCarouselCard(index)
}

function getCarouselDistance(index, activeIndex, total) {
  if (total <= 0) return 0
  const raw = index - activeIndex
  const wrapped = ((raw % total) + total) % total
  return wrapped > total / 2 ? wrapped - total : wrapped
}

function getCarouselCardState(index, activeIndex, total) {
  const distance = getCarouselDistance(index, activeIndex, total)
  if (distance === 0) return 'is-active'
  if (Math.abs(distance) === 1) return 'is-neighbor'
  return 'is-far'
}

function getCarouselCardStyle(index, activeIndex, total, dragOffset = 0) {
  const distance = getCarouselDistance(index, activeIndex, total)
  const absDistance = Math.abs(distance)
  const isActive = distance === 0
  const isNeighbor = absDistance === 1
  const direction = distance === 0 ? 0 : Math.sign(distance)
  const dragShift = Math.max(-60, Math.min(60, dragOffset * 0.2))

  let translateX = '0px'
  let scale = 1
  let opacity = 1
  let blur = '0px'
  let zIndex = 4

  if (isActive) {
    translateX = `${dragShift}px`
    zIndex = 5
  } else if (isNeighbor) {
    translateX = `${direction * 56 + dragShift * 0.35}px`
    scale = 0.95
    opacity = 0.74
    blur = '1.8px'
    zIndex = 4 - absDistance
  } else {
    translateX = `${direction * 82 + dragShift * 0.2}px`
    scale = 0.9
    opacity = 0.42
    blur = '4px'
    zIndex = 1
  }

  return {
    transform: `translateX(${translateX}) scale(${scale})`,
    opacity,
    filter: `blur(${blur})`,
    zIndex,
  }
}

function load() {
  const params = {
    type: props.tipo,
    page: String(filters.page),
    limit: String(filters.limit),
    sort: filters.sort,
  }
  if (filters.status) params.status = filters.status
  if (filters.professionalId) params.professionalId = filters.professionalId
  if (filters.search) params.search = filters.search
  if (filters.dueStart) params.dueStart = filters.dueStart
  if (filters.dueEnd) params.dueEnd = filters.dueEnd
  financeiroStore.fetchContas(params)
}

function applyFilters() {
  filters.page = 1
  syncQueryAndLoad()
}

function onRangeChange(value) {
  if (!Array.isArray(value) || value.length < 2 || !value[0] || !value[1]) return
  dateRange.value = value
  filters.dueStart = formatDateForApi(value[0])
  filters.dueEnd = formatDateForApi(value[1])
  applyFilters()
}

function handlePatientSearch(query) {
  patientSearchQuery.value = query || ''
  filters.search = query || ''
  selectedPatientId.value = null

  clearTimeout(accountSearchTimeout)
  accountSearchTimeout = setTimeout(() => {
    applyFilters()
  }, 360)

  if (!query) {
    selectedPatientId.value = null
    if (patientsStore.allPatients.length === 0 && !patientsStore.isLoading) {
      patientsStore.fetchAllPatients(1, 100)
    }
    return
  }

  clearTimeout(patientSearchTimeout)
  patientSearchTimeout = setTimeout(() => {
    patientsStore.searchPatients(query)
  }, 300)
}

function handleTextSearch() {
  clearTimeout(accountSearchTimeout)
  accountSearchTimeout = setTimeout(() => {
    applyFilters()
  }, 300)
}

function clearFilters() {
  filters.professionalId = ''
  filters.status = ''
  filters.search = ''
  selectedPatientId.value = null
  patientSearchQuery.value = ''
  dateRange.value = [startOfMonthDate(), endOfMonthDate()]
  filters.dueStart = formatDateForApi(dateRange.value[0])
  filters.dueEnd = formatDateForApi(dateRange.value[1])
  applyFilters()
}

function openCreate() {
  editingConta.value = null
  showContaDrawer.value = true
}

function openEdit(conta) {
  editingConta.value = conta
  showContaDrawer.value = true
}

function openBaixa(conta) {
  selectedConta.value = conta
  showBaixaDrawer.value = true
}

function openResumo(conta) {
  if (!conta?._id) return
  resumoContaId.value = conta._id
  showResumoDrawer.value = true
}

function onResumoBaixa(conta) {
  if (!conta) return
  selectedConta.value = conta
  showResumoDrawer.value = false
  showBaixaDrawer.value = true
}

async function saveConta(payload) {
  contaErrors.value = {}
  contaError.value = ''
  const result = editingConta.value
    ? await financeiroStore.updateConta(editingConta.value._id, payload)
    : await financeiroStore.createConta(payload)
  if (!result.success) {
    if (result.fields) contaErrors.value = result.fields
    else contaError.value = result.error
    return
  }
  if (payload.recurrence?.enabled) toast.success('Despesa recorrente criada.')
  else if (payload.scope === 'FUTURE') toast.success('Esta conta e as próximas foram atualizadas.')
  else toast.success(editingConta.value ? 'Conta atualizada.' : 'Conta criada.')
  closeContaDrawer()
  load()
}

function closeContaDrawer() {
  showContaDrawer.value = false
  editingConta.value = null
  contaErrors.value = {}
  contaError.value = ''
}

async function saveBaixa(payload, receipt) {
  if (!selectedConta.value?._id) return
  baixaError.value = ''
  const result = await financeiroStore.registrarBaixa(selectedConta.value._id, payload)
  if (!result.success) {
    baixaError.value = result.error
    return
  }
  const label = isReceivable.value ? 'Recebimento registrado' : 'Pagamento registrado'
  // A baixa já valeu: se só o arquivo falhar, ela não é refeita.
  const sent = receipt ? await financeiroStore.enviarComprovante(result.data.settlement._id, receipt) : { success: true }
  if (sent.success) toast.success(`${label}.`)
  else toast.error(`${label}, mas o comprovante não foi anexado. ${sent.error} Você pode anexar nos detalhes da conta.`)
  closeBaixaDrawer()
  load()
}

function closeBaixaDrawer() {
  showBaixaDrawer.value = false
  selectedConta.value = null
  baixaError.value = ''
}

const confirmTexts = computed(() => pending.value?.action === 'cancel'
  ? {
      title: 'Cancelar esta conta?',
      description: 'Ela sai dos totais e continua na lista, no filtro Cancelada. Você pode reabrir depois.',
      confirm: 'Cancelar conta',
    }
  : {
      title: 'Excluir esta conta?',
      description: 'As baixas vinculadas são estornadas automaticamente, ajustando o saldo. Isso não devolve dinheiro ao paciente ou fornecedor e não pode ser desfeito.',
      confirm: 'Excluir conta',
    })
const isConfirmOpen = computed({ get: () => !!pending.value, set: (open) => { if (!open) pending.value = null } })

function askConfirm(conta, action) {
  if (financeiroStore.loadingAcao) return
  alsoNext.value = false
  pending.value = { conta, action }
}

async function confirmPending() {
  if (!pending.value || financeiroStore.loadingAcao) return
  const { conta, action } = pending.value
  const all = action === 'delete' && alsoNext.value
  const result = action === 'cancel'
    ? await financeiroStore.updateConta(conta._id, { status: 'CANCELED' })
    : await financeiroStore.deleteConta(conta._id, all ? 'FUTURE' : 'ONE')
  pending.value = null
  if (!result.success) {
    toast.error(result.error)
    return
  }
  const kept = result.data?.keptPaidCount || 0
  if (action === 'cancel') toast.success('Conta cancelada.')
  else if (!all) toast.success('Conta excluída.')
  else toast.success(`Repetição encerrada e contas excluídas.${kept ? ` ${kept === 1 ? '1 conta já paga foi mantida' : `${kept} contas já pagas foram mantidas`}.` : ''}`)
  load()
}

async function reopenConta(conta) {
  const result = await financeiroStore.updateConta(conta._id, { status: 'OPEN' })
  if (result.success) toast.success('Conta reaberta.')
  else toast.error(result.error)
  load()
}

function changePage(page) {
  filters.page = page
  syncQueryAndLoad()
}

watch(() => props.tipo, () => {
  filters.page = 1
  filters.status = ''
  filters.search = ''
  selectedPatientId.value = null
  patientSearchQuery.value = ''
  dateRange.value = [startOfMonthDate(), endOfMonthDate()]
  filters.dueStart = formatDateForApi(dateRange.value[0])
  filters.dueEnd = formatDateForApi(dateRange.value[1])
  syncQueryAndLoad()
  financeiroStore.fetchCategorias({ active: 'true' })
})

watch(selectedPatientId, (patientId) => {
  if (!patientId) return
  const selected = patientOptions.value.find((option) => option.value === patientId)
  filters.search = selected?.label || ''
  patientSearchQuery.value = selected?.label || ''
  applyFilters()
})

onMounted(() => {
  financeiroStore.fetchCategorias({ active: 'true' })
  applyQueryToFilters()
  if (isReceivable.value) {
    patientsStore.fetchAllPatients(1, 100)
  }
  syncQueryAndLoad()
})

watch(() => route.query, () => {
  if (isUpdatingQuery) {
    isUpdatingQuery = false
    return
  }
  applyQueryToFilters()
  load()
})
</script>

<template>
  <div class="finance-page">
    <div class="page-header">
      <div class="page-copy">
        <h1 class="title">{{ pageTitle }}</h1>
        <p class="subtitle">{{ pageSubtitle }}</p>
      </div>
      <div class="header-actions">
        <AppButton v-if="can('financeiro.create')" variant="primary" size="sm" @click="openCreate">
          <Plus :size="16" />
          {{ addLabel }}
        </AppButton>
      </div>
    </div>

    <div class="summary-grid desktop-grid">
      <FinanceSummaryCard
        v-for="card in summaryCards"
        :key="card.key"
        :label="card.label"
        :value="card.value"
        :subtext="card.subtext"
        :value-color="card.valueColor"
        :sparkline="card.sparkline"
        :sparkline-tone="card.sparklineTone"
        :loading="financeiroStore.loadingContas"
      />
    </div>

    <div
      class="carousel-shell mobile-carousel"
      @pointerdown="handleCarouselPointerDown"
      @pointermove="handleCarouselPointerMove"
      @pointerup="handleCarouselPointerUp"
      @pointercancel="handleCarouselPointerCancel"
    >
      <div class="carousel-stack">
        <FinanceSummaryCard
          v-for="(card, index) in summaryCards"
          :key="card.key"
          class="carousel-card"
          :class="getCarouselCardState(index, summaryCarouselIndex, summaryCards.length)"
          :style="getCarouselCardStyle(index, summaryCarouselIndex, summaryCards.length, summaryCarouselDrag.offset)"
          @click="handleCarouselCardClick(index)"
          :label="card.label"
          :value="card.value"
          :subtext="card.subtext"
          :value-color="card.valueColor"
          :sparkline="card.sparkline"
          :sparkline-tone="card.sparklineTone"
          :loading="financeiroStore.loadingContas"
        />
      </div>
    </div>

    <div class="filtros-bar" :class="{ 'filters-open': isFiltersOpen }">
      <AppButton variant="outline" size="lg" class="filter-toggle" :aria-expanded="isFiltersOpen" @click="isFiltersOpen = !isFiltersOpen">
        <SlidersHorizontal :size="16" />
        Filtros
        <span v-if="activeFilterCount" class="filter-count" :aria-label="`${activeFilterCount} em uso`">{{ activeFilterCount }}</span>
      </AppButton>
      <StyledSelect
        v-if="showProfessionalFilter"
        v-model="filters.professionalId"
        class="professional-filter"
        :options="professionalOptions"
        placeholder="Profissional"
        prefix="Profissional:"
        @update:model-value="applyFilters"
      />
      <StyledSelect
        v-model="filters.status"
        class="status-filter"
        :options="statusOptions"
        placeholder="Todos os status"
        prefix="Status:"
        @update:model-value="applyFilters"
      />

      <SearchableSelect
        v-if="isReceivable"
        v-model="selectedPatientId"
        class="patient-filter"
        :options="patientOptions"
        :loading="patientsStore.isLoading"
        :search-value="filters.search"
        empty-label="Busque por paciente ou título"
        @search="handlePatientSearch"
      />
      <AppSearchInput
        v-else
        v-model="filters.search"
        class="search-box"
        placeholder="Busque por fornecedor ou título"
        @update:model-value="handleTextSearch"
        @enter="applyFilters"
      />

      <AppDateRangePicker
        class="period-picker"
        :model-value="dateRange"
        @update:model-value="onRangeChange"
      />

      <AppButton variant="outline" size="lg" class="btn-clear" @click="clearFilters">
        <X :size="16" />
        Limpar
      </AppButton>
    </div>

    <div class="table-wrapper" :class="{ 'is-loading': financeiroStore.loadingContas && financeiroStore.contas.length > 0 }">
      <div class="table-container desktop-only">
        <table>
          <thead>
            <tr>
              <th>Vencimento</th>
              <th>{{ partyLabel }}</th>
              <th>Categoria</th>
              <th>Valor</th>
              <th>Saldo</th>
              <th>Status</th>
              <th class="actions-header">Ações</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="financeiroStore.loadingContas && financeiroStore.contas.length === 0">
              <tr v-for="n in 5" :key="`skel-${n}`" class="skeleton-row">
                <td><AppSkeleton width="80%" /></td>
                <td>
                  <AppSkeleton width="90%" height="1rem" style="margin-bottom: 4px;" />
                  <AppSkeleton width="60%" height="10px" />
                </td>
                <td><AppSkeleton width="70%" /></td>
                <td><AppSkeleton width="50%" /></td>
                <td><AppSkeleton width="50%" /></td>
                <td><AppSkeleton width="80%" height="24px" border-radius="12px" /></td>
                <td class="actions-cell"><AppSkeleton width="36px" height="36px" border-radius="50%" class="ml-auto" /></td>
              </tr>
            </template>
            <template v-else-if="!financeiroStore.loadingContas && financeiroStore.contas.length === 0">
              <tr>
                <td colspan="7" class="p-0 border-0">
                  <AppEmptyState
                    title="Nenhuma conta encontrada"
                    text="Não há registros que correspondam aos filtros atuais."
                    :icon="Users"
                  />
                </td>
              </tr>
            </template>
            <template v-else>
              <tr v-for="conta in financeiroStore.contas" :key="conta._id" class="table-row table-row--clickable" @click="openResumo(conta)">
                <td class="whitespace-nowrap table-date">{{ formatDate(conta.dueDate) }}</td>
                <td>
                  <div class="party-cell">
                    <strong>{{ conta.party?.name || '-' }}</strong>
                    <span>{{ conta.title }}</span>
                  </div>
                </td>
                <td class="whitespace-nowrap">{{ conta.categoryId?.name || 'Sem categoria' }}</td>
                <td class="whitespace-nowrap table-money">{{ money(conta.amountCents) }}</td>
                <td class="whitespace-nowrap table-money table-money--strong" :class="conta.remainingAmountCents > 0 ? (isReceivable ? 'text-emerald-600' : 'text-red-600') : 'text-slate-500'">{{ money(conta.remainingAmountCents) }}</td>
                <td>
                  <span class="status-pill" :class="statusConfig(conta.status).className">
                    <component :is="statusConfig(conta.status).icon" :size="13" />
                    {{ statusConfig(conta.status).label }}
                  </span>
                </td>
                <td class="actions-cell" @click.stop>
                  <AppDropdownActions v-if="hasRowActions(conta)">
                    <template #default="{ close }">
                      <button
                        v-if="canBaixarConta(conta)"
                        @click.stop="openBaixa(conta); close()"
                        class="dropdown-item"
                      >
                        <ArrowDownCircle :size="14" /> Baixar
                      </button>
                      <button v-if="canEditConta(conta)" @click.stop="openEdit(conta); close()" class="dropdown-item">
                        <Pencil :size="14" /> Editar
                      </button>
                      <button v-if="canCancelConta(conta)" @click.stop="askConfirm(conta, 'cancel'); close()" class="dropdown-item">
                        <Ban :size="14" /> Cancelar
                      </button>
                      <button v-if="canReopenConta(conta)" @click.stop="reopenConta(conta); close()" class="dropdown-item">
                        <RotateCcw :size="14" /> Reabrir
                      </button>
                      <button
                        v-if="can('financeiro.delete')"
                        :disabled="financeiroStore.loadingAcao"
                        title="Excluir conta e estornar automaticamente as baixas vinculadas"
                        @click.stop="askConfirm(conta, 'delete'); close()"
                        class="dropdown-item delete"
                      >
                        <Trash2 :size="14" /> Excluir
                      </button>
                    </template>
                  </AppDropdownActions>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="mobile-list" v-auto-animate>
        <template v-if="financeiroStore.loadingContas && financeiroStore.contas.length === 0">
           <div v-for="n in 3" :key="`skel-mob-${n}`" class="mobile-card skeleton-card">
              <AppSkeleton width="60%" style="margin-bottom: 8px;" />
              <AppSkeleton width="40%" />
           </div>
        </template>
        <template v-else-if="financeiroStore.contas.length > 0">
          <article v-for="conta in financeiroStore.contas" :key="conta._id" class="mobile-card mobile-card--clickable" @click="openResumo(conta)">
            <div class="mobile-card-header">
              <div>
                <strong>{{ conta.party?.name || '-' }}</strong>
                <span>{{ conta.title }}</span>
              </div>
              <div class="mobile-card-side">
                <span class="status-pill" :class="statusConfig(conta.status).className">
                  <component :is="statusConfig(conta.status).icon" :size="13" />
                  {{ statusConfig(conta.status).label }}
                </span>
                <AppDropdownActions v-if="hasRowActions(conta)">
                  <template #default="{ close }">
                    <button v-if="canBaixarConta(conta)" @click.stop="openBaixa(conta); close()" class="dropdown-item">
                      <ArrowDownCircle :size="14" /> Baixar
                    </button>
                    <button v-if="canEditConta(conta)" @click.stop="openEdit(conta); close()" class="dropdown-item">
                      <Pencil :size="14" /> Editar
                    </button>
                    <button v-if="canCancelConta(conta)" @click.stop="askConfirm(conta, 'cancel'); close()" class="dropdown-item">
                      <Ban :size="14" /> Cancelar
                    </button>
                    <button v-if="canReopenConta(conta)" @click.stop="reopenConta(conta); close()" class="dropdown-item">
                      <RotateCcw :size="14" /> Reabrir
                    </button>
                    <button
                      v-if="can('financeiro.delete')"
                      :disabled="financeiroStore.loadingAcao"
                      title="Excluir conta e estornar automaticamente as baixas vinculadas"
                      @click.stop="askConfirm(conta, 'delete'); close()"
                      class="dropdown-item delete"
                    >
                      <Trash2 :size="14" /> Excluir
                    </button>
                  </template>
                </AppDropdownActions>
              </div>
            </div>
            <div class="mobile-card-grid">
              <span>Vencimento <strong>{{ formatDate(conta.dueDate) }}</strong></span>
              <span>Valor <strong>{{ money(conta.amountCents) }}</strong></span>
              <span>Saldo <strong :class="conta.remainingAmountCents > 0 ? (isReceivable ? 'text-emerald-600' : 'text-red-600') : 'text-slate-500'">{{ money(conta.remainingAmountCents) }}</strong></span>
              <span>Categoria <strong>{{ conta.categoryId?.name || 'Sem categoria' }}</strong></span>
            </div>
          </article>
        </template>
        <div v-if="!financeiroStore.loadingContas && financeiroStore.contas.length === 0">
           <AppEmptyState
             title="Nenhuma conta encontrada"
             text="Não há registros que correspondam aos filtros atuais."
             :icon="Users"
           />
        </div>
      </div>
    </div>

    <AppPagination
      v-if="financeiroStore.contasMeta.total > 0"
      :current-page="financeiroStore.contasMeta.page"
      :total-pages="financeiroStore.contasMeta.totalPages"
      :total-items="financeiroStore.contasMeta.total"
      :limit="financeiroStore.contasMeta.limit"
      @page-change="changePage"
    />

    <FinanceiroContaDrawer
      v-if="showContaDrawer"
      :tipo="tipo"
      :conta="editingConta"
      :categorias="drawerCategorias"
      :loading="financeiroStore.loadingAcao"
      :errors="contaErrors"
      :error="contaError"
      @close="closeContaDrawer"
      @save="saveConta"
    />

    <FinanceiroBaixaDrawer
      v-if="showBaixaDrawer && selectedConta"
      :conta="selectedConta"
      :loading="financeiroStore.loadingAcao"
      :error="baixaError"
      @close="closeBaixaDrawer"
      @save="saveBaixa"
    />

    <AppConfirmDialog
      v-model="isConfirmOpen"
      :title="confirmTexts.title"
      :description="confirmTexts.description"
      :confirm-label="confirmTexts.confirm"
      cancel-label="Voltar"
      :loading="financeiroStore.loadingAcao"
      @confirm="confirmPending"
    >
      <FormInput
        v-if="pending?.action === 'delete' && pending.conta.recurrence?.active"
        v-model="alsoNext"
        type="checkbox"
        name="also-next"
        label="Excluir também as próximas e encerrar a repetição"
      />
    </AppConfirmDialog>

    <FinanceiroResumoDrawer
      v-if="showResumoDrawer && resumoContaId"
      :conta-id="resumoContaId"
      :tipo="tipo"
      @close="showResumoDrawer = false"
      @baixa="onResumoBaixa"
    />
  </div>
</template>

<style scoped>
.professional-filter {
  flex: 1 1 220px;
  min-width: 0;
  margin: 0;
}

.finance-page {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  min-height: 0;
  height: calc(100vh - 7.5rem);
  overflow: hidden;
  color: var(--ds-slate-900);
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
}

.page-copy {
  min-width: 260px;
}

.title {
  margin: 0;
  font-family: var(--fonte-titulo);
  font-size: clamp(1.45rem, 1.3vw + 1rem, 2rem);
  font-weight: 650;
  line-height: 1.12;
  color: var(--ds-slate-900);
  letter-spacing: 0;
}

.subtitle {
  margin: 0.35rem 0 0;
  color: var(--ds-slate-500);
  font-size: 0.92rem;
  font-weight: 400;
  max-width: 680px;
}

.header-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  flex-wrap: wrap;
  margin-left: auto;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
}

.summary-grid :deep(.summary-card) {
  min-height: 92px;
  padding: 0.85rem 1rem;
}

.desktop-grid {
  display: grid;
}

.mobile-carousel {
  display: none;
}

.carousel-shell {
  position: relative;
  min-width: 0;
  touch-action: pan-x;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
  overflow: hidden;
  contain: layout paint;
}

.carousel-shell::before,
.carousel-shell::after {
  content: '';
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 1.35rem;
  height: 1.35rem;
  color: rgba(100, 116, 139, 0.52);
  font-size: 1.25rem;
  font-weight: 400;
  line-height: 1;
  pointer-events: none;
  z-index: 6;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.82);
}

.carousel-shell::before {
  content: '‹';
  left: 0.1rem;
}

.carousel-shell::after {
  content: '›';
  right: 0.1rem;
}

.carousel-shell:active {
  cursor: grabbing;
}

.carousel-stack {
  position: relative;
  height: 132px;
  min-width: 0;
  overflow: hidden;
  padding-inline: 0;
}

.carousel-card {
  position: absolute;
  inset: 0.15rem 1.45rem 0.55rem;
  transition:
    transform 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    filter 0.34s cubic-bezier(0.22, 1, 0.36, 1);
  transform-origin: center;
  will-change: transform, opacity, filter;
  cursor: pointer;
}

.carousel-card.is-active {
  z-index: 5;
  opacity: 1;
  transform: translateX(0) scale(1);
  filter: none;
}

.carousel-card.is-neighbor {
  opacity: 0.74;
  pointer-events: auto;
}

.carousel-card.is-far {
  z-index: 1;
  opacity: 0.38;
  filter: blur(4px) saturate(0.9);
  pointer-events: none;
}

.filtros-bar {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
  padding: 0.7rem;
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.85rem;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.025);
}

.filtros-bar :deep(.form-group) {
  min-width: 0;
  margin: 0;
}

.status-filter {
  flex: 0 0 270px;
}

.patient-filter {
  flex: 1 1 360px;
  min-width: 280px;
}

.patient-filter :deep(.form-label) {
  display: none;
}

.patient-filter :deep(.select-input) {
  font-family: var(--fonte-principal);
  font-size: 0.9rem;
}

.period-picker {
  flex: 0 0 auto;
  width: auto;
}

.period-picker :deep(.dp__main) {
  width: auto;
}

.search-box {
  min-width: 280px;
  flex: 1;
}

.table-wrapper {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1 1 auto;
  height: min(100%, calc(100vh - 25.5rem));
  max-height: calc(100vh - 25.5rem);
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.85rem;
  overflow: hidden;
  position: relative;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.025), 0 12px 28px rgba(15, 23, 42, 0.028);
}

.status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.34rem;
  min-height: 24px;
  padding: 0 0.58rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}

.status-pill svg {
  flex-shrink: 0;
}

.status-pill--open {
  color: var(--azul-principal);
  background: var(--ds-brand-100);
}

.status-pill--partial {
  color: var(--ds-amber-700);
  background: var(--ds-amber-100);
}

.status-pill--paid {
  color: var(--ds-emerald-700);
  background: var(--ds-emerald-100);
}

.status-pill--overdue {
  color: var(--ds-red-600);
  background: var(--ds-red-100);
}

.status-pill--canceled {
  color: var(--ds-slate-500);
  background: var(--ds-slate-100);
}

.table-wrapper.is-loading {
  opacity: 0.62;
  pointer-events: none;
}

.table-container {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  padding: 0.72rem 1.1rem;
  text-align: left;
  border-bottom: 1px solid var(--ds-slate-100);
  vertical-align: middle;
  white-space: nowrap;
  font-size: 0.88rem;
}

tbody tr:last-child td {
  border-bottom: none;
}

tbody tr:hover td {
  background: var(--branco);
}

.table-row--clickable {
  cursor: pointer;
}

.table-row--clickable:hover td {
  background: var(--ds-slate-50);
}

.mobile-card--clickable {
  cursor: pointer;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}

.mobile-card--clickable:hover {
  border-color: var(--ds-slate-300);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.06);
  transform: translateY(-1px);
}

th {
  position: sticky;
  top: 0;
  z-index: 1;
  background-color: var(--ds-slate-50);
  color: var(--ds-slate-500);
  font-size: 0.7rem;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

th.actions-header {
  width: 88px;
  text-align: right;
}

.table-date {
  color: var(--ds-slate-600);
  font-variant-numeric: tabular-nums;
}

.table-money {
  color: var(--ds-slate-900);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.table-money--strong {
  font-weight: 700;
}

.party-cell {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 200px;
  white-space: normal;
}

.party-cell strong {
  color: var(--ds-slate-900);
  font-size: 0.93rem;
  font-weight: 650;
  line-height: 1.2;
}

.party-cell span {
  color: var(--ds-slate-500);
  font-size: 0.84rem;
}

.actions-cell {
  text-align: right;
}

.desktop-only {
  display: block;
}

.mobile-list {
  display: none;
}

.mobile-card {
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.85rem;
  padding: 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  background-color: var(--branco);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.02);
}

.mobile-card-header {
  display: flex;
  justify-content: space-between;
  gap: 0.8rem;
  align-items: flex-start;
}

.mobile-card-header div {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.mobile-card-header strong {
  color: var(--ds-slate-900);
  font-size: 0.94rem;
  font-weight: 650;
  line-height: 1.2;
}

.mobile-card-header span {
  color: var(--ds-slate-500);
  font-size: 0.84rem;
}

.mobile-card-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.7rem;
}

.mobile-card-grid span {
  display: flex;
  flex-direction: column;
  color: var(--ds-slate-400);
  font-size: 0.72rem;
  font-weight: 700;
  gap: 0.18rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.mobile-card-grid strong {
  color: var(--ds-slate-900);
  font-size: 0.9rem;
  font-weight: 650;
  text-transform: none;
  letter-spacing: 0;
}

.whitespace-nowrap { white-space: nowrap; }
.font-medium { font-weight: 500; }
.font-semibold { font-weight: 600; }
.text-emerald-600 { color: var(--ds-emerald-600) !important; }
.text-red-600 { color: var(--ds-red-600) !important; }
.text-slate-500 { color: var(--ds-slate-500) !important; }
.ml-auto { margin-left: auto; }
.p-0 { padding: 0 !important; }
.border-0 { border: 0 !important; }

@media (max-width: 1100px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .finance-page {
    height: auto;
    min-height: 0;
    overflow: visible;
  }

  .page-header {
    flex-direction: column;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-start;
    margin-left: 0;
  }

  .summary-grid {
    grid-template-columns: 1fr;
  }

  .desktop-grid {
    display: none !important;
  }

  .mobile-carousel {
    display: block;
    width: 100%;
    max-width: 100%;
    margin-inline: -0.15rem;
  }

  .filtros-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .search-box,
  .patient-filter,
  .period-picker,
  .status-filter,
  .filtros-bar :deep(.form-group),
  .btn-clear {
    width: 100%;
    min-width: 0;
    flex: 0 0 auto;
  }

  .period-picker :deep(.dp__main) {
    width: 100%;
  }

  .table-wrapper {
    height: auto;
    max-height: 520px;
  }

  .table-container {
    display: none;
  }

  .mobile-list {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    gap: 0.75rem;
    overflow: auto;
    padding: 0.75rem;
  }
}

.mobile-card-header .mobile-card-side { flex-direction: row; flex-shrink: 0; align-items: center; gap: 0.25rem; }
.filter-toggle { display: none; }
.filter-count { display: inline-grid; place-items: center; min-width: 20px; height: 20px; border-radius: 999px; background: var(--azul-principal); color: var(--branco); font-size: 0.75rem; }

@media (max-width: 768px) {
  .filtros-bar > .search-box,
  .filtros-bar > .patient-filter { order: -2; }
  .filtros-bar > .filter-toggle { display: inline-flex; order: -1; padding: 0 0.875rem; }
  .filtros-bar > .professional-filter,
  .filtros-bar > .status-filter,
  .filtros-bar > .period-picker,
  .filtros-bar > .btn-clear { display: none; grid-column: 1 / -1; }
  .filtros-bar.filters-open > .professional-filter,
  .filtros-bar.filters-open > .status-filter,
  .filtros-bar.filters-open > .period-picker { display: block; }
  .filtros-bar.filters-open > .btn-clear { display: inline-flex; }
}
</style>
