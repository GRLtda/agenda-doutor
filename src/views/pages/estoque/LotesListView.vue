<script setup>
// Lotes em casa pela validade: o que já venceu, o que vence em cada mês e, à parte, os que acabaram. Documentação: docs/estoque.md
import { computed, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import StockForms from '@/components/estoque/StockForms.vue'
import StockNote from '@/components/estoque/StockNote.vue'
import StockPage from '@/components/estoque/StockPage.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useStockCatalog } from '@/composables/useStockCatalog'
import { useEstoqueStore } from '@/stores/estoque'
import { countBy, formatAmount, LOT_STAGES, lotDeadline, lotStage, matchesText, measureOf, monthLabel, validityLabel } from '@/utils/stock'

const { can } = usePermissions()
const store = useEstoqueStore()
const { products, lots, isLoading, failed, load } = useStockCatalog()

const stage = ref('')
const search = ref('')
const counts = computed(() => (isLoading.value ? null : countBy(lots.value, 'stage', LOT_STAGES)))

// ---- Encerrados ---- Usados até o fim ou descartados: só carregam quando alguém pede.
const showClosed = ref(false)
const closed = ref(null)
const closedFailed = ref('')
async function loadClosed() {
  closedFailed.value = ''
  const parts = await Promise.all(['ZERADO', 'DESCARTADO'].map(status => store.listar('lotes', { status })))
  const wrong = parts.find(({ success }) => !success)
  if (wrong) { closedFailed.value = wrong.error; return false }
  closed.value = parts.flatMap(({ itens }) => itens).filter(({ produto }) => produto).map(lot => ({ ...lot, stage: lotStage(lot), product: lot.produto })).sort((a, b) => new Date(b.dataValidade) - new Date(a.dataValidade))
  return true
}
function toggleClosed() {
  showClosed.value = !showClosed.value
  if (!showClosed.value) return
  stage.value = ''
  loadClosed()
}
watch(stage, value => { if (value) showClosed.value = false })
const isWaiting = computed(() => isLoading.value || (showClosed.value && !closed.value && !closedFailed.value))
async function refresh() { return (await Promise.all([load(), showClosed.value ? loadClosed() : true])).every(Boolean) }

// ---- Lista ----
const CLOSED = { empty: 'Usados até o fim', discarded: 'Descartados' }
const groupOf = lot => CLOSED[lot.stage] || (lot.stage === 'expired' ? 'Vencidos' : monthLabel(lot.dataValidade))
const visible = computed(() => (showClosed.value ? closed.value || [] : lots.value)
  .filter(lot => (!stage.value || lot.stage === stage.value) && matchesText([lot.product.nome, lot.numeroLote, lot.fornecedor, lot.notaFiscal], search.value)))
const groups = computed(() => {
  const found = new Map()
  for (const lot of visible.value) found.set(groupOf(lot), [...(found.get(groupOf(lot)) || []), lot])
  return [...found]
})
const chosen = computed(() => LOT_STAGES.find(({ key }) => key === stage.value))
const heading = computed(() => (showClosed.value ? 'Lotes que acabaram' : chosen.value?.title || chosen.value?.label || 'Todos os lotes'))
const isBlank = computed(() => !isLoading.value && !lots.value.length && !showClosed.value)
const colorOf = lot => LOT_STAGES.find(({ key }) => key === lot.stage)?.color || 'var(--ds-slate-300)'
const leftOf = ({ saldoAtual, saldoInicial }) => (saldoInicial > 0 ? Math.min(100, saldoAtual / saldoInicial * 100) : 0)
const forms = ref(null)
const isClosed = lot => Boolean(CLOSED[lot.stage])
</script>

<template>
  <StockPage class="stock-lots" title="Lotes" subtitle="O que tem em casa, pela data de validade." :refresh="refresh">
    <template v-if="can('estoque.edit') && products.length" #actions><AppButton size="sm" variant="primary" @click="forms.entry()"><AnimatedIcon name="add" :size="16" />Entrada</AppButton></template>

    <StockNote v-if="failed" framed title="Não carregou" :text="failed" role="alert"><AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></StockNote>
    <template v-else>
      <SituationOverview v-if="!isBlank" v-model="stage" :items="LOT_STAGES" :counts="counts" :nouns="['lote em casa', 'lotes em casa']" label="Lotes por validade" />
      <PatientPanel class="lots" :title="heading" flush :aria-busy="isWaiting">
        <template #actions>
          <span class="tools">
            <AppButton v-if="stage" class="extra" size="sm" variant="outline" @click="stage = ''">Limpar</AppButton>
            <AppButton v-else class="extra" size="sm" variant="outline" @click="toggleClosed">{{ showClosed ? 'Ver os que tem em casa' : 'Ver os que acabaram' }}</AppButton>
            <PatientSearch v-model="search" title="Buscar lote" label="Buscar lote por número, produto, fornecedor ou nota fiscal" placeholder="Número ou produto" />
          </span>
        </template>
        <ul v-if="isWaiting" aria-hidden="true"><li v-for="n in 8" :key="n" class="waiting"><span><AppSkeleton :width="n % 2 ? '42%' : '32%'" height="14px" /><AppSkeleton width="24%" height="12px" /></span><AppSkeleton width="120px" height="14px" /></li></ul>
        <StockNote v-else-if="showClosed && closedFailed" title="Não carregou" :text="closedFailed" role="alert"><AppButton size="sm" variant="outline" @click="loadClosed">Tentar de novo</AppButton></StockNote>
        <StockNote v-else-if="isBlank" title="Nenhum lote em casa" :text="can('estoque.edit') ? 'Registre a entrada quando o produto chegar, com o número do lote e a validade.' : 'Quando a clínica registrar uma entrada, o lote aparece aqui.'" />
        <StockNote v-else-if="!visible.length" title="Nada encontrado" :text="search.trim() ? `Nada com “${search.trim()}”. Tente o número do lote ou o nome do produto.` : 'Nenhum lote por aqui.'" />
        <template v-else>
          <section v-for="[name, items] in groups" :key="name" :aria-label="name">
            <h3>{{ name }}</h3>
            <ul>
              <li v-for="lot in items" :key="lot._id" class="lot">
                <span class="what"><router-link :to="{ name: 'estoque-produto-detalhe', params: { id: lot.product._id } }">{{ lot.product.nome }}</router-link><small>Lote {{ lot.numeroLote }}</small></span>
                <span class="from"><span>{{ lot.fornecedor }}</span><small>{{ lot.notaFiscal }}</small></span>
                <span class="amount"><template v-if="lot.stage !== 'discarded'"><b>{{ formatAmount(lot.saldoAtual) }} <small>de {{ formatAmount(lot.saldoInicial) }} {{ measureOf(lot.product.unidadeMedida, lot.saldoInicial) }}</small></b><span class="bar" aria-hidden="true"><i :style="{ width: `${leftOf(lot)}%`, background: colorOf(lot) }" /></span></template></span>
                <span class="validity" :class="`is-${lot.stage}`"><b v-if="!isClosed(lot)">{{ lotDeadline(lot) }}</b><small>{{ validityLabel(lot.dataValidade) }}</small></span>
                <AppDropdownActions v-if="!isClosed(lot) && (can('estoque.edit') || (can('estoque.baixa') && lot.stage !== 'expired'))" menu-width="170px">
                  <template #icon><AnimatedIcon name="more" :size="20" /></template>
                  <template #default="{ close }">
                    <button v-if="can('estoque.baixa') && lot.stage !== 'expired'" type="button" class="dropdown-item" @click="close(); forms.withdraw(lot.product, lot)"><AnimatedIcon name="minus" :size="16" />Dar baixa</button>
                    <button v-if="can('estoque.edit')" type="button" class="dropdown-item delete" @click="close(); forms.discard(lot)"><AnimatedIcon name="trash" :size="16" />Descartar</button>
                  </template>
                </AppDropdownActions>
              </li>
            </ul>
          </section>
        </template>
      </PatientPanel>
    </template>
    <StockForms ref="forms" :products="products" @changed="refresh" />
  </StockPage>
</template>

<style scoped src="../../../components/estoque/stockList.css"></style>
<style scoped>
.lots { flex: 1 1 0; min-height: 420px; }
.lots :deep(.card) { overflow-y: auto; overscroll-behavior: contain; }
.lot { position: relative; display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) minmax(150px, .8fr) 150px 40px; align-items: center; gap: var(--ds-space-4); min-height: 62px; padding: 9px var(--ds-space-2) 9px var(--ds-space-4); font-size: var(--ds-font-base); transition: background-color var(--ds-duration-base) ease; }
.lot:hover { background: var(--ds-surface-subtle); }
.lot > span { display: grid; min-width: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.what a { font-weight: 500; text-decoration: none; color: var(--ds-text); }
.what a::after { position: absolute; inset: 0; content: ''; } /* a linha toda abre o produto */
.what a:focus-visible { outline: none; }
.what a:focus-visible::after { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.lot > :deep(.actions-wrapper) { position: relative; z-index: 1; display: flex; justify-content: center; }
small { font-size: var(--ds-font-sm); font-weight: 400; color: var(--ds-text-muted); }
.from span { font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.amount { gap: 6px; }
b { font-weight: 600; }
.bar { height: 6px; border-radius: 99px; overflow: hidden; background: var(--ds-surface-muted); }
.bar i { display: block; height: 100%; border-radius: inherit; }
.validity { justify-items: end; text-align: right; }
.validity b { font-weight: 500; }
.is-expired b { color: var(--ds-red-600); }
.is-soon b { color: var(--ds-orange-700); }
@container (max-width: 860px) {
  .lot { grid-template-columns: minmax(0, 1.4fr) minmax(130px, .8fr) 140px 40px; }
  .from { display: none !important; }
}
@container (max-width: 620px) {
  .lots { flex: none; min-height: 0; }
  .lot { grid-template-columns: minmax(0, 1fr) auto 36px; gap: 8px var(--ds-space-2); padding-block: 12px; }
  .amount { grid-area: 2 / 1 / 3 / 3; grid-template-columns: auto minmax(60px, 1fr); align-items: center; gap: var(--ds-space-3) !important; }
  .lot > :deep(.actions-wrapper) { grid-area: 1 / 3 / 3 / 4; }
}
@media (prefers-reduced-motion: reduce) { .lot { transition: none; } }
</style>
