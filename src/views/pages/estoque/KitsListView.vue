<script setup>
// Kits: quantas vezes cada um ainda pode ser usado, o que falta, e o kit aberto ao lado. Documentação: docs/estoque.md
import { computed, onMounted, ref, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import { Check } from 'lucide-vue-next'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTableSelectionBar from '@/components/global/AppTableSelectionBar.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import KitDetail from '@/components/estoque/KitDetail.vue'
import KitFormDrawer from '@/components/estoque/KitFormDrawer.vue'
import StockNote from '@/components/estoque/StockNote.vue'
import StockPage from '@/components/estoque/StockPage.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useStockCatalog } from '@/composables/useStockCatalog'
import { useToast } from '@/lib/toast'
import { useEstoqueStore } from '@/stores/estoque'
import { useProceduresStore } from '@/stores/procedures'
import { byName, countBy, groupBy, KIT_SITUATIONS, kitCapacity, matchesText } from '@/utils/stock'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
const canEdit = computed(() => can('estoque.edit'))
const store = useEstoqueStore()
const procStore = useProceduresStore()
const toast = useToast()
const { products, isLoading: isCatalogLoading, failed: catalogFailed, load: loadCatalog } = useStockCatalog()

// ---- Dados ---- O kit só diz quantas vezes dá para usar com o saldo dos produtos.
const records = ref(null)
const kitsFailed = ref('')
const failed = computed(() => kitsFailed.value || catalogFailed.value)
const isLoading = computed(() => !records.value || isCatalogLoading.value)
async function loadKits() {
  const owner = store.conta
  const result = await store.listar('kits', {})
  if (owner !== store.conta) return false
  kitsFailed.value = result.success || records.value ? '' : result.error
  if (result.success) records.value = result.itens
  return result.success
}
const refresh = async () => (await Promise.all([loadCatalog(), loadKits()])).every(Boolean)
onMounted(() => {
  loadKits()
  if (!procStore.procedures.length) procStore.fetchProcedures()
})
watch(() => store.conta, account => { records.value = null; if (account) loadKits() })
const kits = computed(() => {
  const names = new Map(procStore.procedures.map(({ _id, name }) => [_id, name]))
  return (records.value || []).map(kit => {
    const capacity = kitCapacity(kit, products.value)
    const isOff = kit.ativo === false
    const { procedimentoId: used } = kit
    return { ...kit, ...capacity, isOff, procedure: used?.name || names.get(used?._id || used) || '', situation: isOff ? 'inactive' : capacity.times ? 'ready' : 'missing' }
  }).sort(byName)
})

// ---- Lista ----
const situation = ref('')
const search = ref('')
const situations = computed(() => KIT_SITUATIONS.filter(({ key }) => key !== 'inactive' || kits.value.some(kit => kit.isOff)))
const counts = computed(() => (isLoading.value ? null : countBy(kits.value, 'situation', KIT_SITUATIONS)))
const sections = computed(() => groupBy(kits.value.filter(kit =>
  (!situation.value || kit.situation === situation.value) && matchesText([kit.nome, kit.procedure, ...kit.items.map(({ product, nomeProduto }) => product?.nome || nomeProduto)], search.value),
), 'situation', KIT_SITUATIONS))
const visible = computed(() => sections.value.flatMap(({ items }) => items))
const heading = computed(() => KIT_SITUATIONS.find(({ key }) => key === situation.value)?.label || 'Todos os kits')
const isBlank = computed(() => !isLoading.value && !kits.value.length)
const amountOf = kit => (kit.isOff ? '' : `Dá para ${kit.times}`)

// ---- Aberto ---- No espaço largo o primeiro já vem aberto; no estreito, só no toque.
const root = ref(null)
const { width } = useElementSize(root)
const isNarrow = computed(() => width.value > 0 && width.value <= 620)
const selectedId = ref('')
const chosen = computed(() => visible.value.find(({ _id }) => _id === selectedId.value))
const current = computed(() => chosen.value || (isNarrow.value ? null : visible.value[0]))
watch([situation, search], () => { selectedId.value = '' }, { flush: 'sync' })

// ---- Janela ----
const form = ref(null) // { kit } enquanto está aberta
async function onSaved(id) {
  form.value = null
  await refresh()
  if (!visible.value.some(({ _id }) => _id === id)) { situation.value = ''; search.value = '' }
  if (id && !isNarrow.value) selectedId.value = id
}

// ---- Desativar ---- Um ou vários, sempre com confirmação.
const isSelecting = ref(false)
const marked = ref([])
const pending = ref([])
const isDeactivating = ref(false)
function toggleSelecting() { isSelecting.value = !isSelecting.value; marked.value = [] }
function pick(kit) {
  if (!isSelecting.value) selectedId.value = kit._id
  else if (!kit.isOff) marked.value = marked.value.includes(kit._id) ? marked.value.filter(id => id !== kit._id) : [...marked.value, kit._id]
}
// Fica marcado só o que está à vista: ninguém desativa um kit que não está vendo.
watch(visible, list => {
  const kept = marked.value.filter(id => list.some(({ _id, isOff }) => _id === id && !isOff))
  if (kept.length !== marked.value.length) marked.value = kept
})
const isAskOpen = computed({ get: () => pending.value.length > 0, set: open => { if (!open) pending.value = [] } })
async function deactivate() {
  if (isDeactivating.value) return
  isDeactivating.value = true
  let done = 0
  let missed = 0
  let reason = ''
  for (const id of pending.value) {
    const result = await store.deleteKit(id)
    if (result.success) done += 1
    else { missed += 1; reason ||= result.error || '' }
  }
  if (done) await loadKits()
  isDeactivating.value = false
  pending.value = []
  marked.value = []
  isSelecting.value = false
  if (done) toast.success(done === 1 ? '1 kit desativado.' : `${done} kits desativados.`)
  if (missed) toast.error(`Não foi possível desativar ${missed === 1 ? '1 kit' : `${missed} kits`}. ${reason || 'Tente novamente em instantes.'}`)
}
</script>

<template>
  <StockPage ref="root" title="Kits" subtitle="Os produtos que cada procedimento usa." :refresh="refresh" :is-open="Boolean(chosen)">
    <template v-if="canEdit" #actions><AppButton size="sm" variant="primary" :disabled="isLoading" @click="form = { kit: null }"><AnimatedIcon name="add" :size="16" />Novo kit</AppButton></template>

    <StockNote v-if="failed" framed title="Não carregou" :text="failed" role="alert"><AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></StockNote>
    <StockNote v-else-if="isBlank" framed title="Nenhum kit ainda" :text="canEdit ? 'Junte os produtos que um procedimento usa. Ao adicionar o procedimento no atendimento, eles saem do estoque.' : 'Quando a clínica criar os kits, eles aparecem aqui.'" />
    <template v-else>
      <SituationOverview v-model="situation" class="overview" :items="situations" :counts="counts" :nouns="['kit', 'kits']" label="Kits por situação" />
      <PatientSplit class="split" :is-open="Boolean(chosen)" :is-single="!isLoading && !visible.length" back="Todos os kits" @back="selectedId = ''">
        <template #list>
          <PatientPanel :title="heading" flush :aria-busy="isLoading">
            <template #actions>
              <span class="tools">
                <AppButton v-if="situation" class="extra" size="sm" variant="outline" @click="situation = ''">Limpar</AppButton>
                <AppButton v-if="canEdit && (isSelecting || visible.some(kit => !kit.isOff))" class="extra" size="sm" variant="outline" @click="toggleSelecting">{{ isSelecting ? 'Cancelar' : 'Selecionar' }}</AppButton>
                <PatientSearch v-model="search" title="Buscar kit" label="Buscar kit por nome, procedimento ou produto" placeholder="Kit, procedimento ou produto" />
              </span>
            </template>
            <ul v-if="isLoading" aria-hidden="true"><li v-for="n in 6" :key="n" class="waiting"><span><AppSkeleton :width="n % 2 ? '52%' : '40%'" height="14px" /><AppSkeleton width="34%" height="12px" /></span><AppSkeleton width="72px" height="14px" /></li></ul>
            <StockNote v-else-if="!visible.length" title="Nada encontrado" :text="search.trim() ? `Nada com “${search.trim()}”${situation ? ' no que está filtrado' : ''}.` : 'Nenhum kit nesta situação.'"><AppButton v-if="situation" size="sm" variant="outline" @click="situation = ''">{{ search.trim() ? 'Buscar em todos' : 'Ver todos' }}</AppButton></StockNote>
            <section v-for="section in isLoading ? [] : sections" :key="section.key" :aria-label="section.label">
              <h3 v-if="!situation"><i :style="{ background: section.color }" />{{ section.label }}</h3>
              <ul>
                <li v-for="kit in section.items" :key="kit._id">
                  <PatientSplitRow
                    :title="kit.nome" :detail="kit.procedure" :is-current="!isSelecting && current?._id === kit._id"
                    :role="isSelecting ? 'checkbox' : undefined" :aria-checked="isSelecting ? marked.includes(kit._id) : undefined" :disabled="isSelecting && kit.isOff" @click="pick(kit)"
                  >
                    <template v-if="isSelecting && !kit.isOff" #before><span class="tick" :class="{ 'is-on': marked.includes(kit._id) }"><Check :size="14" aria-hidden="true" /></span></template>
                    <span class="times">{{ amountOf(kit) }}</span>
                  </PatientSplitRow>
                </li>
              </ul>
            </section>
          </PatientPanel>
        </template>

        <KitDetail v-if="current && !isLoading" :key="current._id" :kit="current" :can-edit="canEdit" @edit="form = { kit: current }" @deactivate="pending = [current._id]" />
        <PatientPanel v-else title="" flush aria-hidden="true">
          <div v-for="n in 5" :key="n" class="waiting"><AppSkeleton :width="`${64 - (n % 3) * 14}%`" height="14px" /></div>
        </PatientPanel>
      </PatientSplit>
    </template>

    <AppTableSelectionBar v-if="marked.length" :count="marked.length" item-singular="kit" item-plural="kits" @clear="marked = []">
      <template #buttons><AppButton size="sm" variant="dangerous" @click="pending = [...marked]">Desativar</AppButton></template>
    </AppTableSelectionBar>
    <AppConfirmDialog
      v-model="isAskOpen" :title="pending.length > 1 ? `Desativar ${pending.length} kits?` : 'Desativar este kit?'" confirm-label="Desativar" :loading="isDeactivating"
      :description="`${pending.length > 1 ? 'Os kits não serão mais sugeridos' : 'O kit não será mais sugerido'} em novos atendimentos. Os atendimentos já feitos não mudam.`" @confirm="deactivate"
    />
    <KitFormDrawer v-if="form" :kit="form.kit" :products="products" :procedures="procStore.procedures" @saved="onSaved" @close="form = null" />
  </StockPage>
</template>

<style scoped src="../../../components/estoque/stockList.css"></style>
<style scoped>
.times { flex: none; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.tick { display: grid; flex: none; place-items: center; width: 18px; height: 18px; border: 1.5px solid var(--ds-slate-400); border-radius: 4px; color: transparent; }
.tick.is-on { border-color: var(--azul-principal); background: var(--azul-principal); color: var(--branco); }
</style>
