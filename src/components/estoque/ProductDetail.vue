<script setup>
// Produto aberto: quanto tem e quanto falta para o mínimo, os lotes com a validade e quem mexeu por último.
import { computed, onMounted, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useEstoqueStore } from '@/stores/estoque'
import { shortDate } from '@/utils/clinicRecords'
import { amountLabel, formatAmount, lotDeadline, lotStage, measureOf, validityLabel } from '@/utils/stock'
import StockLevel from './StockLevel.vue'
import StockMoveRow from './StockMoveRow.vue'

const props = defineProps({ product: { type: Object, required: true }, canEdit: Boolean, canWithdraw: Boolean })
defineEmits(['edit', 'remove', 'entry', 'withdraw', 'discard'])
const store = useEstoqueStore()

const usable = computed(() => props.product.lots.filter(({ stage }) => stage !== 'expired'))
const facts = computed(() => [props.product.categoria, props.product.fabricante].filter(Boolean).join(' · '))
const status = computed(() => {
  const { balance, quantidadeMinima: minimum, unidadeMedida, situation } = props.product
  if (situation === 'inactive') return 'Produto inativo'
  if (!(minimum > 0)) return balance ? 'Sem mínimo definido' : 'Nenhum lote em casa'
  const missing = minimum - balance
  return missing > 0 ? `${missing < 2 ? 'Falta' : 'Faltam'} ${amountLabel(missing, unidadeMedida)} para o mínimo de ${formatAmount(minimum)}` : `O mínimo é ${amountLabel(minimum, unidadeMedida)}`
})

// ---- Movimentações e lotes que já acabaram ---- Só deste produto; recarregam quando o saldo dele muda.
const SHOWN = 6
const moves = ref(null)
const movesFailed = ref('')
async function loadMoves() {
  movesFailed.value = ''
  const result = await store.listar('movimentacoes', { produtoId: props.product._id }, 1)
  if (result.success) moves.value = result.itens
  else if (!moves.value) movesFailed.value = result.error
}
const closed = ref(null) // null: ainda não pediu
const isOpening = ref(false)
const closedFailed = ref('')
async function loadClosed() {
  isOpening.value = true
  closedFailed.value = ''
  const result = await store.listar('lotes', { produtoId: props.product._id })
  isOpening.value = false
  if (!result.success) { closedFailed.value = result.error; return }
  closed.value = result.itens.map(lot => ({ ...lot, stage: lotStage(lot) })).filter(({ stage }) => ['empty', 'discarded'].includes(stage)).reverse()
}
onMounted(loadMoves)
watch(() => props.product.lots.map(({ _id, saldoAtual, status: state }) => `${_id}${saldoAtual}${state}`).join(), () => { loadMoves(); if (closed.value) loadClosed() })
</script>

<template>
  <PatientPanel class="product-detail" :title="product.nome" flush>
    <template v-if="canEdit || canWithdraw" #actions>
      <span class="tools">
        <AppButton v-if="canEdit && product.ativo !== false" size="sm" variant="outline" @click="$emit('entry')">Entrada</AppButton>
        <AppButton v-if="canWithdraw" size="sm" variant="outline" :disabled="!usable.length" @click="$emit('withdraw')">Baixa</AppButton>
        <AppDropdownActions v-if="canEdit" boxed menu-width="170px">
          <template #icon><AnimatedIcon name="more" :size="18" /></template>
          <template #default="{ close }">
            <button type="button" class="dropdown-item" @click="close(); $emit('edit')"><AnimatedIcon name="edit" :size="16" />Editar</button>
            <button type="button" class="dropdown-item delete" @click="close(); $emit('remove')"><AnimatedIcon name="trash" :size="16" />Excluir</button>
          </template>
        </AppDropdownActions>
      </span>
    </template>

    <div class="reader ds-enter" tabindex="0" role="region" :aria-label="product.nome">
      <div class="balance">
        <p><strong>{{ formatAmount(product.balance) }}</strong>{{ measureOf(product.unidadeMedida, product.balance) }}<span v-if="facts">{{ facts }}</span></p>
        <StockLevel :product="product" big />
        <p class="quiet">{{ status }}<template v-if="product.expired">. Mais {{ amountLabel(product.expired, product.unidadeMedida) }} fora da validade.</template></p>
      </div>
      <p v-if="product.descricao" class="text">{{ product.descricao }}</p>

      <section>
        <header><h3>Lotes</h3><AppButton v-if="!closed" size="sm" variant="outline" :loading="isOpening" @click="loadClosed">Ver os que acabaram</AppButton><AppButton v-else size="sm" variant="outline" @click="closed = null">Esconder os que acabaram</AppButton></header>
        <p v-if="closedFailed" class="quiet" role="alert">{{ closedFailed }}</p>
        <p v-if="!product.lots.length && !closed" class="quiet">{{ canEdit && product.ativo !== false ? 'Nenhum lote em casa. Use Entrada quando chegar.' : 'Nenhum lote em casa.' }}</p>
        <ul>
          <li v-for="lot in [...product.lots, ...(closed || [])]" :key="lot._id" class="lot" :class="`is-${lot.stage}`">
            <span><b>Lote {{ lot.numeroLote }}</b><small>{{ [lot.fornecedor, lot.notaFiscal].filter(Boolean).join(' · ') }}</small></span>
            <span class="validity"><em>{{ lotDeadline(lot) }}</em><small>{{ validityLabel(lot.dataValidade) }}</small></span>
            <strong>{{ lot.stage === 'discarded' ? '' : formatAmount(lot.saldoAtual) }}</strong>
            <AppButton v-if="canEdit && !['empty', 'discarded'].includes(lot.stage)" class="discard" size="sm" variant="ghost" :aria-label="`Descartar o lote ${lot.numeroLote}`" title="Descartar" @click="$emit('discard', lot)"><AnimatedIcon name="trash" :size="16" /></AppButton>
          </li>
        </ul>
        <p v-if="closed && !closed.length" class="quiet">Nenhum lote acabou ou foi descartado ainda.</p>
      </section>

      <section class="moves">
        <header><h3>Quem mexeu</h3><AppButton v-if="moves?.length > SHOWN" size="sm" variant="outline" :to="{ name: 'estoque-movimentacoes', query: { produto: product._id } }">Ver todas</AppButton><AppButton v-else-if="movesFailed" size="sm" variant="outline" @click="loadMoves">Tentar de novo</AppButton></header>
        <p v-if="movesFailed" class="quiet" role="alert">As movimentações não carregaram.</p>
        <ul v-else-if="!moves" aria-hidden="true"><li v-for="n in 3" :key="n" class="lot"><AppSkeleton :width="n % 2 ? '52%' : '40%'" height="14px" /></li></ul>
        <p v-else-if="!moves.length" class="quiet">Nada entrou nem saiu ainda.</p>
        <StockMoveRow v-for="move in (moves || []).slice(0, SHOWN)" :key="move._id" hide-product :move="move" :when="shortDate(move.createdAt)" />
      </section>
    </div>
  </PatientPanel>
</template>

<style scoped>
ul, p { margin: 0; padding: 0; list-style: none; }
.tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); }
/* Nome de duas linhas cabe na altura do título: os dois cartões começam juntos. */
.product-detail :deep(h2) { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-height: 1.2; }
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; font-size: var(--ds-font-base); }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.balance { display: grid; gap: var(--ds-space-3); padding: var(--ds-space-5, 20px) var(--ds-space-4) var(--ds-space-4); }
.balance > p:first-child { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px var(--ds-space-2); color: var(--ds-text-muted); }
.balance strong { font-size: 2.25rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.balance p span { margin-left: auto; font-size: var(--ds-font-sm); }
.quiet { line-height: 1.5; color: var(--ds-text-muted); }
.text { padding: 0 var(--ds-space-4) var(--ds-space-4); overflow-wrap: anywhere; white-space: pre-line; line-height: 1.5; }
section { padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4); border-top: 1px solid var(--ds-border); }
section > header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); min-height: 36px; }
h3 { font-size: var(--ds-font-base); font-weight: 600; }

.lot { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(44px, auto) 32px; align-items: center; gap: var(--ds-space-3); min-height: 54px; }
.lot + .lot { border-top: 1px solid var(--ds-border); }
.lot > span { display: grid; min-width: 0; }
.lot b { overflow-wrap: anywhere; font-weight: 500; }
.lot small, em { font-size: var(--ds-font-sm); font-style: normal; font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.validity { justify-items: end; }
em { font-weight: 500; color: var(--ds-text-secondary); }
.is-expired em { color: var(--ds-red-600); }
.is-soon em { color: var(--ds-orange-700); }
.lot > strong { font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
.discard { width: 32px; padding: 0; color: var(--ds-text-subtle); }
.discard:hover { color: var(--ds-red-600); }

.moves .move { padding-inline: 0; }
.moves .move + .move { border-top: 1px solid var(--ds-border); }
@container (max-width: 620px) { .reader { flex: none; overflow: visible; } }
@media (max-width: 768px) {
  .lot { grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(32px, auto) 40px; gap: var(--ds-space-2); }
  .discard { width: 40px; }
}
</style>
