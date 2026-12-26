<script setup>
// "Adicionar procedimento" em 3 etapas, no mesmo padrão do SideDrawer + Stepper do agendamento:
// 1. Procedimento, 2. Quantidade e valor (com o consumo de estoque logo abaixo), 3. Resumo.
// Procedimento e baixa de estoque são salvos juntos pela API (POST /v2/records/procedures,
// contrato PROCEDURE_*), e o envio leva um clientRequestId para repetir com segurança.
// Documentação: docs/atendimento.md#adicionar-procedimento
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useResizeObserver } from '@vueuse/core'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { formatCatalogPrice } from '@/utils/procedureCatalog'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import FormInput from '@/components/global/FormInput.vue'
import MoneyLines from '@/components/global/MoneyLines.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import StatusPill from '@/components/global/StatusPill.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import DiscountMode from './DiscountMode.vue'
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
const steps = computed(() => [
  { label: 'Procedimento', description: selected.value?.name || 'O que foi feito' },
  { label: 'Quantidade', description: selected.value && currentStep.value > 1 ? `${num(quantity.value)} ${selected.value.unit}` : props.appointmentId ? 'Desconto e estoque' : 'Desconto' },
  { label: 'Conferir', description: selected.value && currentStep.value > 1 && canSeeValues() ? brl(finalValue.value) : 'Antes de adicionar' },
])
const currentStep = ref(1)
// Mostra o motivo de bloqueio de cada etapa só depois da primeira tentativa de avançar.
const attemptedSteps = reactive({ 1: false, 2: false })

// ─── 1. Procedimento ─────────────────────────────────────────────────────────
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
// As categorias rolam de lado: enquanto há mais, a ponta esmaece em vez de cortar um botão.
const categoryRow = ref(null)
const fades = reactive({ before: false, after: false })
function measureCategories() {
  const row = categoryRow.value
  if (!row) return
  fades.before = row.scrollLeft > 4
  fades.after = row.scrollWidth - row.clientWidth - row.scrollLeft > 4
}
useResizeObserver(categoryRow, measureCategories)
watch(categories, () => nextTick(measureCategories))
const options = computed(() => procedures.value
  .filter((p) => category.value === 'Todos' || p.category === category.value)
  .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  .map((p) => ({ value: p._id, label: p.name, detail: [p.category, p.typeLabel].filter(Boolean).join(', '), price: p.priceLabel, added: p.added })))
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
const moneyRows = computed(() => [
  { key: 'unit', label: `${num(quantity.value)} ${selected.value.unit} de ${brl(selected.value.unitPrice)}`, value: brl(original.value) },
  // Desconto maior que o valor: a conta espera a correção, e o campo já diz o motivo.
  ...(discountMoney.value > 0 && !discountError.value ? [{ key: 'discount', label: 'Desconto', value: brl(discountMoney.value), isLess: true }] : []),
  ...(discountError.value ? [] : [{ key: 'total', label: 'Valor final', value: brl(finalValue.value), isTotal: true }]),
])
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
const stepTwoNotice = computed(() => ((attemptedSteps[2] || stockState.value === 'loading') && !quantityError.value && !discountError.value ? blockedReason.value : '')) // esses dois já aparecem no campo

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
    <!-- 1. Procedimento -->
    <PatientPanel v-show="currentStep === 1" title="O que foi feito" flush>
      <div v-if="categories.length" ref="categoryRow" class="categories" :class="{ 'fade-before': fades.before, 'fade-after': fades.after }" role="group" aria-label="Categorias" @scroll.passive="measureCategories">
        <button v-for="c in categories" :key="c" type="button" :aria-pressed="c === category" @click="category = c">{{ c }}</button>
      </div>
      <ChoiceList
        class="catalog"
        :model-value="selectedId"
        :options="options"
        label="Procedimentos"
        placeholder="Buscar procedimento"
        :loading="loadingProcedures"
        :failure="proceduresError"
        empty="Nenhum procedimento cadastrado. Cadastre em Procedimentos para lançar aqui."
        :error="procedureError"
        @update:model-value="pick({ _id: $event })"
        @retry="loadProcedures"
      >
        <template #after="{ option }">
          <StatusPill v-if="option.added" tone="success">Já lançado</StatusPill>
          <span v-if="option.price" class="price">{{ option.price }}</span>
        </template>
      </ChoiceList>
    </PatientPanel>

    <!-- 2. Quantidade, desconto e estoque -->
    <template v-if="currentStep === 2 && selected">
      <PatientPanel :title="selected.name" :hint="selected.priceLabel" flush>
        <div class="amount">
          <div class="field">
            <span class="field-label">Quantidade ({{ selected.unit }})</span>
            <div class="stepper">
              <AppButton variant="outline" size="lg" aria-label="Diminuir quantidade" :disabled="quantity <= step" @click="setQuantity(quantity - step)"><AnimatedIcon name="minus" :size="18" /></AppButton>
              <FormInput
                :model-value="quantityText"
                :error="quantityError"
                :input-attrs="{ inputmode: 'decimal', 'aria-label': 'Quantidade' }"
                @update:model-value="onQuantityText"
              />
              <AppButton variant="outline" size="lg" aria-label="Aumentar quantidade" @click="setQuantity(quantity + step)"><AnimatedIcon name="add" :size="18" /></AppButton>
            </div>
            <div class="quick"><button v-for="q in quickValues" :key="q" type="button" :aria-pressed="q === quantity" @click="setQuantity(q)">{{ num(q) }} {{ selected.unit }}</button></div>
          </div>

          <div v-if="canSeeValues()" class="field">
            <span class="field-label">Desconto</span>
            <div class="discount">
              <DiscountMode :percent="discountMode === 'pct'" @change="setMode" />
              <FormInput
                v-model="discountInput"
                :placeholder="discountMode === 'pct' ? '0' : '0,00'"
                :error="discountError"
                :input-attrs="{ inputmode: 'decimal', 'aria-label': 'Valor do desconto' }"
                @update:model-value="emit('dismiss-error')"
              />
            </div>
            <small v-if="!discountError">{{ discountHint }}</small>
          </div>
        </div>
        <MoneyLines v-if="canSeeValues()" class="money" :rows="moneyRows" />
      </PatientPanel>

      <PatientPanel v-if="showStock" title="Sai do estoque" hint="primeiro o que vence antes" flush>
        <div v-if="stockState === 'loading'" class="waiting" aria-busy="true" aria-label="Verificando o estoque"><AppSkeleton width="50%" height="14px" /><AppSkeleton width="70%" height="12px" /></div>

        <div v-else-if="stockState === 'error'" class="stock-alert" role="alert">
          <p><strong>O estoque não respondeu.</strong> O procedimento só é salvo com o consumo confirmado.</p>
          <AppButton size="sm" variant="outline" @click="loadStock"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton>
        </div>

        <template v-else-if="stockState === 'ready'">
          <div v-for="m in missingItems" :key="m.nomeProduto" class="stock-alert is-wrong" role="alert">
            <p><strong>Falta {{ m.nomeProduto }}.</strong> Precisa de {{ num(m.needed) }} {{ m.unit }} e há {{ num(m.available) }} {{ m.unit }} em lotes válidos. Registre a entrada para continuar.</p>
            <AppButton size="sm" variant="outline" @click="openStock"><AnimatedIcon name="openLink" :size="16" />Abrir estoque</AppButton>
          </div>

          <div v-for="item in stockItems" :key="item.produtoId" class="stock-item">
            <div class="stock-line">
              <span class="stock-name">
                <strong>{{ item.nomeProduto }}</strong>
                <small>Lote {{ item.lotLabel }}, vence {{ dateBR(item.firstLot?.dataValidade) }}, tem {{ num(item.firstLot?.saldoAtual || 0) }} {{ item.unidadeMedida }}</small>
                <span v-if="item.soon || item.swap" class="tags">
                  <StatusPill v-if="item.soon" tone="warning">Vence em {{ daysUntil(item.soon.dataValidade) }} {{ daysUntil(item.soon.dataValidade) === 1 ? 'dia' : 'dias' }}</StatusPill>
                  <StatusPill v-if="item.swap">Lote trocado</StatusPill>
                </span>
              </span>
              <span class="price">{{ num(item.quantidadeSugerida) }} {{ item.unidadeMedida }}</span>
              <AppButton size="sm" variant="outline" :aria-expanded="openItem === item.produtoId" @click="toggleItem(item)">{{ openItem === item.produtoId ? 'Fechar' : 'Trocar lote' }}</AppButton>
            </div>

            <div v-if="openItem === item.produtoId" class="lots">
              <ChoiceList
                :model-value="lotOptions(item).find((l) => l.on)?.loteId"
                :options="lotOptions(item).map((l) => ({ value: l.loteId, label: `Lote ${l.numeroLote}`, detail: `Vence ${dateBR(l.dataValidade)}, ${l.enough ? `tem ${num(l.saldoAtual)} ${item.unidadeMedida}` : 'não tem o suficiente'}`, disabled: !l.enough }))"
                :label="`Escolher lote de ${item.nomeProduto}`"
                placeholder="Buscar lote"
                :loading="altLots[item.produtoId]?.state === 'loading'"
                :failure="altLots[item.produtoId]?.state === 'error' ? 'Os lotes não carregaram.' : ''"
                empty="Nenhum outro lote."
                @update:model-value="chooseLot(item, lotOptions(item).find((l) => l.loteId === $event))"
                @retry="loadAltLots(item)"
              />
              <div v-if="item.swap" class="reason">
                <FormInput
                  label="Por que trocou o lote?"
                  :model-value="item.swap.reason"
                  placeholder="Ex.: lote aberto na sala"
                  :error="reasonError(item)"
                  :input-attrs="{ maxlength: 500 }"
                  @update:model-value="setReason(item, $event)"
                />
                <small v-if="!reasonError(item)">Fica no histórico do estoque. Pelo menos 5 letras.</small>
              </div>
            </div>
          </div>
          <p v-if="!stockItems.length && !missingItems.length" class="nothing">Nenhum produto do estoque está ligado a este procedimento.</p>
        </template>
      </PatientPanel>
      <p v-if="stepTwoNotice" class="notice" role="alert">{{ stepTwoNotice }}</p>
    </template>

    <!-- 3. Conferir -->
    <template v-if="currentStep === 3 && selected">
      <PatientPanel title="O que vai ser adicionado" flush>
        <SummaryRows :rows="[{ key: 'name', label: 'Procedimento', value: selected.name }, { key: 'quantity', label: 'Quantidade', value: `${num(quantity)} ${selected.unit}` }, { key: 'price', label: 'Preço', value: canSeeValues() ? '' : selected.priceLabel }]" />
        <MoneyLines v-if="canSeeValues()" class="money" :rows="moneyRows" />
      </PatientPanel>
      <PatientPanel v-if="showStock" title="Sai do estoque" flush>
        <div v-for="item in stockItems" :key="item.produtoId" class="stock-item stock-line">
          <span class="stock-name"><strong>{{ item.nomeProduto }}</strong><small>Lote {{ item.lotLabel }}<template v-if="item.swap">, trocado: {{ item.swap.reason }}</template></small></span>
          <span class="price">{{ num(item.quantidadeSugerida) }} {{ item.unidadeMedida }}</span>
        </div>
        <p v-if="!stockItems.length" class="nothing">Nenhum produto do estoque está ligado a este procedimento.</p>
      </PatientPanel>
    </template>
  </StepDrawer>
</template>

<style scoped>
p { margin: 0; line-height: 1.5; }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.price { flex: none; font-weight: 600; font-variant-numeric: tabular-nums; }
.catalog { --choice-height: 340px; }

.categories, .quick { display: flex; gap: 6px; }
.categories { overflow-x: auto; flex-shrink: 0; padding: var(--ds-space-3) var(--ds-space-3) 0; scrollbar-width: none; }
.categories button, .quick button { flex: none; height: var(--ds-control-height-sm); padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); font: inherit; color: var(--ds-text-secondary); cursor: pointer; }
.categories button:hover, .quick button:hover { border-color: var(--ds-border-control-hover); }
.categories button[aria-pressed='true'], .quick button[aria-pressed='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.categories button:focus-visible, .quick button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }

.categories { --before: 0px; --after: 0px; mask-image: linear-gradient(to right, transparent, currentColor var(--before), currentColor calc(100% - var(--after)), transparent); }
.fade-before { --before: 40px; }
.fade-after { --after: 56px; }

.amount { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ds-space-4); padding: var(--ds-space-4); }
.field { display: grid; align-content: start; gap: 0.5rem; min-width: 0; }
.field-label { font-size: 0.875rem; font-weight: 500; }
.stepper, .discount { display: flex; align-items: flex-start; gap: var(--ds-space-2); }
.stepper > :nth-child(2), .discount > :last-child { flex: 1; min-width: 0; margin: 0; }
.stepper > .app-button { flex: none; width: 44px; padding: 0; }
.money { border-top: 1px solid var(--ds-border); }

.waiting { display: grid; gap: var(--ds-space-2); padding: var(--ds-space-4); }
.stock-alert { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); }
.stock-alert strong { font-weight: 600; }
.stock-alert .app-button { flex: none; }
.is-wrong strong { color: var(--ds-text-danger); }
.stock-alert + *, .stock-item + .stock-item { border-top: 1px solid var(--ds-border); }
.stock-line { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 60px; padding: 10px var(--ds-space-4); }
.stock-name { flex: 1; display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.stock-name strong { font-weight: 500; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: var(--ds-space-1); }
.lots { border-top: 1px solid var(--ds-border); }
.reason { display: grid; gap: 6px; padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.reason > :first-child { margin: 0; }
.nothing { padding: var(--ds-space-4); color: var(--ds-text-muted); }
.notice { font-weight: 500; color: var(--ds-text-danger); }
@media (max-width: 640px) {
  .amount { grid-template-columns: minmax(0, 1fr); }
  .categories button, .quick button { height: var(--ds-control-height); }
  .stock-line { flex-wrap: wrap; }
  .stock-alert { flex-direction: column; align-items: flex-start; }
}
@media (max-width: 640px) { .amount, .stock-line, .stock-alert, .waiting, .reason, .nothing { padding-inline: var(--ds-space-3); } }
</style>
