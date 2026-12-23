<script setup>
// "Adicionar procedimento" em 3 etapas, no mesmo padrão do SideDrawer + Stepper do agendamento:
// 1. Procedimento, 2. Quantidade e valor (com o consumo de estoque logo abaixo), 3. Resumo.
// Procedimento e baixa de estoque são salvos juntos pela API (POST /v2/records/procedures,
// contrato PROCEDURE_*), e o envio leva um clientRequestId para repetir com segurança.
// Documentação: docs/atendimento.md#adicionar-procedimento
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { formatCatalogPrice } from '@/utils/procedureCatalog'
import {
  AlertCircle, AlertTriangle, ArrowLeftRight,
  ExternalLink, LoaderCircle, Minus, Package, Plus, RotateCcw, Syringe,
} from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import { useProceduresStore } from '@/stores/procedures'
import { useEstoqueStore } from '@/stores/estoque'

const props = defineProps({
  appointmentId: { type: String, default: null },
  isLoading: { type: Boolean, default: false },
  // Texto abaixo do título (ex.: "Mariana Couto Ferreira · atendimento de hoje, 14:00").
  subtitle: { type: String, default: '' },
  // Procedimentos já lançados neste atendimento, para marcar "Já neste atendimento".
  existingProcedureIds: { type: Array, default: () => [] },
  // Falha do envio, já em linguagem do usuário: { message, refreshStock }.
  submitError: { type: Object, default: null },
})
const emit = defineEmits(['close', 'save', 'dismiss-error'])

const router = useRouter()
const proceduresStore = useProceduresStore()
const estoqueStore = useEstoqueStore()

// Um id por abertura do painel: repetir o envio não duplica nem baixa o estoque duas vezes.
const clientRequestId = typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(36).slice(2)}`

// Sem financeiro.valores: o preço de venda aparece; desconto, totais e resumo financeiro nem existem no DOM.
const { maskMoney, canSeeValues } = useMoneyMask()
const brl = (value) => maskMoney(value, (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0))
const num = (value) => String(Math.round(value * 100) / 100).replace('.', ',')
const dateBR = (value) => (value ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '')
const daysUntil = (value) => Math.max(0, Math.ceil((new Date(value) - Date.now()) / 86400000))

const TYPE_LABEL = { UNIT: 'Por unidade', ML: 'Por mL', FIXED: 'Valor fixo' }
const UNIT = { UNIT: 'U', ML: 'mL', FIXED: 'un' }
const STEP = { UNIT: 1, ML: 0.1, FIXED: 1 }
const QUICK = { UNIT: [10, 20, 50], ML: [0.5, 1, 2], FIXED: [1, 2] }

// ─── Etapas ──────────────────────────────────────────────────────────────────
const steps = [
  { label: 'Procedimento', description: 'O que foi feito' },
  { label: 'Quantidade e valor', description: 'Desconto e estoque' },
  { label: 'Resumo', description: 'Revisar e adicionar' },
]
const currentStep = ref(1)
// Mostra o motivo de bloqueio de cada etapa só depois da primeira tentativa de avançar.
const attemptedSteps = reactive({ 1: false, 2: false })

// ─── 1. Procedimento ─────────────────────────────────────────────────────────
const search = ref('')
const category = ref('Todos')
const selectedId = ref(null)
const loadingProcedures = ref(false)
const proceduresError = ref('')

const unitPriceOf = (p) => (p.pricingType === 'UNIT' || p.pricingType === 'ML' ? (p.pricePerUnit || p.baseValue || 0) : (p.baseValue || 0))
const decorate = (p) => {
  const type = p.pricingType || 'FIXED'
  return {
    ...p,
    type,
    unit: UNIT[type],
    typeLabel: TYPE_LABEL[type],
    unitPrice: unitPriceOf(p),
    priceLabel: type === 'FIXED' ? formatCatalogPrice(unitPriceOf(p)) : `${formatCatalogPrice(unitPriceOf(p))}/${UNIT[type]}`,
    added: props.existingProcedureIds.map(String).includes(String(p._id)),
  }
}
const procedures = computed(() => proceduresStore.procedures.map(decorate))
const categories = computed(() => {
  const set = new Set(procedures.value.map((p) => p.category).filter(Boolean))
  return set.size ? ['Todos', ...[...set].sort((a, b) => a.localeCompare(b, 'pt-BR'))] : []
})
const filtered = computed(() => {
  const q = search.value.trim().toLocaleLowerCase('pt-BR')
  return procedures.value
    .filter((p) => category.value === 'Todos' || p.category === category.value)
    .filter((p) => !q || p.name.toLocaleLowerCase('pt-BR').includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
})
const selected = computed(() => procedures.value.find((p) => p._id === selectedId.value) || null)
const procedureError = computed(() => (attemptedSteps[1] && !selected.value ? 'Escolha o procedimento para continuar.' : ''))

async function loadProcedures() {
  proceduresError.value = ''
  loadingProcedures.value = true
  const result = await proceduresStore.fetchProcedures()
  loadingProcedures.value = false
  if (!result.success) proceduresError.value = 'A lista de procedimentos não carregou. Confira a internet e tente de novo.'
}

function pick(p) {
  selectedId.value = p._id
  emit('dismiss-error')
}

// ─── 2. Quantidade e valor ───────────────────────────────────────────────────
const quantity = ref(1)
const quantityText = ref('1')
const discountMode = ref('brl') // 'brl' | 'pct'
const discountInput = ref('')

const step = computed(() => STEP[selected.value?.type || 'FIXED'])
const quickValues = computed(() => QUICK[selected.value?.type || 'FIXED'])
const parseQuantity = (text) => Number(String(text).replace(',', '.'))
const quantityError = computed(() => {
  const parsed = parseQuantity(quantityText.value)
  return Number.isFinite(parsed) && parsed > 0 ? '' : 'Informe uma quantidade maior que zero.'
})
function setQuantity(value) {
  const rounded = Math.round(value * 100) / 100
  quantity.value = Math.max(step.value, rounded)
  quantityText.value = num(quantity.value)
}
function onQuantityText(value) {
  quantityText.value = value
  const parsed = parseQuantity(value)
  if (Number.isFinite(parsed) && parsed > 0) quantity.value = Math.round(parsed * 100) / 100
  emit('dismiss-error')
}

const original = computed(() => (selected.value ? Math.round(selected.value.unitPrice * quantity.value * 100) / 100 : 0))
const discountNumber = computed(() => {
  const parsed = Number(String(discountInput.value).replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
})
const discountMoney = computed(() => {
  if (discountMode.value === 'pct') return Math.round(original.value * Math.min(discountNumber.value, 100)) / 100
  return discountNumber.value
})
const discountError = computed(() => {
  if (discountMode.value === 'pct' && discountNumber.value > 100) return 'O desconto não pode passar de 100%.'
  if (discountMode.value === 'brl' && discountNumber.value > original.value) return 'O desconto não pode ser maior que o valor.'
  return ''
})
const finalValue = computed(() => Math.max(0, Math.round((original.value - discountMoney.value) * 100) / 100))
const discountHint = computed(() => {
  if (!discountNumber.value) return 'Sem desconto'
  if (discountMode.value === 'pct') return `Equivale a ${brl(discountMoney.value)}`
  return original.value > 0 ? `Equivale a ${num((discountMoney.value / original.value) * 100)}%` : ''
})
function setMode(mode) {
  if (mode === discountMode.value) return
  discountMode.value = mode
  discountInput.value = ''
}

// ─── Consumo de estoque (parte da etapa 2) ───────────────────────────────────
const showStock = computed(() => !!props.appointmentId)
const stockState = ref('idle') // idle | loading | ready | error
const suggestion = ref(null)
const swaps = ref({}) // produtoId -> { lot, reason }
const openItem = ref(null)
const altLots = ref({}) // produtoId -> { state, lots }

async function loadStock() {
  if (!showStock.value || !selectedId.value) return
  const id = selectedId.value
  stockState.value = 'loading'
  swaps.value = {}
  openItem.value = null
  const result = await estoqueStore.fetchSugestaoFEFO(id)
  if (id !== selectedId.value) return
  if (!result.success) {
    stockState.value = 'error'
    return
  }
  suggestion.value = result.data?.sugestao || { itens: [], itensSemLote: [] }
  stockState.value = 'ready'
}

const stockItems = computed(() => (suggestion.value?.itens || []).map((item) => {
  const swap = swaps.value[item.produtoId]
  const lots = swap
    ? [{ id: swap.lot.loteId, numeroLote: swap.lot.numeroLote, dataValidade: swap.lot.dataValidade, saldoAtual: swap.lot.saldoAtual, quantidadeSugeridaNesteLote: item.quantidadeSugerida, vencimentoProximo: swap.lot.vencimentoProximo }]
    : item.lotesSugeridos
  const available = item.lotesSugeridos.reduce((sum, l) => sum + (l.saldoAtual || 0), 0)
  return {
    ...item,
    lots,
    swap,
    available,
    soon: lots.find((l) => l.vencimentoProximo) || null,
    lotLabel: lots.map((l) => (lots.length > 1 ? `${l.numeroLote} (${num(l.quantidadeSugeridaNesteLote)})` : l.numeroLote)).join(' + '),
    firstLot: lots[0],
  }
}))
const missingItems = computed(() => [
  ...(suggestion.value?.itensSemLote || []).map((i) => ({ nomeProduto: i.nomeProduto, needed: i.quantidadeSugerida, available: 0, unit: '' })),
  ...stockItems.value.filter((i) => !i.saldoSuficiente).map((i) => ({ nomeProduto: i.nomeProduto, needed: i.quantidadeSugerida, available: i.available, unit: i.unidadeMedida })),
])
const swapReasonMissing = computed(() => Object.values(swaps.value).some((s) => (s.reason || '').trim().length < 5))
const reasonError = (item) => (attemptedSteps[2] && (item.swap?.reason || '').trim().length < 5 ? 'Informe o motivo da troca, com pelo menos 5 letras.' : '')

async function loadAltLots(item) {
  altLots.value = { ...altLots.value, [item.produtoId]: { state: 'loading', lots: [] } }
  const result = await estoqueStore.fetchLotesDisponiveis(item.produtoId)
  altLots.value = { ...altLots.value, [item.produtoId]: result.success ? { state: 'ready', lots: result.data } : { state: 'error', lots: [] } }
}
function toggleItem(item) {
  openItem.value = openItem.value === item.produtoId ? null : item.produtoId
  if (openItem.value && !altLots.value[item.produtoId]) loadAltLots(item)
}
function lotOptions(item) {
  const entry = altLots.value[item.produtoId]
  if (!entry) return []
  const suggestedId = item.lotesSugeridos[0]?.id
  const currentId = item.swap?.lot.loteId || suggestedId
  return entry.lots.map((l) => ({
    ...l,
    on: l.loteId === currentId,
    enough: l.saldoAtual >= item.quantidadeSugerida || l.loteId === suggestedId,
  }))
}
function chooseLot(item, lot) {
  const suggestedId = item.lotesSugeridos[0]?.id
  const next = { ...swaps.value }
  if (lot.loteId === suggestedId && item.lotesSugeridos.length === 1) delete next[item.produtoId]
  else next[item.produtoId] = { lot, reason: next[item.produtoId]?.reason || '' }
  swaps.value = next
  emit('dismiss-error')
}
function setReason(item, value) {
  swaps.value = { ...swaps.value, [item.produtoId]: { ...swaps.value[item.produtoId], reason: value } }
}

function buildStockPayload() {
  const out = []
  for (const item of stockItems.value) {
    for (const lot of item.lots) {
      const qty = item.swap ? item.quantidadeSugerida : lot.quantidadeSugeridaNesteLote
      if (!lot.id || !qty) continue
      out.push({
        loteId: lot.id,
        produtoId: item.produtoId,
        quantidade: qty,
        snapshotLote: {
          numeroLote: lot.numeroLote,
          dataValidade: new Date(lot.dataValidade).toISOString(),
          quantidadeConsumida: qty,
          nomeProduto: item.nomeProduto,
        },
        ...(item.swap
          ? { trocaLote: { loteOriginalId: item.lotesSugeridos[0].id, loteOriginalNumero: item.lotesSugeridos[0].numeroLote, motivoTroca: item.swap.reason.trim() } }
          : {}),
      })
    }
  }
  return out
}

// ─── Avançar, voltar e enviar ────────────────────────────────────────────────
// Motivo que impede avançar da etapa 2 (e enviar). Vazio = pode seguir.
const blockedReason = computed(() => {
  if (!selected.value) return 'Escolha o procedimento'
  if (quantityError.value) return quantityError.value
  if (discountError.value) return discountError.value
  if (showStock.value && stockState.value === 'loading') return 'Verificando o estoque…'
  if (showStock.value && stockState.value === 'error') return 'Não foi possível verificar o estoque. Tente de novo para continuar.'
  if (showStock.value && missingItems.value.length) return 'Falta produto no estoque. Registre a entrada do produto para continuar.'
  if (swapReasonMissing.value) return 'Informe o motivo da troca de lote'
  return ''
})
const stepTwoNotice = computed(() => (attemptedSteps[2] || stockState.value === 'loading' ? blockedReason.value : ''))

// Bloqueia o Continuar da etapa (StepDrawer :before-next) e mostra o motivo.
function validateStep(step) {
  if (step === 1 && !selected.value) { attemptedSteps[1] = true; return false }
  if (step === 2 && blockedReason.value) { attemptedSteps[2] = true; return false }
  return true
}

function submit() {
  if (props.isLoading || blockedReason.value) return
  const payload = {
    procedureId: selected.value._id,
    quantity: quantity.value,
    discountValue: discountMoney.value > 0 ? discountMoney.value : 0,
    clientRequestId,
  }
  if (props.appointmentId) {
    payload.appointmentId = props.appointmentId
    payload.lotesConsumo = buildStockPayload()
  }
  emit('save', payload)
}

watch(selectedId, (id) => {
  quantity.value = 1
  quantityText.value = '1'
  discountInput.value = ''
  attemptedSteps[2] = false
  suggestion.value = null
  stockState.value = 'idle'
  altLots.value = {}
  if (id) loadStock()
})
watch(() => props.submitError, (err) => {
  if (err?.refreshStock) {
    altLots.value = {}
    loadStock()
  }
})

onMounted(() => {
  if (proceduresStore.procedures.length === 0) loadProcedures()
})

function openStock() {
  emit('close')
  router.push({ name: 'estoque-dashboard' })
}
</script>

<template>
  <!-- Cabeçalho, etapas e rodapé vêm do padrão: docs/sidebar-etapas.md -->
  <StepDrawer
    v-model:step="currentStep"
    title="Adicionar procedimento"
    :subtitle="subtitle"
    :steps="steps"
    :finish-label="appointmentId ? 'Adicionar ao atendimento' : 'Adicionar'"
    :loading="isLoading"
    :error="submitError?.message || ''"
    error-title="Não foi possível adicionar."
    retry-label="Tentar de novo"
    :before-next="validateStep"
    @back="emit('dismiss-error')"
    @finish="submit"
    @close="$emit('close')"
  >
    <div class="ap-content">
      <!-- ===== ETAPA 1: PROCEDIMENTO ===== -->
      <div v-show="currentStep === 1" class="ap-step">
        <AppSearchInput v-model="search" placeholder="Buscar por nome" aria-label="Buscar procedimento por nome" autofocus />
        <div v-if="categories.length" class="ap-cats" role="group" aria-label="Categorias">
          <AppButton
            v-for="c in categories"
            :key="c"
            size="sm"
            :variant="c === category ? 'secondary' : 'outline'"
            :aria-pressed="c === category"
            @click="category = c"
          >{{ c }}</AppButton>
        </div>

        <div v-if="loadingProcedures" class="ap-list" aria-busy="true">
          <span v-for="n in 5" :key="n" class="ap-skeleton"></span>
        </div>
        <div v-else-if="proceduresError" class="ap-alert is-red" role="alert">
          <AlertCircle :size="16" aria-hidden="true" /><span>{{ proceduresError }}</span>
          <AppButton size="sm" variant="outline" @click="loadProcedures"><RotateCcw :size="14" />Tentar de novo</AppButton>
        </div>
        <div v-else class="ap-list" role="radiogroup" aria-label="Procedimentos">
          <button
            v-for="p in filtered"
            :key="p._id"
            type="button"
            role="radio"
            :aria-checked="p._id === selectedId"
            class="ap-row"
            :class="{ 'is-on': p._id === selectedId }"
            @click="pick(p)"
          >
            <span class="ap-radio" aria-hidden="true"><span></span></span>
            <span class="ap-row-text">
              <span class="ap-row-title"><span class="ap-row-name">{{ p.name }}</span><span v-if="p.added" class="ap-pill is-green">Já neste atendimento</span></span>
              <span class="ap-row-meta">{{ [p.category, p.typeLabel].filter(Boolean).join(' · ') }}</span>
            </span>
            <span v-if="p.priceLabel" class="ap-row-price">{{ p.priceLabel }}</span>
          </button>
          <p v-if="filtered.length === 0" class="ap-empty">
            {{ procedures.length ? `Nenhum procedimento com “${search}”.` : 'Nenhum procedimento cadastrado. Cadastre em Procedimentos para lançar aqui.' }}
          </p>
        </div>
        <p v-if="procedureError" class="ap-field-error" role="alert"><AlertCircle :size="14" aria-hidden="true" />{{ procedureError }}</p>
      </div>

      <!-- ===== ETAPA 2: QUANTIDADE E VALOR (+ ESTOQUE) ===== -->
      <div v-if="currentStep === 2 && selected" class="ap-step">
        <div class="ap-selected">
          <span class="ap-selected-icon" aria-hidden="true"><Syringe :size="18" /></span>
          <div class="ap-selected-text">
            <strong>{{ selected.name }}</strong>
            <span>{{ [selected.category, selected.typeLabel, selected.priceLabel].filter(Boolean).join(' · ') }}</span>
          </div>
        </div>

        <div class="ap-grid">
          <div class="ap-field">
            <span class="ap-label">Quantidade ({{ selected.unit }})</span>
            <div class="ap-qty">
              <AppButton variant="outline" size="lg" aria-label="Diminuir quantidade" :disabled="quantity <= step" @click="setQuantity(quantity - step)"><Minus :size="16" /></AppButton>
              <FormInput
                class="ap-qty-input"
                :model-value="quantityText"
                :error="quantityError"
                :input-attrs="{ inputmode: 'decimal', 'aria-label': 'Quantidade' }"
                @update:model-value="onQuantityText"
              />
              <AppButton variant="outline" size="lg" aria-label="Aumentar quantidade" @click="setQuantity(quantity + step)"><Plus :size="16" /></AppButton>
            </div>
            <div class="ap-quick">
              <AppButton
                v-for="q in quickValues"
                :key="q"
                size="sm"
                :variant="q === quantity ? 'secondary' : 'outline'"
                @click="setQuantity(q)"
              >{{ num(q) }} {{ selected.unit }}</AppButton>
            </div>
          </div>

          <div v-if="canSeeValues()" class="ap-field">
            <span class="ap-label">Desconto</span>
            <div class="ap-discount">
              <div class="ap-seg" role="group" aria-label="Tipo de desconto">
                <AppButton size="lg" :variant="discountMode === 'pct' ? 'secondary' : 'outline'" :aria-pressed="discountMode === 'pct'" @click="setMode('pct')">%</AppButton>
                <AppButton size="lg" :variant="discountMode === 'brl' ? 'secondary' : 'outline'" :aria-pressed="discountMode === 'brl'" @click="setMode('brl')">R$</AppButton>
              </div>
              <FormInput
                v-model="discountInput"
                class="ap-discount-input"
                :placeholder="discountMode === 'pct' ? '0' : '0,00'"
                :error="discountError"
                :input-attrs="{ inputmode: 'decimal', 'aria-label': 'Valor do desconto' }"
                @update:model-value="emit('dismiss-error')"
              />
            </div>
            <span v-if="!discountError" class="ap-hint">{{ discountHint }}</span>
          </div>
        </div>

        <div v-if="canSeeValues()" class="ap-summary">
          <div><span>{{ num(quantity) }} {{ selected.unit }} × {{ brl(selected.unitPrice) }}</span><span>{{ brl(original) }}</span></div>
          <div v-if="discountMoney > 0" class="is-red"><span>Desconto</span><span>−{{ brl(discountMoney) }}</span></div>
          <div class="is-total"><span>Valor final</span><span>{{ brl(finalValue) }}</span></div>
        </div>

        <!-- Consumo de estoque, na mesma etapa, logo abaixo do valor -->
        <section v-if="showStock" class="ap-stock-section">
          <div class="ap-section-head"><h3>Consumo de estoque</h3><span>Usamos primeiro os lotes que vencem antes</span></div>

          <div v-if="stockState === 'loading'" class="ap-list" aria-busy="true"><span class="ap-skeleton"></span></div>

          <div v-else-if="stockState === 'error'" class="ap-alert is-amber" role="alert">
            <AlertTriangle :size="16" aria-hidden="true" />
            <span><strong>Não foi possível verificar o estoque.</strong> O servidor não respondeu. O procedimento só é salvo com o consumo confirmado.</span>
            <AppButton size="sm" variant="outline" @click="loadStock"><RotateCcw :size="14" />Tentar de novo</AppButton>
          </div>

          <template v-else-if="stockState === 'ready'">
            <div v-for="m in missingItems" :key="m.nomeProduto" class="ap-alert is-red" role="alert">
              <AlertCircle :size="16" aria-hidden="true" />
              <span><strong>Falta {{ m.nomeProduto }} no estoque.</strong> São necessárias {{ num(m.needed) }} {{ m.unit }} e há {{ num(m.available) }} {{ m.unit }} em lotes válidos. Registre a entrada do produto para adicionar este procedimento.</span>
              <AppButton size="sm" variant="outline" @click="openStock"><ExternalLink :size="14" />Abrir estoque</AppButton>
            </div>

            <div v-if="stockItems.length" class="ap-stock">
              <div v-for="item in stockItems" :key="item.produtoId" class="ap-stock-row" :class="{ 'is-soon': item.soon }">
                <div class="ap-stock-main">
                  <span class="ap-stock-icon" aria-hidden="true"><Package :size="16" /></span>
                  <div class="ap-stock-text">
                    <span class="ap-stock-title">
                      <span class="ap-stock-name">{{ item.nomeProduto }}</span>
                      <span v-if="item.soon" class="ap-pill is-amber">Vence em {{ daysUntil(item.soon.dataValidade) }} {{ daysUntil(item.soon.dataValidade) === 1 ? 'dia' : 'dias' }}</span>
                      <span v-if="item.swap" class="ap-pill is-blue">Lote trocado</span>
                    </span>
                    <span class="ap-stock-meta">Lote {{ item.lotLabel }} · vence {{ dateBR(item.firstLot?.dataValidade) }} · saldo {{ num(item.firstLot?.saldoAtual || 0) }} {{ item.unidadeMedida }}</span>
                  </div>
                  <span class="ap-stock-use">{{ num(item.quantidadeSugerida) }} {{ item.unidadeMedida }}</span>
                  <AppButton size="sm" variant="outline" :aria-expanded="openItem === item.produtoId" @click="toggleItem(item)"><ArrowLeftRight :size="14" />Trocar lote</AppButton>
                </div>

                <div v-if="openItem === item.produtoId" class="ap-lots" role="radiogroup" :aria-label="`Escolher lote de ${item.nomeProduto}`">
                  <p v-if="altLots[item.produtoId]?.state === 'loading'" class="ap-muted"><LoaderCircle :size="14" class="ap-spin" /> Buscando lotes…</p>
                  <p v-else-if="altLots[item.produtoId]?.state === 'error'" class="ap-muted">
                    Os lotes não carregaram.
                    <AppButton size="sm" variant="ghost" @click="loadAltLots(item)">Tentar de novo</AppButton>
                  </p>
                  <template v-else>
                    <button
                      v-for="l in lotOptions(item)"
                      :key="l.loteId"
                      type="button"
                      role="radio"
                      :aria-checked="l.on"
                      :disabled="!l.enough"
                      class="ap-lot"
                      :class="{ 'is-on': l.on }"
                      @click="chooseLot(item, l)"
                    >
                      <span class="ap-radio" aria-hidden="true"><span></span></span>
                      <span class="ap-lot-text">Lote <strong>{{ l.numeroLote }}</strong> · vence {{ dateBR(l.dataValidade) }}</span>
                      <span class="ap-lot-stock">{{ l.enough ? `saldo ${num(l.saldoAtual)} ${item.unidadeMedida}` : 'saldo insuficiente' }}</span>
                    </button>
                    <FormInput
                      v-if="item.swap"
                      label="Motivo da troca"
                      :model-value="item.swap.reason"
                      placeholder="Ex.: lote aberto na sala"
                      :error="reasonError(item)"
                      :input-attrs="{ maxlength: 500 }"
                      @update:model-value="setReason(item, $event)"
                    />
                    <span v-if="item.swap && !reasonError(item)" class="ap-hint">Fica no histórico do estoque. Pelo menos 5 letras.</span>
                  </template>
                </div>
              </div>
            </div>
            <p v-else-if="!missingItems.length" class="ap-muted">Nenhum produto do estoque está ligado a este procedimento.</p>
          </template>
        </section>

        <p v-if="stepTwoNotice" class="ap-field-error" role="alert"><AlertCircle :size="14" aria-hidden="true" />{{ stepTwoNotice }}</p>
      </div>

      <!-- ===== ETAPA 3: RESUMO ===== -->
      <div v-if="currentStep === 3 && selected" class="ap-step">
        <p class="ap-lead">Confira os dados antes de adicionar ao atendimento.</p>

        <div class="ap-review">
          <div class="ap-review-head">
            <span class="ap-selected-icon" aria-hidden="true"><Syringe :size="18" /></span>
            <div class="ap-selected-text">
              <strong>{{ selected.name }}</strong>
              <span>{{ [selected.category, selected.typeLabel].filter(Boolean).join(' · ') }}</span>
            </div>
          </div>
          <dl class="ap-review-list">
            <div><dt>Quantidade</dt><dd>{{ num(quantity) }} {{ selected.unit }}</dd></div>
            <div><dt>Valor unitário</dt><dd>{{ formatCatalogPrice(selected.unitPrice) }}</dd></div>
            <template v-if="canSeeValues()">
              <div><dt>Subtotal</dt><dd>{{ brl(original) }}</dd></div>
              <div v-if="discountMoney > 0" class="is-red"><dt>Desconto</dt><dd>−{{ brl(discountMoney) }}</dd></div>
              <div class="is-total"><dt>Valor final</dt><dd>{{ brl(finalValue) }}</dd></div>
            </template>
          </dl>
        </div>

        <div v-if="showStock" class="ap-review">
          <div class="ap-section-head"><h3>Consumo de estoque</h3></div>
          <ul v-if="stockItems.length" class="ap-review-stock">
            <li v-for="item in stockItems" :key="item.produtoId">
              <span class="ap-stock-icon" aria-hidden="true"><Package :size="16" /></span>
              <span class="ap-review-stock-text">
                <strong>{{ item.nomeProduto }}</strong>
                <span>Lote {{ item.lotLabel }}<template v-if="item.swap"> · trocado: {{ item.swap.reason }}</template></span>
              </span>
              <span class="ap-stock-use">{{ num(item.quantidadeSugerida) }} {{ item.unidadeMedida }}</span>
            </li>
          </ul>
          <p v-else class="ap-muted">Nenhum produto do estoque está ligado a este procedimento.</p>
        </div>

      </div>
    </div>
  </StepDrawer>
</template>

<style scoped>
.ap-content { display: flex; flex-direction: column; color: var(--ds-slate-900); font-size: 14px; }
.ap-step { display: flex; flex-direction: column; gap: 1rem; animation: ap-in var(--ds-duration-base, 240ms) ease-out both; }
.ap-lead { margin: 0; color: var(--ds-slate-600); }
.ap-muted { margin: 0; color: var(--ds-slate-500); font-size: 13px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ap-section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.ap-section-head h3 { margin: 0; font-size: 15px; font-weight: 600; }
.ap-section-head span { font-size: 13px; color: var(--ds-slate-500); }
.ap-field-error { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ds-text-danger); }

.ap-cats { display: flex; gap: 6px; flex-wrap: wrap; }

.ap-list { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); overflow: hidden; display: flex; flex-direction: column; }
.ap-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border: none; background: var(--ds-surface); cursor: pointer; font: inherit; text-align: left; transition: background-color var(--ds-duration-fast) ease; }
.ap-row + .ap-row { border-top: 1px solid var(--ds-border-subtle); }
.ap-row:hover { background: var(--ds-slate-50); }
.ap-row.is-on { background: var(--ds-brand-50); box-shadow: inset 3px 0 0 var(--azul-principal); }
.ap-row:focus-visible, .ap-lot:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: -2px; }
.ap-row-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ap-row-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ap-row-name { font-weight: 600; color: var(--ds-slate-900); }
.ap-row-meta { font-size: 13px; color: var(--ds-slate-500); }
.ap-row-price { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ap-empty { margin: 0; padding: 16px; color: var(--ds-slate-500); font-size: 13px; }
.ap-skeleton { height: 60px; background: linear-gradient(90deg, var(--ds-slate-100), var(--ds-slate-50), var(--ds-slate-100)); background-size: 200% 100%; animation: ap-shimmer 1.2s linear infinite; }
.ap-skeleton + .ap-skeleton { border-top: 1px solid var(--ds-surface); }

.ap-pill { font-size: 12px; font-weight: 600; border-radius: 999px; padding: 1px 8px; white-space: nowrap; }
.ap-pill.is-green { color: var(--ds-emerald-700); background: var(--ds-emerald-50); }
.ap-pill.is-amber { color: var(--ds-amber-700); background: var(--ds-amber-50); }
.ap-pill.is-blue { color: var(--ds-brand-700); background: var(--ds-indigo-50); }

.ap-radio { width: 16px; height: 16px; border-radius: 999px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; flex-shrink: 0; border: 2px solid var(--ds-slate-300); }
.ap-radio span { width: 6px; height: 6px; border-radius: 999px; background: var(--azul-principal); transform: scale(0); transition: transform var(--ds-duration-fast) ease; }
.is-on .ap-radio { border-color: var(--azul-principal); }
.is-on .ap-radio span { transform: scale(1); }

.ap-selected, .ap-review-head { display: flex; align-items: center; gap: 12px; }
.ap-selected { padding: 14px 16px; border: 1px solid var(--ds-brand-200); background: var(--ds-brand-50); border-radius: var(--ds-radius-lg); }
.ap-selected-icon { width: 36px; height: 36px; border-radius: 10px; background: var(--azul-principal); color: var(--branco); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ap-selected-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ap-selected-text strong { font-size: 15px; font-weight: 600; }
.ap-selected-text span { font-size: 13px; color: var(--ds-slate-600); }

.ap-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.ap-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.ap-label { font-size: 13px; font-weight: 500; color: var(--ds-slate-700); }
.ap-hint { font-size: 12px; color: var(--ds-slate-500); }
.ap-qty, .ap-discount { display: flex; align-items: flex-start; gap: 8px; }
.ap-qty-input, .ap-discount-input { flex: 1; min-width: 0; }
.ap-qty-input :deep(input) { text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }
.ap-seg { display: flex; gap: 4px; flex-shrink: 0; }
.ap-quick { display: flex; gap: 6px; flex-wrap: wrap; }

.ap-summary { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-slate-50); padding: 12px 16px; display: flex; flex-direction: column; gap: 6px; font-variant-numeric: tabular-nums; }
.ap-summary > div { display: flex; justify-content: space-between; gap: 12px; color: var(--ds-slate-600); }
.ap-summary > div.is-red { color: var(--ds-red-700); }
.ap-summary > div.is-total { padding-top: 6px; border-top: 1px dashed var(--ds-slate-200); font-weight: 600; font-size: 15px; color: var(--ds-slate-900); }

.ap-stock-section { display: flex; flex-direction: column; gap: 12px; padding-top: 4px; }
.ap-stock { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); overflow: hidden; }
.ap-stock-row { padding: 12px 14px; transition: background-color var(--ds-duration-fast) ease; }
.ap-stock-row + .ap-stock-row { border-top: 1px solid var(--ds-border-subtle); }
.ap-stock-row.is-soon { background: var(--ds-orange-50); }
.ap-stock-main { display: flex; align-items: center; gap: 12px; }
.ap-stock-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--ds-slate-100); color: var(--ds-slate-600); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ap-stock-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ap-stock-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ap-stock-name { font-weight: 600; }
.ap-stock-meta { font-size: 13px; color: var(--ds-slate-500); }
.ap-stock-use { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ap-lots { margin: 10px 0 0 44px; display: flex; flex-direction: column; gap: 6px; }
.ap-lot { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: var(--ds-radius-md); cursor: pointer; font: 13px/1.3 inherit; text-align: left; border: 1px solid var(--ds-border); background: var(--ds-surface); transition: border-color var(--ds-duration-fast) ease, background-color var(--ds-duration-fast) ease; }
.ap-lot.is-on { border-color: var(--azul-principal); background: var(--ds-brand-50); }
.ap-lot:disabled { cursor: not-allowed; opacity: 0.55; }
.ap-lot-text { flex: 1; }
.ap-lot-text strong { font-weight: 600; }
.ap-lot-stock { color: var(--ds-slate-500); font-variant-numeric: tabular-nums; white-space: nowrap; }

.ap-review { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.ap-review-list { margin: 0; display: flex; flex-direction: column; gap: 6px; font-variant-numeric: tabular-nums; }
.ap-review-list > div { display: flex; justify-content: space-between; gap: 12px; color: var(--ds-slate-600); }
.ap-review-list dt, .ap-review-list dd { margin: 0; }
.ap-review-list > div.is-red { color: var(--ds-red-700); }
.ap-review-list > div.is-total { padding-top: 8px; border-top: 1px dashed var(--ds-slate-200); font-weight: 600; font-size: 16px; color: var(--ds-slate-900); }
.ap-review-stock { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.ap-review-stock li { display: flex; align-items: center; gap: 12px; }
.ap-review-stock-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ap-review-stock-text strong { font-weight: 600; }
.ap-review-stock-text span { font-size: 13px; color: var(--ds-slate-500); }

.ap-alert { display: flex; align-items: flex-start; gap: 12px; padding: 12px 16px; border-radius: var(--ds-radius-lg); font-size: 13px; line-height: 1.45; animation: ap-in 200ms ease-out; }
.ap-alert > svg { flex-shrink: 0; margin-top: 1px; }
.ap-alert > span { flex: 1; }
.ap-alert > .app-button { flex-shrink: 0; align-self: center; }
.ap-alert.is-red { background: var(--ds-red-50); border: 1px solid var(--ds-red-200); color: var(--ds-red-900); }
.ap-alert.is-red > svg { color: var(--ds-red-600); }
.ap-alert.is-amber { background: var(--ds-amber-50); border: 1px solid var(--ds-amber-200); color: var(--ds-amber-900); }
.ap-alert.is-amber > svg { color: var(--ds-amber-700); }

.ap-spin { animation: ap-spin 900ms linear infinite; }
@keyframes ap-in { from { opacity: 0; transform: translate3d(0, 6px, 0); } to { opacity: 1; transform: none; } }
@keyframes ap-spin { to { transform: rotate(360deg); } }
@keyframes ap-shimmer { to { background-position: -200% 0; } }

@media (max-width: 640px) {
  .ap-grid { grid-template-columns: 1fr; }
  .ap-section-head span { display: none; }
  /* Nome e lote ocupam a linha toda; quantidade e "Trocar lote" vão para baixo. */
  .ap-stock-main { flex-wrap: wrap; row-gap: 8px; }
  .ap-stock-text { flex: 1 1 calc(100% - 44px); }
  .ap-stock-use { margin-left: 44px; }
  .ap-stock-main > .app-button { margin-left: auto; }
  .ap-lots { margin-left: 0; }
  .ap-alert { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) {
  .ap-step, .ap-alert, .ap-spin, .ap-skeleton { animation: none; }
}
</style>
