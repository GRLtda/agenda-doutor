<script setup>
// Produtos do estoque: quanto tem de cada um, o que falta e o produto aberto ao lado. A rota com o id já abre o produto. Documentação: docs/estoque.md
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useElementSize } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import ProductDetail from '@/components/estoque/ProductDetail.vue'
import StockForms from '@/components/estoque/StockForms.vue'
import StockLevel from '@/components/estoque/StockLevel.vue'
import StockNote from '@/components/estoque/StockNote.vue'
import StockPage from '@/components/estoque/StockPage.vue'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'
import { usePermissions } from '@/composables/usePermissions'
import { useStockCatalog } from '@/composables/useStockCatalog'
import { useToast } from '@/lib/toast'
import { countBy, formatAmount, groupBy, matchesText, measureOf, PRODUCT_SITUATIONS } from '@/utils/stock'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
const canEdit = computed(() => can('estoque.edit'))
const { products, isLoading, isFresh, failed, load } = useStockCatalog()
const route = useRoute()
const router = useRouter()
const toast = useToast()

// ---- Lista ----
const situation = ref('')
const category = ref('')
const search = ref('')
const situations = computed(() => PRODUCT_SITUATIONS.filter(({ key }) => key !== 'inactive' || products.value.some(item => item.situation === key)))
const counts = computed(() => (isLoading.value ? null : countBy(products.value, 'situation', PRODUCT_SITUATIONS)))
const categories = computed(() => {
  const names = [...new Set(products.value.map(({ categoria }) => categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  return names.length ? [{ value: '', label: 'Todas' }, ...names.map(value => ({ value, label: value }))] : []
})
const sections = computed(() => groupBy(products.value.filter(item =>
  (!situation.value || item.situation === situation.value) && (!category.value || item.categoria === category.value) && matchesText([item.nome, item.fabricante, item.categoria], search.value),
), 'situation', PRODUCT_SITUATIONS))
const visible = computed(() => sections.value.flatMap(({ items }) => items))
const heading = computed(() => PRODUCT_SITUATIONS.find(({ key }) => key === situation.value)?.label || 'Todos os produtos')
const isBlank = computed(() => !isLoading.value && !products.value.length)
function clear() { situation.value = ''; category.value = ''; search.value = '' }

// ---- Aberto ---- No espaço largo o primeiro já vem aberto; no estreito, só no toque.
const root = ref(null)
const { width } = useElementSize(root)
const isNarrow = computed(() => width.value > 0 && width.value <= 620)
const selectedId = ref('')
const chosen = computed(() => visible.value.find(({ _id }) => _id === selectedId.value))
const current = computed(() => chosen.value || (isNarrow.value ? null : visible.value[0]))
watch([situation, category, search], () => {
  selectedId.value = ''
  const box = root.value?.$el?.querySelector('.products > .card')
  if (box) box.scrollTop = 0
}, { flush: 'sync' })
/** Abre um produto mesmo que o filtro o esconda, e leva a lista até ele. */
async function reveal(id) {
  if (!visible.value.some(({ _id }) => _id === id)) clear()
  selectedId.value = id
  await nextTick()
  showRow(id)
}
const showRow = id => root.value?.$el?.querySelector(`[data-product="${id}"]`)?.scrollIntoView?.({ block: 'nearest' })
let arrived = '' // o produto do endereço abre uma vez; depois a escolha é de quem está na tela
watch([products, isFresh, () => route.params.id, isLoading], ([list, fresh, id, busy]) => {
  if (!id || busy || arrived === id) return
  if (list.some(({ _id }) => _id === id)) { arrived = id; reveal(id) }
  else if (fresh) { toast.error('Produto não encontrado.'); router.replace({ name: 'estoque-produtos' }) }
}, { immediate: true })
let moved = '' // no celular a lista está escondida quando o produto muda de grupo: rola até ele na volta
async function close() {
  const id = moved
  moved = ''
  selectedId.value = ''
  if (route.params.id) router.replace({ name: 'estoque-produtos' })
  await nextTick(); await nextTick() // depois de a lista voltar para onde estava
  if (id) showRow(id)
}

// ---- Janelas ----
const forms = ref(null)
useCreateFromQuery(() => { if (canEdit.value) forms.value?.product() })
async function onChanged({ kind, id }) {
  if (kind === 'remove') { close(); return load() }
  const stays = !isNarrow.value || Boolean(chosen.value) // no celular, produto novo não abre sozinho
  if (stays) { kept = id; selectedId.value = visible.value.some(({ _id }) => _id === id) ? id : selectedId.value }
  await load()
  kept = ''
  if (stays && id) reveal(id)
  if (isNarrow.value) moved = id
}
let kept = ''
// O produto mexido mudou de situação e o filtro o esconderia: o filtro sai antes de a tela se redesenhar, e ele não fecha.
watch(products, () => {
  if (!kept || visible.value.some(({ _id }) => _id === kept) || !products.value.some(({ _id }) => _id === kept)) return
  clear()
  selectedId.value = kept
}, { flush: 'sync' })
</script>

<template>
  <StockPage ref="root" title="Produtos" subtitle="Quanto a clínica tem de cada um." :refresh="load" :is-open="Boolean(chosen)">
    <template v-if="canEdit" #actions><AppButton class="create" size="sm" variant="primary" aria-label="Novo produto" @click="forms.product()"><AnimatedIcon name="add" :size="16" /><span>Novo<span class="word"> produto</span></span></AppButton></template>

    <StockNote v-if="failed" framed title="Não carregou" :text="failed" role="alert"><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></StockNote>
    <StockNote v-else-if="isBlank" framed title="Nenhum produto ainda" :text="canEdit ? 'Cadastre o que a clínica usa e o mínimo que quer ter em casa. Depois é só registrar as entradas.' : 'Quando a clínica cadastrar os produtos, eles aparecem aqui.'" />
    <template v-else>
      <SituationOverview v-model="situation" class="overview" :items="situations" :counts="counts" :nouns="['produto', 'produtos']" label="Produtos por situação" />
      <PatientSplit class="split" :is-open="Boolean(chosen)" :is-single="!isLoading && !visible.length" back="Todos os produtos" @back="close">
        <template #list>
          <PatientPanel class="products" :title="heading" :hint="category" flush :aria-busy="isLoading">
            <template #actions>
              <span class="tools">
                <AppButton v-if="situation" class="extra" size="sm" variant="outline" @click="situation = ''">Limpar</AppButton>
                <GalleryFilter v-if="categories.length" v-model:category="category" class="extra" label="Filtrar produtos" no-period :category-options="categories" :count="category ? 1 : 0" @clear="category = ''" />
                <PatientSearch v-model="search" title="Buscar produto" label="Buscar produto por nome, fabricante ou categoria" placeholder="Nome ou fabricante" />
              </span>
            </template>
            <ul v-if="isLoading" aria-hidden="true"><li v-for="n in 8" :key="n" class="waiting"><span><AppSkeleton :width="n % 2 ? '62%' : '46%'" height="14px" /><AppSkeleton width="38%" height="12px" /></span><AppSkeleton width="84px" height="14px" /></li></ul>
            <StockNote v-else-if="!visible.length" title="Nada encontrado" :text="search.trim() ? `Nada com “${search.trim()}”${situation || category ? ' no que está filtrado' : ''}.` : 'Nenhum produto com esses filtros.'"><AppButton v-if="situation || category" size="sm" variant="outline" @click="situation = ''; category = ''">{{ search.trim() ? 'Buscar em todos' : 'Limpar filtros' }}</AppButton></StockNote>
            <section v-for="section in isLoading ? [] : sections" :key="section.key" :aria-label="section.label">
              <h3 v-if="!situation"><i :style="{ background: section.color }" />{{ section.label }}</h3>
              <ul>
                <li v-for="item in section.items" :key="item._id" :data-product="item._id">
                  <PatientSplitRow :title="item.nome" :detail="item.categoria || 'Sem categoria'" :is-current="current?._id === item._id" @click="selectedId = item._id">
                    <span class="level"><b>{{ formatAmount(item.balance) }} <small>{{ measureOf(item.unidadeMedida, item.balance) }}</small></b><StockLevel :product="item" /></span>
                  </PatientSplitRow>
                </li>
              </ul>
            </section>
          </PatientPanel>
        </template>

        <ProductDetail
          v-if="current && !isLoading" :key="current._id" :product="current" :can-edit="canEdit" :can-withdraw="can('estoque.baixa')"
          @edit="forms.product(current)" @remove="forms.remove(current)" @entry="forms.entry(current)" @withdraw="forms.withdraw(current)" @discard="lot => forms.discard(lot)"
        />
        <PatientPanel v-else title="" flush aria-hidden="true">
          <div class="waiting is-balance"><AppSkeleton width="160px" height="36px" /><AppSkeleton height="10px" border-radius="99px" /><AppSkeleton width="54%" height="14px" /></div>
          <div v-for="n in 4" :key="n" class="waiting"><AppSkeleton :width="`${64 - (n % 3) * 14}%`" height="14px" /></div>
        </PatientPanel>
      </PatientSplit>
    </template>
    <StockForms ref="forms" :products="products" @changed="onChanged" />
  </StockPage>
</template>

<style scoped src="../../../components/estoque/stockList.css"></style>
<style scoped>
.level { display: grid; gap: 6px; width: 104px; text-align: right; font-variant-numeric: tabular-nums; }
.level b { font-size: var(--ds-font-base); font-weight: 600; }
.level small { font-size: var(--ds-font-sm); font-weight: 400; color: var(--ds-text-muted); }
.waiting.is-balance { display: grid; gap: var(--ds-space-4); padding-block: var(--ds-space-4); }
@media (max-width: 768px) { .word { display: none; } }
</style>
