<script setup lang="ts">
// Marketing → Funil, com as peças do quadro de Atendimentos (BoardColumn, BoardCard, BoardViewSwitch).
// ?card=<id> abre um cartão. Docs: docs/funil.md
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from '@/lib/toast'
import { Plus } from 'lucide-vue-next'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import BoardCard from '@/components/global/BoardCard.vue'
import BoardColumn from '@/components/global/BoardColumn.vue'
import BoardViewSwitch from '@/components/global/BoardViewSwitch.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import FunnelCardItem from '@/features/funnel/components/FunnelCardItem.vue'
import FunnelFilter from '@/features/funnel/components/FunnelFilter.vue'
import FunnelList from '@/features/funnel/components/FunnelList.vue'
import chatEmpty from '@/assets/illustrations/chat-empty.svg?raw'
import { stageColor, stageIcon } from '@/features/funnel/stages'
import { useBoardDrag } from '@/composables/useBoardDrag'
import { useCardFlight } from '@/composables/useCardFlight'
import { usePermissions } from '@/composables/usePermissions'
import { useChatStore } from '@/stores/chat'
import { useFunnel } from '@/features/funnel/useFunnel'
import { cardLead, FILTERS, funnelErrorMessage, matchesFilter, matchesSearch, STAGES } from '@/features/funnel/funnel'
import type { FunnelCard, FunnelFilter as FilterKey, FunnelStage } from '@/features/funnel/funnel'

const FunnelCardDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelCardDrawer.vue'))
const FunnelNewDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelNewDrawer.vue'))
const CreateAppointmentModal = defineAsyncComponent(() => import('@/components/pages/dashboard/CreateAppointmentModal.vue'))
const FunnelLostDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelLostDrawer.vue'))

const { can } = usePermissions()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const canEdit = computed(() => can('funil.edit'))
const { board, cards, loading, error, now, load, refresh, move, setEnabled } = useFunnel(message => toast.error(message))

// O tempo real do quadro usa a mesma conexão do chat. Sem acesso ao chat, o quadro se atualiza a cada 20 s.
const chat = useChatStore()
onMounted(() => { if (can('chat.read')) void chat.init() })

const enabled = computed(() => Boolean(board.value?.settings.enabled))
const failed = computed(() => !loading.value && !board.value)

// --- Busca e filtro ---
const search = ref('')
const filter = ref<FilterKey | ''>('')
const narrowed = computed(() => Boolean(search.value.trim() || filter.value))
const filterCounts = computed(() => Object.fromEntries(FILTERS.map(({ key }) => [key, cards.value.filter(card => matchesFilter(card, key, now.value)).length])) as Record<FilterKey, number>)
const passes = (card: FunnelCard) => matchesSearch(card, search.value) && (!filter.value || matchesFilter(card, filter.value, now.value))
function clearFilters() { search.value = ''; filter.value = '' }
const columns = computed(() => STAGES.map(info => {
  const column = board.value?.columns.find(item => item.stage === info.key)
  const visible = (column?.cards ?? []).filter(passes)
  if (!narrowed.value) return { ...info, cards: visible, count: column?.total ?? 0, hidden: Math.max(0, (column?.total ?? 0) - visible.length), valueCents: column?.valueCents ?? null }
  return { ...info, cards: visible, count: visible.length, hidden: 0, valueCents: visible.reduce((sum, card) => sum + (card.valueCents ?? 0), 0) || null }
}))
const nobodyFound = computed(() => narrowed.value && Boolean(board.value) && columns.value.every(column => !column.cards.length))
/** Funil recém-ligado: cada coluna explica quem aparece nela. */
const isNew = computed(() => !cards.value.length)

const VIEW_KEY = 'funil:view'
const view = ref<'kanban' | 'list'>(localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'kanban')
watch(view, next => localStorage.setItem(VIEW_KEY, next))

// --- Arrastar --- O cartão voa de onde a pessoa soltou até a coluna, como em Atendimentos.
const boardEl = ref<HTMLElement | null>(null)
const fly = useCardFlight((id: string) => [...(boardEl.value?.querySelectorAll<HTMLElement>('.board-card:not(.card-leave-active)') ?? [])].find(card => card.dataset.id === id))
const { hasMouse, dragged, isDragging, over, position, start, wasDragging } = useBoardDrag({
  allowed: () => canEdit.value,
  columnOf: (card: FunnelCard) => card.stage,
  drop(item: FunnelCard, stage: FunnelStage, from: { x: number; y: number }) {
    const card = cards.value.find(({ id }) => id === item.id)
    if (!card) return
    let start: typeof from | undefined = from // se a API recusar, a volta sai da coluna, não do mouse
    void move(card, stage, change => { const options = { from: start }; start = undefined; return fly(card.id, change, options) })
  },
})
const ghost = computed(() => (isDragging.value ? cardLead(dragged.value, now.value) : null))
const openFromBoard = (id: string) => { if (!wasDragging()) openCard(id) }

// --- Painéis ---
const drawer = ref<'' | 'new' | 'lost'>('')
const cardId = computed(() => (typeof route.query.card === 'string' ? route.query.card : ''))
const openCard = (id: string) => { drawer.value = ''; void router.replace({ query: { ...route.query, card: id } }) }
function closeCard() {
  const { card: _card, ...query } = route.query
  void router.replace({ query })
}

const scheduling = ref<{ patient: { _id: string; name: string } } | null>(null)
const schedule = (card: FunnelCard) => { if (card.patientId) scheduling.value = { patient: { _id: card.patientId, name: card.name } } }
const scheduled = () => { setTimeout(refresh, 2500) } // o funil anda logo depois de a agenda gravar

// --- Ligar e desligar ---
const switching = ref(false)
const confirmOff = ref(false)
async function toggle(value: boolean) {
  switching.value = true
  try {
    await setEnabled(value)
    toast.success(value ? 'Funil ligado. Quem chamar a partir de agora aparece aqui.' : 'Funil desligado. Os cartões ficam guardados.')
  } catch (err) {
    toast.error(funnelErrorMessage(err, 'Não conseguimos mudar o funil. Tente de novo.'))
  } finally {
    switching.value = false
    confirmOff.value = false
  }
}
</script>

<template>
  <div class="funnel">
    <header class="page-header">
      <div>
        <h1>Funil</h1>
        <p>Acompanhe quem chamou até fechar.</p>
      </div>
      <div v-if="enabled || (loading && !board)" class="header-actions">
        <PatientSearch v-model="search" title="Buscar no funil" label="Buscar por nome, celular ou interesse" placeholder="Nome ou celular" />
        <FunnelFilter v-model="filter" :counts="filterCounts" />
        <BoardViewSwitch v-model="view" class="extra" size="sm" />
        <AppButton v-if="canEdit" class="extra add" size="sm" variant="primary" @click="drawer = 'new'"><Plus :size="16" aria-hidden="true" /> Adicionar</AppButton>
        <AppDropdownActions class="extra" boxed menu-width="200px">
          <template #icon><AnimatedIcon name="more" :size="18" /></template>
          <template #default="{ close }">
            <button type="button" class="dropdown-item" @click="close(); drawer = 'lost'">Não fecharam</button>
            <button v-if="canEdit" type="button" class="dropdown-item" @click="close(); confirmOff = true">Desligar funil</button>
          </template>
        </AppDropdownActions>
      </div>
    </header>

    <div v-if="failed" class="frame">
      <div class="note" role="alert"><h2>Não carregou</h2><p>{{ error }}</p><AppButton size="sm" variant="outline" @click="load()">Tentar de novo</AppButton></div>
    </div>

    <div v-else-if="board && !enabled" class="frame">
      <div class="note">
        <!-- eslint-disable-next-line vue/no-v-html -- desenho do próprio sistema -->
        <div class="drawing" aria-hidden="true" v-html="chatEmpty" />
        <h2>Seu funil está desligado</h2>
        <p>Ligado, quem chamar no WhatsApp e ainda não for paciente entra no quadro e muda de etapa sozinho. Nenhuma mensagem é enviada, e as conversas antigas ficam de fora.</p>
        <AppButton v-if="canEdit" variant="primary" :loading="switching" @click="toggle(true)">Ligar funil</AppButton>
        <p v-else>Peça ao responsável pela clínica para ligar.</p>
      </div>
    </div>

    <div v-else-if="nobodyFound" class="frame">
      <div class="note"><h2>Ninguém encontrado</h2><p>{{ search.trim() ? `Nada com “${search.trim()}”. Confira o nome ou o celular.` : 'Não há ninguém nessa situação agora.' }}</p><AppButton size="sm" variant="outline" @click="clearFilters">Ver todos</AppButton></div>
    </div>

    <div v-else-if="board && isNew && view === 'list'" class="frame">
      <div class="note"><h2>Ninguém no funil ainda</h2><p>{{ STAGES[0].empty }}</p></div>
    </div>

    <FunnelList v-else-if="view === 'list'" class="fills" :groups="columns" :now="now" :loading="!board" :aria-busy="!board" @open="openCard" @schedule="schedule" />

    <div v-else ref="boardEl" class="kanban-board" :aria-busy="!board">
      <BoardColumn
        v-for="column in columns"
        :key="column.key"
        :data-kanban-status="column.key"
        :label="column.label"
        :icon="stageIcon(column.key)"
        :color="stageColor(column.key)"
        :count="column.count"
        :empty="column.cards.length ? '' : narrowed ? 'Ninguém com esse filtro' : isNew ? column.empty : 'Ninguém nesta etapa'"
        :loading="!board"
        :is-drop-target="over === column.key && dragged?.stage !== column.key"
      >
        <FunnelCardItem
          v-for="card in column.cards"
          :key="card.id"
          :data-id="card.id"
          :card="card"
          :now="now"
          :is-draggable="canEdit && hasMouse"
          :is-drag-source="isDragging && dragged?.id === card.id"
          @pointerdown="start(card, $event)"
          @open="openFromBoard(card.id)"
          @schedule="schedule(card)"
        />
        <template v-if="column.hidden" #end><p class="more">Mais {{ column.hidden }} fora da tela. Use a busca.</p></template>
      </BoardColumn>
    </div>
    <BoardCard v-if="ghost && dragged" :ghost-at="position" :lead="ghost.lead" :hint="ghost.hint" :name="dragged.name" :color="stageColor(dragged.stage)" />

    <FunnelCardDrawer v-if="cardId" :key="cardId" :card-id="cardId" @close="closeCard" @changed="refresh" />
    <FunnelNewDrawer v-if="drawer === 'new'" @close="drawer = ''" @created="refresh" />
    <FunnelLostDrawer v-if="drawer === 'lost'" @close="drawer = ''" @open="openCard" />
    <CreateAppointmentModal v-if="scheduling" :initial-data="scheduling" @close="scheduling = null" @saved="scheduled" />
    <AppConfirmDialog v-model="confirmOff" title="Desligar o funil?" description="O quadro para de se atualizar e some da tela. Os cartões ficam guardados para quando você ligar de novo." confirm-label="Desligar" :loading="switching" @confirm="toggle(false)" />
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.funnel)) { background-color: var(--ds-surface); }
.funnel { display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.page-header p { font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.header-actions { display: flex; flex-shrink: 0; align-items: center; gap: var(--ds-space-2); }

/* As cinco etapas cabem lado a lado; cada coluna rola por dentro. */
.kanban-board { display: grid; flex: 1; grid-template-columns: repeat(5, minmax(172px, 1fr)); gap: var(--ds-space-2); min-height: 420px; overflow-x: auto; }
.kanban-column { min-height: 0; }
.fills { flex: 0 1 auto; }
.more { padding: var(--ds-space-1) 0; font-size: var(--ds-font-xs); text-align: center; color: var(--ds-text-muted); }

.frame { padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.note { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-3); padding: 3rem var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); text-align: center; }
.note h2 { font-family: inherit; font-size: var(--ds-font-md); font-weight: 600; }
.note p { max-width: 440px; font-size: var(--ds-font-base); line-height: 1.5; text-wrap: balance; color: var(--ds-text-muted); }
.drawing { width: 180px; }
.drawing :deep(svg) { width: 100%; height: auto; }

@media (max-width: 1024px) {
  .page-header { flex-direction: column; align-items: stretch; }
}
@media (max-width: 768px) {
  .funnel { height: auto; }
  .add { flex: 1; height: var(--ds-control-height-md); }
  /* A busca aberta fica com a linha; com filtro em uso, o nome dele toma o lugar da troca e do menu. */
  .header-actions:has(.search) .extra, .header-actions:has(.is-on) .extra:not(.add) { display: none; }
  .kanban-board { flex: none; grid-template-columns: minmax(0, 1fr); gap: var(--ds-space-3); min-height: 0; }
  .kanban-column { max-height: 60vh; }
}
</style>
