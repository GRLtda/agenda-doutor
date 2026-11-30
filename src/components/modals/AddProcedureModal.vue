<script setup>
// "Adicionar procedimento", fiel à página "Adicionar procedimento" do artefato
// "Atendimento do médico — Redesenho". Procedimento e baixa de estoque são salvos
// juntos pela API (POST /records/procedures, contrato PROCEDURE_*), e o envio leva
// um clientRequestId para repetir com segurança. Documentação: docs/atendimento.md#adicionar-procedimento
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertCircle, AlertTriangle, ArrowLeftRight, Check, ChevronRight, ExternalLink,
  LoaderCircle, Minus, Package, Plus, RotateCcw, Search, Syringe, X,
} from 'lucide-vue-next'
import SideDrawer from '@/components/global/SideDrawer.vue'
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

const brl = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0)
const num = (value) => String(Math.round(value * 100) / 100).replace('.', ',')
const dateBR = (value) => (value ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '')
const daysUntil = (value) => Math.max(0, Math.ceil((new Date(value) - Date.now()) / 86400000))

const TYPE_LABEL = { UNIT: 'Por unidade', ML: 'Por mL', FIXED: 'Valor fixo' }
const UNIT = { UNIT: 'U', ML: 'mL', FIXED: 'un' }
const STEP = { UNIT: 1, ML: 0.1, FIXED: 1 }
const QUICK = { UNIT: [10, 20, 50], ML: [0.5, 1, 2], FIXED: [1, 2] }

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
    priceLabel: type === 'FIXED' ? brl(unitPriceOf(p)) : `${brl(unitPriceOf(p))}/${UNIT[type]}`,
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
function change() {
  selectedId.value = null
  emit('dismiss-error')
}

// ─── 2. Quantidade e valor ───────────────────────────────────────────────────
const quantity = ref(1)
const discountMode = ref('brl') // 'brl' | 'pct'
const discountInput = ref('')

const step = computed(() => STEP[selected.value?.type || 'FIXED'])
const quickValues = computed(() => QUICK[selected.value?.type || 'FIXED'])
function setQuantity(value) {
  const rounded = Math.round(value * 100) / 100
  quantity.value = Math.max(step.value, rounded)
}
function onQuantityInput(event) {
  const parsed = Number(String(event.target.value).replace(',', '.'))
  if (Number.isFinite(parsed) && parsed > 0) quantity.value = Math.round(parsed * 100) / 100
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
  if (discountError.value) return discountError.value
  if (!discountNumber.value) return 'Sem desconto'
  if (discountMode.value === 'pct') return `Equivale a ${brl(discountMoney.value)}`
  return original.value > 0 ? `Equivale a ${num((discountMoney.value / original.value) * 100)}%` : ''
})
function setMode(mode) {
  if (mode === discountMode.value) return
  discountMode.value = mode
  discountInput.value = ''
}

// ─── 3. Consumo de estoque ───────────────────────────────────────────────────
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

// ─── Envio ───────────────────────────────────────────────────────────────────
const blockedReason = computed(() => {
  if (!selected.value) return 'Escolha o procedimento'
  if (discountError.value) return discountError.value
  if (showStock.value && stockState.value === 'loading') return 'Verificando o estoque…'
  if (showStock.value && stockState.value === 'error') return 'Estoque não verificado'
  if (showStock.value && missingItems.value.length) return 'Falta produto no estoque'
  if (swapReasonMissing.value) return 'Informe o motivo da troca de lote'
  return ''
})
const footHint = computed(() => (blockedReason.value && selected.value ? blockedReason.value : `Valor final · ${num(quantity.value)} ${selected.value?.unit || ''}`))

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
  discountInput.value = ''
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
  <SideDrawer size="wide" body-class="ap-body" @close="$emit('close')">
    <template #header="{ close }">
      <header class="ap-header">
        <span class="ap-header-icon" aria-hidden="true"><Syringe :size="20" /></span>
        <div class="ap-header-text">
          <h2>Adicionar procedimento</h2>
          <p v-if="subtitle">{{ subtitle }}</p>
        </div>
        <button type="button" class="ap-close" aria-label="Fechar" @click="close"><X :size="18" /></button>
      </header>
    </template>

    <div class="ap-content">
      <!-- ===== 1. PROCEDIMENTO ===== -->
      <section class="ap-section">
        <div class="ap-step"><span class="ap-step-n">1</span><h3>Procedimento</h3></div>

        <div v-if="!selected" class="ap-pick ap-in">
          <label class="ap-search">
            <Search :size="16" aria-hidden="true" />
            <input v-model="search" type="search" placeholder="Buscar por nome" aria-label="Buscar procedimento por nome" autofocus />
          </label>
          <div v-if="categories.length" class="ap-cats" role="group" aria-label="Categorias">
            <button
              v-for="c in categories"
              :key="c"
              type="button"
              class="ap-cat"
              :class="{ 'is-on': c === category }"
              :aria-pressed="c === category"
              @click="category = c"
            >{{ c }}</button>
          </div>

          <div v-if="loadingProcedures" class="ap-list" aria-busy="true">
            <span v-for="n in 5" :key="n" class="ap-skeleton"></span>
          </div>
          <div v-else-if="proceduresError" class="ap-alert is-red" role="alert">
            <AlertCircle :size="16" aria-hidden="true" /><span>{{ proceduresError }}</span>
            <button type="button" class="ap-alert-btn is-red" @click="loadProcedures"><RotateCcw :size="14" />Tentar de novo</button>
          </div>
          <div v-else class="ap-list">
            <button v-for="p in filtered" :key="p._id" type="button" class="ap-row" @click="pick(p)">
              <span class="ap-row-text">
                <span class="ap-row-title"><span class="ap-row-name">{{ p.name }}</span><span v-if="p.added" class="ap-pill is-green">Já neste atendimento</span></span>
                <span class="ap-row-meta">{{ [p.category, p.typeLabel].filter(Boolean).join(' · ') }}</span>
              </span>
              <span class="ap-row-price">{{ p.priceLabel }}</span>
              <ChevronRight :size="16" class="ap-row-chevron" aria-hidden="true" />
            </button>
            <p v-if="filtered.length === 0" class="ap-empty">
              {{ procedures.length ? `Nenhum procedimento com “${search}”.` : 'Nenhum procedimento cadastrado. Cadastre em Procedimentos para lançar aqui.' }}
            </p>
          </div>
        </div>

        <div v-else class="ap-selected ap-in">
          <span class="ap-selected-icon" aria-hidden="true"><Syringe :size="18" /></span>
          <div class="ap-selected-text">
            <strong>{{ selected.name }}</strong>
            <span>{{ [selected.category, selected.typeLabel, selected.priceLabel].filter(Boolean).join(' · ') }}</span>
          </div>
          <button type="button" class="ap-change" @click="change">Trocar</button>
        </div>
      </section>

      <template v-if="selected">
        <!-- ===== 2. QUANTIDADE E VALOR ===== -->
        <section class="ap-section ap-in">
          <div class="ap-step"><span class="ap-step-n">2</span><h3>Quantidade e valor</h3></div>

          <div class="ap-grid">
            <div class="ap-field">
              <span class="ap-label">Quantidade ({{ selected.unit }})</span>
              <div class="ap-stepper">
                <button type="button" aria-label="Diminuir" :disabled="quantity <= step" @click="setQuantity(quantity - step)"><Minus :size="16" /></button>
                <label class="ap-stepper-value">
                  <input :value="num(quantity)" inputmode="decimal" aria-label="Quantidade" @change="onQuantityInput" />
                  <span>{{ selected.unit }}</span>
                </label>
                <button type="button" aria-label="Aumentar" @click="setQuantity(quantity + step)"><Plus :size="16" /></button>
              </div>
              <div class="ap-quick">
                <button v-for="q in quickValues" :key="q" type="button" :class="{ 'is-on': q === quantity }" @click="setQuantity(q)">{{ num(q) }} {{ selected.unit }}</button>
              </div>
            </div>

            <div class="ap-field">
              <span class="ap-label">Desconto</span>
              <div class="ap-discount" :class="{ 'has-error': discountError }">
                <div class="ap-seg" role="group" aria-label="Tipo de desconto">
                  <button type="button" :class="{ 'is-on': discountMode === 'pct' }" :aria-pressed="discountMode === 'pct'" @click="setMode('pct')">%</button>
                  <button type="button" :class="{ 'is-on': discountMode === 'brl' }" :aria-pressed="discountMode === 'brl'" @click="setMode('brl')">R$</button>
                </div>
                <input v-model="discountInput" inputmode="decimal" :placeholder="discountMode === 'pct' ? '0' : '0,00'" aria-label="Valor do desconto" @input="emit('dismiss-error')" />
                <span v-if="discountMode === 'pct'" class="ap-suffix">%</span>
              </div>
              <span class="ap-hint" :class="{ 'is-error': discountError }">{{ discountHint }}</span>
            </div>
          </div>

          <div class="ap-summary">
            <div><span>{{ num(quantity) }} {{ selected.unit }} × {{ brl(selected.unitPrice) }}</span><span>{{ brl(original) }}</span></div>
            <div v-if="discountMoney > 0" class="is-red"><span>Desconto</span><span>−{{ brl(discountMoney) }}</span></div>
            <div class="is-total"><span>Valor final</span><span>{{ brl(finalValue) }}</span></div>
          </div>
        </section>

        <!-- ===== 3. ESTOQUE ===== -->
        <section v-if="showStock" class="ap-section ap-in">
          <div class="ap-step"><span class="ap-step-n">3</span><h3>Consumo de estoque</h3><span class="ap-step-aside">Usamos primeiro os lotes que vencem antes</span></div>

          <div v-if="stockState === 'loading'" class="ap-list" aria-busy="true"><span class="ap-skeleton"></span></div>

          <div v-else-if="stockState === 'error'" class="ap-alert is-amber" role="alert">
            <AlertTriangle :size="16" aria-hidden="true" />
            <span><strong>Não foi possível verificar o estoque.</strong> O servidor não respondeu. O procedimento só é salvo com o consumo confirmado.</span>
            <button type="button" class="ap-alert-btn is-amber" @click="loadStock"><RotateCcw :size="14" />Tentar de novo</button>
          </div>

          <template v-else-if="stockState === 'ready'">
            <div v-for="m in missingItems" :key="m.nomeProduto" class="ap-alert is-red" role="alert">
              <AlertCircle :size="16" aria-hidden="true" />
              <span><strong>Falta {{ m.nomeProduto }} no estoque.</strong> São necessárias {{ num(m.needed) }} {{ m.unit }} e há {{ num(m.available) }} {{ m.unit }} em lotes válidos. Registre a entrada do produto para adicionar este procedimento.</span>
              <button type="button" class="ap-alert-btn is-red" @click="openStock"><ExternalLink :size="14" />Abrir estoque</button>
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
                  <button type="button" class="ap-swap" :aria-expanded="openItem === item.produtoId" @click="toggleItem(item)"><ArrowLeftRight :size="14" />Trocar lote</button>
                </div>

                <div v-if="openItem === item.produtoId" class="ap-lots ap-in" role="radiogroup" :aria-label="`Escolher lote de ${item.nomeProduto}`">
                  <p v-if="altLots[item.produtoId]?.state === 'loading'" class="ap-muted"><LoaderCircle :size="14" class="ap-spin" /> Buscando lotes…</p>
                  <p v-else-if="altLots[item.produtoId]?.state === 'error'" class="ap-muted">Os lotes não carregaram. <button type="button" class="ap-link" @click="loadAltLots(item)">Tentar de novo</button></p>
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
                    <label v-if="item.swap" class="ap-reason">
                      <span class="ap-label">Motivo da troca</span>
                      <input :value="item.swap.reason" maxlength="500" placeholder="Ex.: lote aberto na sala" @input="setReason(item, $event.target.value)" />
                      <span v-if="(item.swap.reason || '').trim().length < 5" class="ap-hint">Fica no histórico do estoque. Pelo menos 5 letras.</span>
                    </label>
                  </template>
                </div>
              </div>
            </div>
            <p v-else-if="!missingItems.length" class="ap-muted">Nenhum produto do estoque está ligado a este procedimento.</p>
          </template>
        </section>
      </template>
    </div>

    <template #footer="{ close }">
      <footer class="ap-footer">
        <div v-if="submitError?.message" class="ap-alert is-red" role="alert">
          <AlertCircle :size="16" aria-hidden="true" />
          <span><strong>Não foi possível adicionar.</strong> {{ submitError.message }}</span>
        </div>
        <div class="ap-footer-row">
          <div v-if="selected" class="ap-total">
            <span :class="{ 'is-warn': blockedReason }">{{ footHint }}</span>
            <strong>{{ brl(finalValue) }}</strong>
          </div>
          <span class="ap-spacer"></span>
          <button type="button" class="ap-btn ap-btn-muted" @click="close">Cancelar</button>
          <button
            type="button"
            class="ap-btn ap-btn-primary"
            :class="{ 'is-blocked': !!blockedReason }"
            :aria-disabled="!!blockedReason || isLoading"
            :title="blockedReason"
            @click="submit"
          >
            <LoaderCircle v-if="isLoading" :size="16" class="ap-spin" />
            <Check v-else :size="16" :stroke-width="2.5" />
            <template v-if="isLoading">Adicionando…</template>
            <template v-else-if="submitError?.message">Tentar de novo</template>
            <template v-else><span class="ap-label-long">Adicionar ao atendimento</span><span class="ap-label-short">Adicionar</span></template>
          </button>
        </div>
      </footer>
    </template>
  </SideDrawer>
</template>

<style scoped>
:global(.drawer-body.ap-body) { padding: 0; gap: 0; }

.ap-header { padding: 20px 24px 16px; display: flex; align-items: flex-start; gap: 16px; border-bottom: 1px solid #eef1f5; color: #0f172a; }
.ap-header-icon { width: 40px; height: 40px; border-radius: 10px; background: #eef2ff; color: #0057ff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ap-header-text { flex: 1; min-width: 0; }
.ap-header-text h2 { margin: 0; font-size: 20px; font-weight: 600; }
.ap-header-text p { margin: 4px 0 0; color: #64748b; font-size: 14px; }
.ap-close { width: 36px; height: 36px; border: none; border-radius: 8px; background: #f3f4f6; color: #334155; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
.ap-close:hover { background: #e5e7eb; }

.ap-content { padding: 20px 24px 24px; display: flex; flex-direction: column; gap: 24px; color: #0f172a; font-size: 14px; }
.ap-section { display: flex; flex-direction: column; gap: 12px; }
.ap-step { display: flex; align-items: center; gap: 8px; }
.ap-step h3 { margin: 0; font-size: 15px; font-weight: 600; }
.ap-step-n { width: 22px; height: 22px; border-radius: 999px; background: #e0ebff; color: #0046cc; font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ap-step-aside { margin-left: auto; font-size: 13px; color: #64748b; text-align: right; }
.ap-muted { margin: 0; color: #64748b; font-size: 13px; display: flex; align-items: center; gap: 6px; }
.ap-link { border: none; background: none; color: #0057ff; font: 500 13px/1 inherit; cursor: pointer; padding: 0; }

.ap-pick { display: flex; flex-direction: column; gap: 10px; }
.ap-search { height: 44px; border: 1px solid #e5e7eb; border-radius: 10px; display: flex; align-items: center; gap: 8px; padding: 0 12px; color: #94a3b8; transition: border-color 150ms ease, box-shadow 150ms ease; }
.ap-search:focus-within { border-color: #0057ff; box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.15); }
.ap-search input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; font: inherit; color: #0f172a; }
.ap-cats { display: flex; gap: 6px; flex-wrap: wrap; }
.ap-cat { height: 32px; padding: 0 12px; border-radius: 999px; font: 500 13px/1 inherit; cursor: pointer; border: 1px solid #e5e7eb; background: #fff; color: #334155; transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease; }
.ap-cat:hover { border-color: #c7d2e1; }
.ap-cat.is-on { border-color: #c7d7fe; background: #e0ebff; color: #0046cc; font-weight: 600; }

.ap-list { border: 1px solid #e6eaf0; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }
.ap-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border: none; background: #fff; cursor: pointer; font: inherit; text-align: left; transition: background-color 120ms ease; }
.ap-row + .ap-row { border-top: 1px solid #eef1f5; }
.ap-row:hover { background: #f8fafc; }
.ap-row-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ap-row-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ap-row-name { font-weight: 600; color: #0f172a; }
.ap-row-meta { font-size: 13px; color: #64748b; }
.ap-row-price { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ap-row-chevron { color: #cbd5e1; flex-shrink: 0; }
.ap-empty { margin: 0; padding: 16px; color: #64748b; font-size: 13px; }
.ap-skeleton { height: 60px; background: linear-gradient(90deg, #f1f5f9, #f8fafc, #f1f5f9); background-size: 200% 100%; animation: ap-shimmer 1.2s linear infinite; }
.ap-skeleton + .ap-skeleton { border-top: 1px solid #fff; }

.ap-pill { font-size: 12px; font-weight: 600; border-radius: 999px; padding: 1px 8px; white-space: nowrap; }
.ap-pill.is-green { color: #047857; background: #ecfdf5; }
.ap-pill.is-amber { color: #b45309; background: #fffbeb; }
.ap-pill.is-blue { color: #0046cc; background: #eef2ff; }

.ap-selected { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid #0057ff; background: #f5f8ff; border-radius: 12px; box-shadow: inset 0 0 0 1px #0057ff; }
.ap-selected-icon { width: 36px; height: 36px; border-radius: 10px; background: #0057ff; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ap-selected-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ap-selected-text strong { font-size: 15px; font-weight: 600; }
.ap-selected-text span { font-size: 13px; color: #475569; }
.ap-change { height: 34px; padding: 0 12px; border: 1px solid #c7d7fe; border-radius: 8px; background: #fff; color: #0046cc; font: 600 13px/1 inherit; cursor: pointer; }
.ap-change:hover { background: #eef2ff; }

.ap-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
.ap-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.ap-label { font-size: 13px; font-weight: 500; color: #334155; }
.ap-hint { font-size: 12px; color: #64748b; }
.ap-hint.is-error { color: #b91c1c; }
.ap-stepper { display: flex; align-items: center; height: 48px; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; transition: border-color 150ms ease, box-shadow 150ms ease; }
.ap-stepper:focus-within { border-color: #0057ff; box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.15); }
.ap-stepper > button { width: 48px; height: 100%; border: none; background: #f8fafc; color: #334155; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: background-color 120ms ease; }
.ap-stepper > button:first-child { border-right: 1px solid #eef1f5; }
.ap-stepper > button:last-child { border-left: 1px solid #eef1f5; }
.ap-stepper > button:hover:not(:disabled) { background: #eef2f7; }
.ap-stepper > button:disabled { color: #cbd5e1; cursor: not-allowed; }
.ap-stepper-value { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }
.ap-stepper-value input { width: 4.5ch; border: none; outline: none; background: transparent; font: inherit; text-align: right; color: #0f172a; }
.ap-quick { display: flex; gap: 6px; flex-wrap: wrap; }
.ap-quick button { height: 28px; padding: 0 10px; border-radius: 999px; font: 500 12px/1 inherit; cursor: pointer; border: 1px solid #e5e7eb; background: #fff; color: #475569; transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease; }
.ap-quick button.is-on { border-color: #c7d7fe; background: #eef2ff; color: #0046cc; }

.ap-discount { display: flex; height: 48px; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; transition: border-color 150ms ease, box-shadow 150ms ease; }
.ap-discount:focus-within { border-color: #0057ff; box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.15); }
.ap-discount.has-error { border-color: #ef4444; box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.15); }
.ap-seg { display: flex; padding: 4px; gap: 2px; background: #f8fafc; border-right: 1px solid #eef1f5; }
.ap-seg button { width: 36px; border: none; border-radius: 8px; font: 500 13px/1 inherit; cursor: pointer; background: transparent; color: #64748b; transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease; }
.ap-seg button.is-on { background: #fff; color: #0f172a; font-weight: 600; box-shadow: 0 1px 2px rgb(16 24 40 / 0.08); }
.ap-discount input { flex: 1; min-width: 0; border: none; outline: none; padding: 0 14px; font: 600 18px/1 inherit; font-variant-numeric: tabular-nums; color: #0f172a; background: transparent; }
.ap-suffix { display: flex; align-items: center; padding-right: 14px; font-size: 16px; font-weight: 600; color: #64748b; }

.ap-summary { border: 1px solid #e6eaf0; border-radius: 12px; background: #f8fafc; padding: 12px 16px; display: flex; flex-direction: column; gap: 6px; font-variant-numeric: tabular-nums; }
.ap-summary > div { display: flex; justify-content: space-between; gap: 12px; color: #475569; }
.ap-summary > div.is-red { color: #b91c1c; }
.ap-summary > div.is-total { padding-top: 6px; border-top: 1px dashed #e2e8f0; font-weight: 600; font-size: 15px; color: #0f172a; }

.ap-stock { border: 1px solid #e6eaf0; border-radius: 12px; overflow: hidden; }
.ap-stock-row { padding: 12px 14px; transition: background-color 150ms ease; }
.ap-stock-row + .ap-stock-row { border-top: 1px solid #eef1f5; }
.ap-stock-row.is-soon { background: #fffdf5; }
.ap-stock-main { display: flex; align-items: center; gap: 12px; }
.ap-stock-icon { width: 32px; height: 32px; border-radius: 8px; background: #f1f5f9; color: #475569; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ap-stock-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ap-stock-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ap-stock-name { font-weight: 600; }
.ap-stock-meta { font-size: 13px; color: #64748b; }
.ap-stock-use { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ap-swap { height: 32px; padding: 0 10px; border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; color: #334155; font: 500 13px/1 inherit; cursor: pointer; display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.ap-swap:hover { background: #f8fafc; }
.ap-lots { margin: 10px 0 0 44px; display: flex; flex-direction: column; gap: 6px; }
.ap-lot { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; cursor: pointer; font: 13px/1.3 inherit; text-align: left; border: 1px solid #e6eaf0; background: #fff; transition: border-color 150ms ease, background-color 150ms ease; }
.ap-lot.is-on { border-color: #0057ff; background: #f5f8ff; }
.ap-lot:disabled { cursor: not-allowed; opacity: 0.55; }
.ap-lot-text { flex: 1; }
.ap-lot-text strong { font-weight: 600; }
.ap-lot-stock { color: #64748b; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ap-radio { width: 16px; height: 16px; border-radius: 999px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; flex-shrink: 0; border: 2px solid #cbd5e1; }
.ap-radio span { width: 6px; height: 6px; border-radius: 999px; background: #0057ff; transform: scale(0); transition: transform 150ms ease; }
.is-on .ap-radio { border-color: #0057ff; }
.is-on .ap-radio span { transform: scale(1); }
.ap-reason { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
.ap-reason input { height: 40px; border: 1px solid #e5e7eb; border-radius: 10px; padding: 0 12px; font: inherit; color: #0f172a; outline: none; }
.ap-reason input:focus { border-color: #0057ff; box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.15); }

.ap-alert { display: flex; align-items: flex-start; gap: 12px; padding: 12px 16px; border-radius: 12px; font-size: 13px; line-height: 1.45; animation: ap-in 200ms ease-out; }
.ap-alert > svg { flex-shrink: 0; margin-top: 1px; }
.ap-alert > span { flex: 1; }
.ap-alert.is-red { background: #fef2f2; border: 1px solid #fecaca; color: #7f1d1d; }
.ap-alert.is-red > svg { color: #dc2626; }
.ap-alert.is-amber { background: #fffbeb; border: 1px solid #fde68a; color: #78350f; }
.ap-alert.is-amber > svg { color: #b45309; }
.ap-alert-btn { flex-shrink: 0; align-self: center; height: 32px; padding: 0 12px; border-radius: 8px; background: #fff; font: 600 13px/1 inherit; cursor: pointer; display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.ap-alert-btn.is-red { border: 1px solid #fecaca; color: #b91c1c; }
.ap-alert-btn.is-amber { border: 1px solid #fde68a; color: #92400e; }

.ap-footer { width: 100%; border-top: 1px solid #eef1f5; padding: 16px 24px; display: flex; flex-direction: column; gap: 12px; background: #fff; }
.ap-footer-row { display: flex; align-items: center; gap: 8px; }
.ap-spacer { flex: 1; }
.ap-label-short { display: none; }
.ap-total { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.ap-total span { font-size: 12px; color: #64748b; }
.ap-total span.is-warn { color: #b45309; }
.ap-total strong { font-size: 18px; font-weight: 650; font-variant-numeric: tabular-nums; }
.ap-btn { height: 44px; padding: 0 16px; border-radius: 10px; font: 500 14px/1 inherit; display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; border: none; white-space: nowrap; transition: filter 150ms ease, background-color 150ms ease, transform 100ms ease; }
.ap-btn:active { transform: translateY(1px); }
.ap-btn-muted { background: #f3f4f6; color: #334155; }
.ap-btn-muted:hover { background: #e5e7eb; }
.ap-btn-primary { padding: 0 20px; background: linear-gradient(180deg, #1a6bff, #0057ff); color: #fff; font-weight: 600; }
.ap-btn-primary:hover { filter: brightness(1.05); }
.ap-btn-primary.is-blocked { background: #93b4ff; cursor: not-allowed; }

.ap-spin { animation: ap-spin 900ms linear infinite; }
.ap-in { animation: ap-in 240ms ease-out both; }
@keyframes ap-in { from { opacity: 0; transform: translate3d(0, 6px, 0); } to { opacity: 1; transform: none; } }
@keyframes ap-spin { to { transform: rotate(360deg); } }
@keyframes ap-shimmer { to { background-position: -200% 0; } }

@media (max-width: 640px) {
  .ap-grid { grid-template-columns: 1fr; }
  .ap-step-aside { display: none; }
  /* Nome e lote ocupam a linha toda; quantidade e "Trocar lote" vão para baixo. */
  .ap-stock-main { flex-wrap: wrap; row-gap: 8px; }
  .ap-stock-text { flex: 1 1 calc(100% - 44px); }
  .ap-stock-use { margin-left: 44px; }
  .ap-stock-main > .ap-swap { margin-left: auto; }
  .ap-lots { margin-left: 0; }
  /* Total numa linha, Cancelar e Adicionar lado a lado embaixo. */
  .ap-footer { padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); }
  .ap-footer-row { flex-wrap: wrap; }
  .ap-total { width: 100%; flex-direction: row; align-items: baseline; justify-content: space-between; }
  .ap-spacer { display: none; }
  .ap-footer-row .ap-btn-primary { flex: 1; min-width: 0; }
  .ap-label-long { display: none; }
  .ap-label-short { display: inline; }
}
@media (prefers-reduced-motion: reduce) {
  .ap-in, .ap-alert, .ap-spin, .ap-skeleton { animation: none; }
}
</style>
