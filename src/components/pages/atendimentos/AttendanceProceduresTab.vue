<script setup>
import { ref, computed, watch } from 'vue'
import { useRecordsStore } from '@/stores/records'
import { useBudgetsStore } from '@/stores/budgets'
import { getProcedureDetails } from '@/api/records'
import { describeProcedureAddError, describeProcedureRemoveError } from '@/utils/attendanceErrors'
import { brl, buildProcedureRow, buildProcedureSummary, pickApprovedBudget } from '@/utils/attendanceTabs'
import { useToast } from 'vue-toastification'
import { Syringe, Plus, FileDown, Trash2, ChevronRight, ChevronDown, Package, Wallet } from 'lucide-vue-next'
import AddProcedureModal from '@/components/modals/AddProcedureModal.vue'
import ImportBudgetModal from '@/components/modals/ImportBudgetModal.vue'

// Aba Procedimentos do atendimento. Regras de exibição em utils/attendanceTabs.js;
// documentação em docs/atendimento.md#aba-procedimentos.
const props = defineProps({
  patientId: { type: String, required: true },
  appointmentId: { type: String, required: true },
  record: { type: Object, default: null },
  disabled: { type: Boolean, default: false },
  // Paciente e horário, mostrados abaixo do título do painel de adicionar.
  subtitle: { type: String, default: '' },
})

const recordsStore = useRecordsStore()
const budgetsStore = useBudgetsStore()
const toast = useToast()

const procedures = computed(() => props.record?.procedures || [])
const existingProcedureIds = computed(() => procedures.value.map((p) => p.procedureId?._id || p.procedureId).filter(Boolean))

// ─── Detalhes (lotes baixados, quem adicionou, categoria) ─────────────────────
const details = ref({})
const detailsFailed = ref(false)
const detailsKey = computed(() => (props.record?._id ? `${props.record._id}:${procedures.value.map((p) => p._id).join(',')}` : ''))

async function loadDetails() {
  if (!props.record?._id || !procedures.value.length) {
    details.value = {}
    return
  }
  try {
    const { data } = await getProcedureDetails(props.record._id)
    details.value = data?.entries || {}
    detailsFailed.value = false
  } catch {
    detailsFailed.value = true
  }
}
watch(detailsKey, loadDetails, { immediate: true })

const rows = computed(() => procedures.value.map((p) => buildProcedureRow(p, details.value[p._id] || null)))
const stats = computed(() => buildProcedureSummary(rows.value))
const total = computed(() => brl(rows.value.reduce((s, r) => s + r.finalValue, 0)))
const discountTotal = computed(() => {
  const d = rows.value.reduce((s, r) => s + r.discountValue, 0)
  return d ? `−${brl(d)}` : brl(0)
})
const headerSubtitle = computed(() => (rows.value.length
  ? `${rows.value.length} neste atendimento · ${total.value}`
  : 'O que for adicionado aqui entra no checkout e baixa o estoque.'))

// ─── Orçamento aprovado (só com a aba vazia) ──────────────────────────────────
const approvedBudget = computed(() => pickApprovedBudget(budgetsStore.budgets || []))
watch(() => [props.patientId, rows.value.length === 0], ([patientId, empty]) => {
  if (patientId && empty && !props.disabled) budgetsStore.fetchBudgetsByPatient(patientId)
}, { immediate: true })

// ─── Linha aberta e remoção confirmada na própria linha ───────────────────────
const openId = ref(null)
const confirmId = ref(null)
const removingId = ref(null)
const removeError = ref('')

function toggle(id) {
  if (confirmId.value === id) return
  openId.value = openId.value === id ? null : id
}
function askRemove(id) {
  removeError.value = ''
  confirmId.value = id
}
function cancelRemove() {
  if (removingId.value) return
  confirmId.value = null
  removeError.value = ''
}

async function doRemove(row) {
  removingId.value = row.id
  removeError.value = ''
  const result = await recordsStore.removeProcedureFromRecord(props.record._id, row.id)
  removingId.value = null
  if (result.success) {
    confirmId.value = null
    if (openId.value === row.id) openId.value = null
    const { returned, failed } = result.stockReturn
    if (failed) toast.warning(`${row.name} saiu do atendimento, mas ${failed} ${failed === 1 ? 'item não voltou' : 'itens não voltaram'} para o estoque. Ajuste na tela de estoque.`)
    else toast.success(returned ? `${row.name} removido. Os itens voltaram para o estoque.` : `${row.name} removido.`)
    return
  }
  const e = describeProcedureRemoveError(result.cause)
  if (e.gone) {
    confirmId.value = null
    toast.info(e.message)
    return
  }
  removeError.value = e.message
}

// ─── Adicionar e importar ─────────────────────────────────────────────────────
const showAddProcedureModal = ref(false)
const showImportBudgetModal = ref(false)
const importBudgetId = ref(null)
const isAddingProcedure = ref(false)
const addError = ref(null)

/**
 * Salva o procedimento e a baixa de estoque numa chamada só (POST /records/procedures).
 * A API desfaz a baixa se o procedimento não for salvo, e o clientRequestId do painel
 * deixa repetir o envio sem duplicar. Erros ficam no rodapé do painel (contrato PROCEDURE_*).
 */
async function handleSaveProcedure(payload) {
  isAddingProcedure.value = true
  addError.value = null
  const result = await recordsStore.addProcedureToRecord(payload)
  isAddingProcedure.value = false
  if (result.success) {
    toast.success(result.replayed ? 'Este procedimento já estava salvo no atendimento.' : 'Procedimento adicionado.')
    showAddProcedureModal.value = false
    return
  }
  addError.value = describeProcedureAddError(result.cause)
}

function openAddProcedure() {
  addError.value = null
  showAddProcedureModal.value = true
}
function openImport(budgetId = null) {
  importBudgetId.value = budgetId
  showImportBudgetModal.value = true
}
async function onImported() {
  await recordsStore.fetchRecordByAppointmentId(props.appointmentId)
}
</script>

<template>
  <div class="pt">
    <div class="pt-head">
      <div class="pt-head-text">
        <h1>Procedimentos</h1>
        <p>{{ headerSubtitle }}</p>
      </div>
      <div v-if="!disabled" class="pt-actions">
        <button type="button" class="pt-btn pt-btn-outline" @click="openImport()"><FileDown :size="16" />Importar orçamento</button>
        <button type="button" class="pt-btn pt-btn-primary" @click="openAddProcedure"><Plus :size="16" />Adicionar procedimento</button>
      </div>
    </div>

    <div v-if="!rows.length && approvedBudget && !disabled" class="pt-banner">
      <Wallet :size="18" class="pt-banner-icon" />
      <span class="pt-banner-text"><strong>{{ approvedBudget.title }}</strong> {{ approvedBudget.text }}</span>
      <button type="button" class="pt-banner-btn" @click="openImport(approvedBudget.id)">Importar</button>
    </div>

    <template v-if="rows.length">
      <div class="pt-stats">
        <div v-for="st in stats" :key="st.id" class="pt-stat">
          <span class="pt-stat-label">{{ st.label }}</span>
          <strong class="pt-stat-value" :class="`is-${st.tone}`">{{ st.value }}</strong>
          <span class="pt-stat-hint">{{ st.hint }}</span>
        </div>
      </div>

      <!-- Tabela (computador) -->
      <div class="pt-table">
        <div class="pt-grid pt-thead">
          <span>Procedimento</span><span>Quantidade</span><span>Estoque</span><span>Valor</span><span class="ta-right">Total</span><span></span>
        </div>
        <div v-for="p in rows" :key="p.id" class="pt-row" :class="{ 'is-open': openId === p.id && confirmId !== p.id }">
          <div v-if="confirmId === p.id" class="pt-confirm" role="alertdialog" :aria-label="`Remover ${p.name}`">
            <Trash2 :size="18" class="pt-confirm-icon" />
            <span class="pt-confirm-text">
              <strong>Remover {{ p.name }}? </strong>
              <span v-if="removeError" class="pt-confirm-error">{{ removeError }}</span>
              <template v-else>{{ p.removeText }}</template>
            </span>
            <button type="button" class="pt-mini pt-mini-outline" :disabled="removingId === p.id" @click="cancelRemove">Cancelar</button>
            <button type="button" class="pt-mini pt-mini-danger" :disabled="removingId === p.id" @click="doRemove(p)">
              {{ removingId === p.id ? 'Removendo…' : removeError ? 'Tentar de novo' : 'Remover' }}
            </button>
          </div>
          <template v-else>
            <div
              class="pt-grid pt-line"
              role="button"
              tabindex="0"
              :aria-expanded="openId === p.id ? 'true' : 'false'"
              @click="toggle(p.id)"
              @keydown.enter.prevent="toggle(p.id)"
              @keydown.space.prevent="toggle(p.id)"
            >
              <span class="pt-name-cell">
                <ChevronRight :size="16" class="pt-chev" :class="{ 'is-open': openId === p.id }" />
                <span class="pt-icon"><Syringe :size="18" /></span>
                <span class="pt-name-text"><strong>{{ p.name }}</strong><span>{{ p.meta }}</span></span>
              </span>
              <span class="pt-qty">{{ p.qty }}</span>
              <span class="pt-stock" :class="{ 'is-none': !p.hasStock }"><Package :size="14" />{{ p.stockShort }}</span>
              <span class="pt-price">
                <span class="pt-unit">{{ p.unitPrice }}</span>
                <span v-if="p.hasDiscount" class="pt-discount">{{ p.discount }}</span>
              </span>
              <span class="pt-total">
                <span v-if="p.hasDiscount" class="pt-original">{{ p.original }}</span>
                <strong>{{ p.final }}</strong>
              </span>
              <button v-if="!disabled" type="button" class="pt-trash" aria-label="Remover procedimento" @click.stop="askRemove(p.id)"><Trash2 :size="16" /></button>
              <span v-else></span>
            </div>
            <div v-if="openId === p.id" class="pt-detail">
              <div class="pt-lots">
                <div class="pt-lots-head"><span>Baixado do estoque</span><span v-if="p.lots.length" class="pt-lots-order">vencem antes, primeiro</span></div>
                <div v-for="(l, i) in p.lots" :key="i" class="pt-lot">
                  <Package :size="16" class="pt-lot-icon" />
                  <span class="pt-lot-text"><strong>{{ l.product }}</strong><span>Lote {{ l.lot }} · vence {{ l.expires || '—' }}</span></span>
                  <strong class="pt-lot-qty">{{ l.qty }}</strong>
                </div>
                <div v-if="!p.lots.length" class="pt-lot pt-lot-empty">
                  {{ p.hasStock && detailsFailed ? 'Não foi possível carregar os lotes agora.' : 'Nenhum item foi baixado do estoque.' }}
                </div>
              </div>
              <div class="pt-money">
                <div><span>Custo estimado</span><strong>{{ p.cost }}</strong></div>
                <div><span>Lucro estimado</span><strong class="is-green">{{ p.profit }}</strong></div>
                <div class="pt-sep"></div>
                <div><span>Adicionado</span><span class="pt-added">{{ p.addedBy }}</span></div>
              </div>
            </div>
          </template>
        </div>
        <div class="pt-foot">
          <span class="pt-foot-discount">Descontos <strong>{{ discountTotal }}</strong></span>
          <span class="pt-foot-total"><span>Total</span><strong>{{ total }}</strong></span>
        </div>
      </div>

      <!-- Cartões (celular) -->
      <div class="pt-cards">
        <div v-for="p in rows" :key="p.id" class="pt-card">
          <div v-if="confirmId === p.id" class="pt-card-confirm">
            <span class="pt-confirm-text">
              <strong>Remover {{ p.name }}? </strong>
              <span v-if="removeError" class="pt-confirm-error">{{ removeError }}</span>
              <template v-else>{{ p.removeText }}</template>
            </span>
            <div class="pt-card-confirm-actions">
              <button type="button" class="pt-btn pt-btn-outline" :disabled="removingId === p.id" @click="cancelRemove">Cancelar</button>
              <button type="button" class="pt-btn pt-btn-danger" :disabled="removingId === p.id" @click="doRemove(p)">
                {{ removingId === p.id ? 'Removendo…' : removeError ? 'Tentar de novo' : 'Remover' }}
              </button>
            </div>
          </div>
          <template v-else>
            <div class="pt-card-main" role="button" tabindex="0" :aria-expanded="openId === p.id ? 'true' : 'false'" @click="toggle(p.id)" @keydown.enter.prevent="toggle(p.id)">
              <div class="pt-card-top">
                <span class="pt-icon"><Syringe :size="18" /></span>
                <span class="pt-card-name"><strong>{{ p.name }}</strong><span>{{ p.meta }}</span></span>
                <span class="pt-total">
                  <span v-if="p.hasDiscount" class="pt-original">{{ p.original }}</span>
                  <strong>{{ p.final }}</strong>
                </span>
              </div>
              <div class="pt-pills">
                <span class="pt-pill">{{ p.qty }}</span>
                <span class="pt-pill" :class="p.hasStock ? 'is-green' : ''"><Package :size="12" />{{ p.stockShort }}</span>
                <span v-if="p.hasDiscount" class="pt-pill is-red">{{ p.discount }}</span>
                <span class="pt-spacer"></span>
                <ChevronDown :size="16" class="pt-chev" :class="{ 'is-open-down': openId === p.id }" />
              </div>
            </div>
            <div v-if="openId === p.id" class="pt-card-detail">
              <div v-for="(l, i) in p.lots" :key="i" class="pt-kv"><span>{{ l.product }} · {{ l.lot }}</span><strong>{{ l.qty }}</strong></div>
              <div class="pt-kv"><span>Lucro estimado</span><strong class="is-green">{{ p.profit }}</strong></div>
              <button v-if="!disabled" type="button" class="pt-btn pt-btn-danger-outline" @click="askRemove(p.id)"><Trash2 :size="16" />Remover</button>
            </div>
          </template>
        </div>
        <div class="pt-card-total"><span>Total</span><strong>{{ total }}</strong></div>
      </div>
    </template>

    <div v-else class="pt-empty">
      <span class="pt-empty-icon"><Syringe :size="26" /></span>
      <strong>Nenhum procedimento neste atendimento</strong>
      <p>Adicione o que foi feito para calcular o valor do checkout e dar baixa no estoque automaticamente.</p>
      <div v-if="!disabled" class="pt-empty-actions">
        <button type="button" class="pt-btn pt-btn-outline" @click="openImport()"><FileDown :size="16" />Importar orçamento</button>
        <button type="button" class="pt-btn pt-btn-primary" @click="openAddProcedure"><Plus :size="16" />Adicionar procedimento</button>
      </div>
    </div>

    <AddProcedureModal
      v-if="showAddProcedureModal"
      :appointment-id="appointmentId"
      :is-loading="isAddingProcedure"
      :subtitle="subtitle"
      :existing-procedure-ids="existingProcedureIds"
      :submit-error="addError"
      @close="showAddProcedureModal = false"
      @dismiss-error="addError = null"
      @save="handleSaveProcedure"
    />

    <ImportBudgetModal
      v-if="showImportBudgetModal"
      :patient-id="patientId"
      :appointment-id="appointmentId"
      :initial-budget-id="importBudgetId"
      @imported="onImported"
      @close="showImportBudgetModal = false"
    />
  </div>
</template>

<style scoped>
.pt { display: flex; flex-direction: column; gap: 16px; max-width: 1120px; width: 100%; margin: 0 auto; color: #0f172a; font-size: 14px; animation: pt-in 240ms ease-out both; }
@keyframes pt-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

.pt-head { display: flex; gap: 12px; align-items: flex-end; justify-content: space-between; }
.pt-head-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pt-head h1 { margin: 0; font-size: 20px; font-weight: 600; color: #0f172a; }
.pt-head p { margin: 0; color: #64748b; }
.pt-actions { display: flex; gap: 8px; }

.pt-btn { height: 40px; padding: 0 14px; border-radius: 10px; font: inherit; font-size: 14px; display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; white-space: nowrap; }
.pt-btn:disabled { opacity: 0.6; cursor: default; }
.pt-btn-outline { border: 1px solid #e5e7eb; background: #fff; color: #334155; font-weight: 500; }
.pt-btn-outline:hover:not(:disabled) { background: #f3f5f8; }
.pt-btn-primary { padding: 0 16px; border: none; background: linear-gradient(180deg, #1a6bff, #0057ff); color: #fff; font-weight: 600; }
.pt-btn-danger { border: none; background: #dc2626; color: #fff; font-weight: 600; }
.pt-btn-danger-outline { margin-top: 4px; border: 1px solid #fecaca; background: #fff; color: #b91c1c; font-weight: 600; }
button:focus-visible, .pt-line:focus-visible, .pt-card-main:focus-visible { outline: 2px solid #0057ff; outline-offset: 2px; }

.pt-banner { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; background: #f5f8ff; border: 1px solid #dbe6ff; color: #1e3a8a; }
.pt-banner-icon { color: #0057ff; flex-shrink: 0; }
.pt-banner-text { flex: 1; min-width: 0; line-height: 1.45; }
.pt-banner-text strong { font-weight: 600; }
.pt-banner-btn { height: 32px; padding: 0 12px; border: 1px solid #c7d7fe; border-radius: 8px; background: #fff; color: #0046cc; font: inherit; font-weight: 600; font-size: 13px; cursor: pointer; white-space: nowrap; }
.pt-banner-btn:hover { background: #f3f5f8; }

.pt-stats { display: grid; gap: 10px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.pt-stat { padding: 14px 16px; border: 1px solid #e6eaf0; border-radius: 12px; background: #fff; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pt-stat-label { font-size: 12px; color: #64748b; }
.pt-stat-value { font-size: 20px; font-weight: 650; color: #0f172a; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pt-stat-value.is-red { color: #b91c1c; }
.pt-stat-value.is-green { color: #047857; }
.pt-stat-hint { font-size: 12px; color: #94a3b8; }

.pt-table { border: 1px solid #e6eaf0; border-radius: 14px; background: #fff; overflow: hidden; }
.pt-grid { display: grid; grid-template-columns: minmax(0, 2.4fr) 110px 150px minmax(0, 1.6fr) 120px 44px; gap: 12px; }
.pt-thead { padding: 10px 16px; background: #f9fafc; border-bottom: 1px solid #eef1f5; font-size: 12px; font-weight: 600; color: #64748b; }
.ta-right { text-align: right; }
.pt-row { position: relative; border-top: 1px solid #eef1f5; }
.pt-row.is-open::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: #0057ff; z-index: 1; }
.pt-line { align-items: center; padding: 14px 16px; cursor: pointer; background: #fff; transition: background-color 150ms ease; }
.pt-line:hover { background: #f9fbff; }
.pt-name-cell { display: flex; align-items: center; gap: 12px; min-width: 0; }
.pt-chev { color: #94a3b8; flex-shrink: 0; transition: transform 200ms ease; }
.pt-chev.is-open { transform: rotate(90deg); }
.pt-chev.is-open-down { transform: rotate(180deg); }
.pt-icon { width: 36px; height: 36px; border-radius: 10px; background: #eef2ff; color: #0057ff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.pt-name-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pt-name-text strong { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pt-name-text span { font-size: 12px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pt-qty { font-weight: 600; font-variant-numeric: tabular-nums; }
.pt-stock { display: flex; align-items: center; gap: 6px; font-size: 13px; color: #047857; }
.pt-stock.is-none { color: #94a3b8; }
.pt-price { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; }
.pt-unit { color: #64748b; }
.pt-discount { font-size: 12px; font-weight: 600; color: #b91c1c; background: #fef2f2; border-radius: 999px; padding: 2px 8px; }
.pt-total { text-align: right; display: flex; flex-direction: column; align-items: flex-end; flex-shrink: 0; }
.pt-total strong { font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pt-original { font-size: 12px; color: #94a3b8; text-decoration: line-through; white-space: nowrap; }
.pt-trash { width: 32px; height: 32px; border: none; border-radius: 8px; background: transparent; color: #94a3b8; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.pt-trash:hover { background: #f3f5f8; color: #dc2626; }

.pt-confirm { display: flex; align-items: center; gap: 12px; padding: 14px 16px; background: #fef2f2; }
.pt-confirm-icon { color: #dc2626; flex-shrink: 0; }
.pt-confirm-text { flex: 1; min-width: 0; color: #7f1d1d; line-height: 1.45; }
.pt-confirm-text strong { font-weight: 600; }
.pt-confirm-error { color: #b91c1c; }
.pt-mini { height: 34px; padding: 0 12px; border-radius: 8px; font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap; }
.pt-mini:disabled { opacity: 0.6; cursor: default; }
.pt-mini-outline { border: 1px solid #e5e7eb; background: #fff; color: #334155; font-weight: 500; }
.pt-mini-outline:hover:not(:disabled) { background: #f3f5f8; }
.pt-mini-danger { padding: 0 14px; border: none; background: #dc2626; color: #fff; font-weight: 600; }

.pt-detail { padding: 0 16px 16px 64px; display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 16px; background: #fff; animation: pt-in 240ms ease-out both; }
.pt-lots { border: 1px solid #eef1f5; border-radius: 12px; overflow: hidden; }
.pt-lots-head { padding: 8px 12px; background: #f9fafc; font-size: 12px; font-weight: 600; color: #64748b; display: flex; justify-content: space-between; }
.pt-lots-order { font-weight: 500; }
.pt-lot { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-top: 1px solid #eef1f5; font-size: 13px; }
.pt-lot-icon { color: #64748b; flex-shrink: 0; }
.pt-lot-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.pt-lot-text strong { font-weight: 600; }
.pt-lot-text span { color: #64748b; font-size: 12px; }
.pt-lot-qty { font-variant-numeric: tabular-nums; }
.pt-lot-empty { color: #64748b; }
.pt-money { border: 1px solid #eef1f5; border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 8px; font-size: 13px; align-self: start; }
.pt-money > div:not(.pt-sep) { display: flex; justify-content: space-between; gap: 12px; }
.pt-money span { color: #64748b; }
.pt-money .pt-added { color: #0f172a; text-align: right; }
.pt-sep { height: 1px; background: #eef1f5; }
.is-green { color: #047857; }

.pt-foot { display: flex; align-items: center; justify-content: flex-end; gap: 24px; padding: 14px 16px; background: #f9fafc; border-top: 1px solid #eef1f5; }
.pt-foot-discount { color: #64748b; }
.pt-foot-discount strong { color: #b91c1c; font-weight: 600; }
.pt-foot-total { display: flex; align-items: baseline; gap: 8px; }
.pt-foot-total span { color: #64748b; }
.pt-foot-total strong { font-size: 20px; font-weight: 650; color: #0f172a; font-variant-numeric: tabular-nums; }

.pt-cards { display: none; flex-direction: column; gap: 10px; }
.pt-card { border: 1px solid #e6eaf0; border-radius: 14px; background: #fff; overflow: hidden; }
.pt-card-main { padding: 14px; display: flex; flex-direction: column; gap: 10px; cursor: pointer; }
.pt-card-top { display: flex; align-items: flex-start; gap: 10px; }
.pt-card-name { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.pt-card-name strong { font-weight: 600; }
.pt-card-name span { font-size: 12px; color: #64748b; }
.pt-pills { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; }
.pt-pill { padding: 3px 8px; border-radius: 999px; background: #f1f5f9; color: #334155; font-weight: 600; display: flex; align-items: center; gap: 4px; }
.pt-pill.is-green { background: #ecfdf5; color: #047857; }
.pt-pill.is-red { background: #fef2f2; color: #b91c1c; }
.pt-spacer { flex: 1; }
.pt-card-detail { border-top: 1px solid #eef1f5; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; font-size: 13px; animation: pt-in 240ms ease-out both; }
.pt-kv { display: flex; justify-content: space-between; gap: 8px; }
.pt-kv span { color: #64748b; min-width: 0; }
.pt-card-confirm { padding: 14px; background: #fef2f2; display: flex; flex-direction: column; gap: 12px; }
.pt-card-confirm-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.pt-card-total { display: flex; align-items: center; justify-content: space-between; padding: 14px; border-radius: 14px; background: #fff; border: 1px solid #e6eaf0; }
.pt-card-total span { color: #64748b; }
.pt-card-total strong { font-size: 20px; font-weight: 650; font-variant-numeric: tabular-nums; }

.pt-empty { border: 1px dashed #d8dee8; border-radius: 16px; background: #fff; padding: 48px 24px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; }
.pt-empty-icon { width: 56px; height: 56px; border-radius: 16px; background: #eef2ff; color: #0057ff; display: flex; align-items: center; justify-content: center; }
.pt-empty strong { font-size: 16px; font-weight: 600; }
.pt-empty p { margin: 0; max-width: 420px; color: #64748b; line-height: 1.55; }
.pt-empty-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 4px; }

@media (max-width: 1080px) {
  .pt-grid { grid-template-columns: minmax(0, 2fr) 80px 140px minmax(0, 1.4fr) 110px 40px; gap: 10px; }
}

@media (max-width: 768px) {
  .pt-head { flex-direction: column; align-items: stretch; }
  .pt-actions { flex-direction: column-reverse; }
  .pt-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .pt-table { display: none; }
  .pt-cards { display: flex; }
}

@media (prefers-reduced-motion: reduce) {
  .pt, .pt-detail, .pt-card-detail { animation: none; }
  .pt-line, .pt-chev { transition: none; }
}
</style>
