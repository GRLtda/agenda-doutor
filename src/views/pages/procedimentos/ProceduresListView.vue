<script setup>
// Catálogo da clínica: o que ela oferece, por quanto e quanto sobra. Documentação: docs/procedimentos.md
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useElementSize } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import ProcedureCategories from '@/components/pages/procedimentos/ProcedureCategories.vue'
import ProcedureDetail from '@/components/pages/procedimentos/ProcedureDetail.vue'
import ProcedureFormDrawer from '@/components/pages/procedimentos/ProcedureFormDrawer.vue'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { useEstoqueStore } from '@/stores/estoque'
import { useProceduresStore } from '@/stores/procedures'
import { catalogByCategory, formatCatalogPrice, matchesProcedure, priceUnit, procedureMoney } from '@/utils/procedureCatalog'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
const { canSeeValues } = useMoneyMask()
const canEdit = computed(() => can('procedimentos.edit'))
const canDelete = computed(() => can('procedimentos.delete'))
const store = useProceduresStore()
const stock = useEstoqueStore()
const router = useRouter()
const toast = useToast()

// ---- Catálogo ---- Quem já abriu a tela vê a lista guardada enquanto a nova chega.
const isLoading = ref(!store.procedures.length)
const failed = ref('')
async function load() {
  failed.value = ''
  isLoading.value = !store.procedures.length
  const { success, error } = await store.fetchProcedures()
  if (!success) failed.value = error
  isLoading.value = false
}
const kitState = ref('waiting')
async function loadKits() {
  kitState.value = 'waiting'
  const { success } = await stock.fetchKits({ limit: 100, ativo: true })
  kitState.value = success ? 'ready' : 'failed'
}
onMounted(() => { load(); loadKits() })
const kitOf = ({ _id }) => stock.kits.find(({ procedimentoId, ativo }) => ativo !== false && (procedimentoId?._id || procedimentoId) === _id)

// ---- Lista ----
const search = ref('')
const category = ref('')
const catalog = computed(() => catalogByCategory(store.procedures))
const tile = computed(() => catalog.value.tiles.find(({ key }) => key === category.value))
const hasCategories = computed(() => catalog.value.tiles.length > 1)
// O nome da categoria já está no título do bloco quando ela é o filtro.
const isNamed = computed(() => tile.value ? tile.value.key === '*outras' : hasCategories.value || catalog.value.sections.some(({ key }) => !key.startsWith('*')))
const sections = computed(() => catalog.value.sections
  .filter(section => !tile.value || section.tile === category.value)
  .map(section => ({ ...section, items: section.items.filter(item => matchesProcedure(item, search.value)) }))
  .filter(({ items }) => items.length))
const visible = computed(() => sections.value.flatMap(({ items }) => items))
const heading = computed(() => tile.value?.name || 'Todos os procedimentos')
const isBlank = computed(() => !isLoading.value && !failed.value && !store.procedures.length)
watch(tile, found => { if (!found) category.value = '' }) // a última da categoria saiu

/** O que sobra, na linha menor de cada procedimento. Sem custo cadastrado não aparece nada. */
function leftOf(procedure) {
  const { profit } = canSeeValues() ? procedureMoney(procedure) : { profit: null }
  if (profit === null) return ''
  return `${profit < 0 ? 'Prejuízo' : 'Sobra'} ${formatCatalogPrice(Math.abs(profit) / 100)}`
}
const priceOf = ({ baseValue, pricePerUnit }) => formatCatalogPrice(baseValue || pricePerUnit)

// ---- Aberto ---- No espaço largo o primeiro já vem aberto; no estreito, só no toque.
const root = ref(null)
const { width } = useElementSize(root)
const isNarrow = computed(() => width.value > 0 && width.value <= 620)
const selectedId = ref('')
const chosen = computed(() => visible.value.find(({ _id }) => _id === selectedId.value))
const current = computed(() => chosen.value || (isNarrow.value ? null : visible.value[0]))
watch([category, search], () => {
  selectedId.value = ''
  const box = root.value?.querySelector('.catalog > .card')
  if (box) box.scrollTop = 0
})

// ---- Criar, editar e excluir ----
const form = ref(null) // { procedure, atPrice }
useCreateFromQuery(() => { if (!form.value && canEdit.value) form.value = {} })
async function onSaved(saved) {
  form.value = null
  if (!visible.value.some(({ _id }) => _id === saved._id)) { search.value = ''; category.value = '' }
  await nextTick()
  if (isNarrow.value) return
  selectedId.value = saved._id
  await nextTick()
  root.value?.querySelector('.split-row.is-current')?.closest('li').scrollIntoView?.({ block: 'nearest' })
}

const leaving = ref(null) // procedimento que se pediu para excluir
const isAskOpen = ref(false)
const isDeleting = ref(false)
function askDelete(procedure) { leaving.value = procedure; isAskOpen.value = true }
async function remove() {
  if (isDeleting.value) return
  isDeleting.value = true
  const { success, error } = await store.deleteProcedure(leaving.value._id)
  isDeleting.value = false
  isAskOpen.value = false
  if (!success) { toast.error(error || 'Não foi possível excluir o procedimento.'); return }
  selectedId.value = ''
  toast.success('Procedimento excluído.')
}
</script>

<template>
  <div ref="root" class="procedures" :class="{ 'has-open': chosen }">
    <header class="page-header">
      <div>
        <h1>Procedimentos</h1>
        <p>{{ canSeeValues() ? 'Veja quanto cobra e quanto sobra.' : 'Veja o que a clínica oferece.' }}</p>
      </div>
      <AppButton v-if="canEdit" class="create" size="sm" variant="primary" aria-label="Novo procedimento" @click="form = {}"><AnimatedIcon name="add" :size="16" /><span>Novo<span class="word"> procedimento</span></span></AppButton>
    </header>

    <ProcedureCategories v-if="isLoading || hasCategories" v-model="category" class="overview" :tiles="catalog.tiles" :total="store.procedures.length" :loading="isLoading" />

    <div v-if="isBlank || (failed && !store.procedures.length)" class="blank">
      <div v-if="isBlank" class="note">
        <strong>Nenhum procedimento ainda</strong>
        <p>{{ canEdit ? 'Cadastre o que a clínica faz, com preço e custo. Depois é só escolher no atendimento e no orçamento.' : 'Quando a clínica cadastrar o que oferece, aparece aqui.' }}</p>
      </div>
      <div v-else class="note" role="alert">
        <strong>Não carregou</strong>
        <p>{{ failed }}</p>
        <AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton>
      </div>
    </div>

    <PatientSplit v-else class="split" :is-open="Boolean(chosen)" :is-single="!isLoading && !visible.length" back="Todos os procedimentos" @back="selectedId = ''">
      <template #list>
        <PatientPanel class="catalog" :title="heading" :hint="isLoading || hasCategories ? '' : String(store.procedures.length)" flush :aria-busy="isLoading">
          <template #actions>
            <span class="tools">
              <AppButton v-if="category" class="extra" size="sm" variant="outline" @click="category = ''">Limpar</AppButton>
              <PatientSearch v-model="search" title="Buscar procedimento" label="Buscar procedimento por nome, categoria ou descrição" placeholder="Nome ou categoria" />
            </span>
          </template>

          <ul v-if="isLoading" aria-hidden="true"><li v-for="n in 8" :key="n" class="waiting"><span><AppSkeleton :width="n % 2 ? '62%' : '46%'" height="14px" /><AppSkeleton width="38%" height="12px" /></span><AppSkeleton width="76px" height="14px" /></li></ul>
          <div v-else-if="!visible.length" class="note">
            <strong>Nada encontrado</strong>
            <p>Nada com “{{ search.trim() }}”{{ tile ? ` em ${tile.name}` : '' }}.</p>
            <AppButton v-if="tile" size="sm" variant="outline" @click="category = ''">Buscar em todos</AppButton>
          </div>
          <template v-else>
            <section v-for="section in sections" :key="section.key" :aria-label="section.name">
              <h3 v-if="isNamed"><i :style="{ background: section.color }" />{{ section.name }}</h3>
              <ul>
                <li v-for="procedure in section.items" :key="procedure._id">
                  <PatientSplitRow :title="procedure.name" :detail="leftOf(procedure)" :is-current="current?._id === procedure._id" @click="selectedId = procedure._id">
                    <span class="price">{{ priceOf(procedure) }}<small v-if="priceUnit(procedure)">{{ priceUnit(procedure) }}</small></span>
                  </PatientSplitRow>
                </li>
              </ul>
            </section>
          </template>
        </PatientPanel>
      </template>

      <ProcedureDetail
        v-if="current && !isLoading"
        :key="current._id"
        :procedure="current" :kit="kitOf(current)" :kit-state="kitState" :show-kit="can('estoque.view')" :show-money="canSeeValues()" :can-edit="canEdit" :can-delete="canDelete"
        @edit="form = { procedure: current }" @edit-price="form = { procedure: current, atPrice: true }" @delete="askDelete(current)" @kits="router.push({ name: 'estoque-kits' })" @retry-kits="loadKits"
      />
      <PatientPanel v-else title="" flush aria-hidden="true">
        <div class="waiting is-price"><AppSkeleton width="180px" height="36px" /><AppSkeleton height="10px" border-radius="99px" /><AppSkeleton width="64%" height="14px" /></div>
        <div v-for="n in 4" :key="n" class="waiting"><AppSkeleton :width="`${64 - (n % 3) * 14}%`" height="14px" /></div>
      </PatientPanel>
    </PatientSplit>

    <!-- Etapas e rodapé vêm do padrão: docs/sidebar-etapas.md -->
    <ProcedureFormDrawer v-if="form" :procedure="form.procedure" :start-at-price="form.atPrice" :catalog="store.procedures" @saved="onSaved" @close="form = null" />
    <AppConfirmDialog v-model="isAskOpen" :title="`Excluir ${leaving?.name}?`" description="Ele sai da lista e não dá para desfazer. Os atendimentos e orçamentos antigos continuam iguais." confirm-label="Excluir" :loading="isDeleting" @confirm="remove" />
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.procedures)) { background-color: var(--ds-surface); }
.procedures { --split-list: max(420px, 46cqi); container-type: inline-size; display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.page-header p { margin: 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.create { flex: none; }

/* A busca aberta fica com a linha toda. */
.tools { display: flex; flex-shrink: 0; align-items: center; gap: var(--ds-space-2); }
.tools:has(.search) { flex: 1; }
.tools > .search { flex: 1; width: auto; }
.tools:has(.search) .extra, .catalog:has(.search) :deep(header > div) { display: none; }

ul, .note p { margin: 0; padding: 0; list-style: none; }
h3 { position: sticky; z-index: 1; top: 0; display: flex; align-items: center; gap: 8px; padding: 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
h3 i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
/* Desconta o nome da categoria, que fica preso no alto. */
section li { scroll-margin-top: 28px; }
li + li, .waiting + .waiting { border-top: 1px solid var(--ds-border); }
.price { display: grid; justify-items: end; font-size: var(--ds-font-base); font-weight: 600; font-variant-numeric: tabular-nums; }
.price small { font-size: var(--ds-font-sm); font-weight: 400; color: var(--ds-text-muted); }
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 62px; padding: 10px var(--ds-space-4); }
.waiting span { display: grid; flex: 1; gap: 8px; }
.waiting.is-price { display: grid; gap: var(--ds-space-4); padding-block: var(--ds-space-4); }
.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-8, 2rem) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 360px; text-wrap: balance; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
.blank { padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.blank .note { min-height: 260px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }

@container (max-width: 940px) { .split { --split-list: clamp(320px, 45cqi, 420px); } }
/* Uma coisa por vez: com um procedimento aberto, o topo da tela sai. */
@container (max-width: 620px) { .has-open > :is(.page-header, .overview) { display: none; } }
@media (max-width: 768px) {
  .procedures { height: auto; }
  .create { height: var(--ds-control-height-md); }
  .word { display: none; }
}
</style>
