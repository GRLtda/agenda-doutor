<script setup>
// Tudo que entrou e saiu do estoque, dia a dia, com quem fez. Com ?produto=id mostra um produto só. Documentação: docs/estoque.md
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useElementVisibility } from '@vueuse/core'
import { getMovimentacoes } from '@/api/estoque'
import AppButton from '@/components/global/AppButton.vue'
import AppliedFilters from '@/components/global/AppliedFilters.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import StockMoveRow from '@/components/estoque/StockMoveRow.vue'
import StockNote from '@/components/estoque/StockNote.vue'
import StockPage from '@/components/estoque/StockPage.vue'
import { useClinicRecords } from '@/composables/useClinicRecords'
import { MOVE_KINDS } from '@/utils/stock'
import { periodLabel, periodShortcut, toDate } from '@/utils/periodLabel'

const route = useRoute()
const router = useRouter()
const period = ref(null)
const productId = computed(() => route.query.produto || '')

/** O dia inteiro no fuso de quem usa: do primeiro minuto do começo ao último do fim. */
function range() {
  if (!period.value) return {}
  const [start, end] = [toDate(period.value[0]), toDate(period.value[1]) || toDate(period.value[0])]
  return { dataInicio: new Date(start.getFullYear(), start.getMonth(), start.getDate()).toISOString(), dataFim: new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999).toISOString() }
}
async function fetchPage(page, limit, tipo) {
  const { data } = await getMovimentacoes({ page, limit, ...(tipo !== 'Todos' && { tipo }), ...(productId.value && { produtoId: productId.value }), ...range() })
  return { data: { data: data.data.movimentacoes || [], total: data.data.pagination?.total || 0 } }
}
const list = useClinicRecords({ fetchPage, situations: MOVE_KINDS, failText: 'As movimentações não carregaram. Confira sua conexão e tente de novo.' })
const { status, records, mode, error, counts, isLoading, hasMore } = list
watch([period, productId], () => { counts.value = null; list.load(); list.loadCounts() })
async function refresh() { await list.refresh(); return !error.value }

const kind = computed({ get: () => (status.value === 'Todos' ? '' : status.value), set: key => { status.value = key || 'Todos' } })
const heading = computed(() => MOVE_KINDS.find(({ key }) => key === kind.value)?.label || 'Tudo que entrou e saiu')
const isFiltered = computed(() => Boolean(kind.value || period.value || productId.value))
const filters = computed(() => [
  period.value && { key: 'period', label: periodShortcut(period.value) || periodLabel(period.value) },
  productId.value && { key: 'product', label: records.value[0]?.produto?.nome || 'Um produto só' },
].filter(Boolean))
function removeFilter(key) {
  if (key !== 'product') period.value = null
  if (key !== 'period' && productId.value) router.replace({ name: 'estoque-movimentacoes' })
}

// ---- Dia a dia ----
const days = computed(() => {
  const found = new Map()
  for (const move of records.value) {
    const date = new Date(move.createdAt)
    const key = date.toDateString()
    if (!found.has(key)) found.set(key, { key, label: periodLabel([date, date]), moves: [] })
    found.get(key).moves.push(move)
  }
  return [...found.values()]
})
const time = value => new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const end = ref(null)
const endVisible = useElementVisibility(end)
watch([endVisible, mode], ([visible, busy]) => { if (visible && !busy && hasMore.value && !error.value) list.load('more') })
const panel = ref(null)
watch(isLoading, busy => { const box = busy && panel.value?.$el?.querySelector('.card'); if (box) box.scrollTop = 0 })
</script>

<template>
  <StockPage class="stock-moves" title="Movimentações" subtitle="O que entrou, o que saiu e quem fez. Os registros não mudam depois." :refresh="refresh">
    <SituationOverview v-if="isFiltered || !counts || records.length || error" v-model="kind" :items="MOVE_KINDS" :counts="counts" :nouns="['movimentação', 'movimentações']" label="Movimentações por tipo" />
    <AppliedFilters v-if="filters.length" :items="filters" @remove="removeFilter" @clear="removeFilter('')" />

    <PatientPanel ref="panel" class="moves" :title="heading" flush :aria-busy="isLoading">
      <template #actions>
        <span class="tools">
          <AppButton v-if="kind" size="sm" variant="outline" @click="kind = ''">Limpar</AppButton>
          <GalleryFilter v-model:period="period" label="Filtrar movimentações" :count="period ? 1 : 0" @clear="period = null" />
        </span>
      </template>
      <ul v-if="isLoading" aria-hidden="true"><li v-for="n in 8" :key="n" class="waiting"><span><AppSkeleton :width="n % 2 ? '42%' : '32%'" height="14px" /><AppSkeleton width="28%" height="12px" /></span><AppSkeleton width="150px" height="14px" /><AppSkeleton width="40px" height="14px" /></li></ul>
      <StockNote v-else-if="error && !records.length" title="Não carregou" :text="error" role="alert"><AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></StockNote>
      <StockNote v-else-if="!records.length" :title="isFiltered ? 'Nada encontrado' : 'Nada entrou nem saiu ainda'" :text="isFiltered ? 'Nenhuma movimentação com o que está filtrado.' : 'As entradas, os usos nos atendimentos e as baixas aparecem aqui, com quem fez.'" />
      <template v-else>
        <section v-for="day in days" :key="day.key" :aria-label="day.label">
          <h3>{{ day.label }}</h3>
          <ul><li v-for="move in day.moves" :key="move._id"><StockMoveRow :move="move" :when="time(move.createdAt)" /></li></ul>
        </section>
        <div ref="end" class="end">
          <AppButton v-if="error" size="sm" variant="outline" @click="list.load('more')">Não carregou. Tentar de novo</AppButton>
          <AppSkeleton v-else-if="hasMore" width="140px" height="14px" />
          <template v-else>{{ records.length }} {{ records.length === 1 ? 'movimentação' : 'movimentações' }}</template>
        </div>
      </template>
    </PatientPanel>
  </StockPage>
</template>

<style scoped src="../../../components/estoque/stockList.css"></style>
<style scoped>
.moves { flex: 1 1 0; min-height: 420px; }
.moves :deep(.card) { overflow-y: auto; overscroll-behavior: contain; }
.end { display: grid; flex: none; place-items: center; min-height: 48px; border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
@container (max-width: 620px) { .moves { flex: none; min-height: 0; } }
</style>
