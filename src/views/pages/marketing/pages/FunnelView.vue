<script setup lang="ts">
// Marketing → Funil, com o topo, as colunas e os cartões de Atendimentos (AppointmentsView).
// ?card=<id> abre um cartão. Docs: docs/funil.md
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import { Archive, Filter, LayoutGrid, List, Plus, Power } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import FunnelCardItem from '@/features/funnel/components/FunnelCardItem.vue'
import FunnelTable from '@/features/funnel/components/FunnelTable.vue'
import { stageIcon, stageVars } from '@/features/funnel/stages'
import { useMedia } from '@/features/chat/useMedia'
import { usePermissions } from '@/composables/usePermissions'
import { useChatStore } from '@/stores/chat'
import { useFunnel } from '@/features/funnel/useFunnel'
import { FILTERS, funnelErrorMessage, matchesFilter, matchesSearch, STAGES } from '@/features/funnel/funnel'
import type { FunnelCard, FunnelFilter, FunnelStage } from '@/features/funnel/funnel'

const FunnelCardDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelCardDrawer.vue'))
const FunnelNewDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelNewDrawer.vue'))
const CreateAppointmentModal = defineAsyncComponent(() => import('@/components/pages/dashboard/CreateAppointmentModal.vue'))
const FunnelLostDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelLostDrawer.vue'))

const { can } = usePermissions()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const mobile = useMedia('(max-width: 768px)')
const mouse = useMedia('(hover: hover) and (pointer: fine)')
const canEdit = computed(() => can('funil.edit'))
const { board, cards, loading, error, now, load, refresh, move, setEnabled } = useFunnel(message => toast.error(message))

// O tempo real do quadro usa a mesma conexão do chat. Sem acesso ao chat, o quadro se atualiza a cada 20 s.
const chat = useChatStore()
onMounted(() => { if (can('chat.read')) void chat.init() })

const enabled = computed(() => Boolean(board.value?.settings.enabled))
const search = ref('')
const filter = ref<FunnelFilter | ''>('')
const narrowed = computed(() => Boolean(search.value.trim() || filter.value))
const filterOptions = computed(() => [{ value: '', label: 'Todos' }, ...FILTERS.map(item => ({ value: item.key, label: `${item.label} (${cards.value.filter(card => matchesFilter(card, item.key, now.value)).length})` }))])
const passes = (card: FunnelCard) => matchesSearch(card, search.value) && (!filter.value || matchesFilter(card, filter.value, now.value))

const VIEW_KEY = 'funil:view'
const view = ref<'board' | 'list'>(localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'board')
function setView(next: 'board' | 'list') { view.value = next; localStorage.setItem(VIEW_KEY, next) }
const asList = computed(() => view.value === 'list' && !mobile.value)
const columns = computed(() => STAGES.map(info => {
  const column = board.value?.columns.find(item => item.stage === info.key)
  const visible = (column?.cards ?? []).filter(passes)
  return { ...info, cards: visible, count: narrowed.value ? visible.length : column?.total ?? 0, hidden: narrowed.value ? 0 : Math.max(0, (column?.total ?? 0) - visible.length) }
}))

// --- Arrastar ---
const dragging = ref<FunnelCard | null>(null)
const over = ref<FunnelStage | ''>('')
function onDragStart(event: DragEvent, card: FunnelCard) {
  dragging.value = card
  if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', card.name) }
}
function onDragOver(event: DragEvent, key: FunnelStage) {
  if (!dragging.value) return
  event.preventDefault()
  over.value = key
}
function onDrop(key: FunnelStage) {
  const card = cards.value.find(item => item.id === dragging.value?.id)
  onDragEnd()
  if (card) void move(card, key)
}
function onDragEnd() { dragging.value = null; over.value = '' }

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
        <h1 class="title">Funil</h1>
        <p class="subtitle">Acompanhe quem chamou a clínica até fechar o atendimento.</p>
      </div>
      <div v-if="enabled" class="header-actions">
        <div class="funnel__search"><AppSearchInput v-model="search" placeholder="Buscar nome ou celular" /></div>
        <div class="funnel__filter"><StyledSelect v-model="filter" :options="filterOptions" aria-label="Mostrar" /></div>
        <div v-if="!mobile" class="view-switcher" role="group" aria-label="Forma de ver">
          <button type="button" class="view-btn" :class="{ active: view === 'board' }" title="Visualização em Quadro" aria-label="Ver em quadro" :aria-pressed="view === 'board'" @click="setView('board')"><LayoutGrid :size="18" aria-hidden="true" /></button>
          <button type="button" class="view-btn" :class="{ active: view === 'list' }" title="Visualização em Lista" aria-label="Ver em lista" :aria-pressed="view === 'list'" @click="setView('list')"><List :size="18" aria-hidden="true" /></button>
        </div>
        <div class="funnel__main-actions">
          <AppButton v-if="canEdit" variant="primary" @click="drawer = 'new'"><Plus :size="16" aria-hidden="true" /> Adicionar</AppButton>
          <AppDropdownActions menu-width="200px">
            <template #default="{ close }">
              <button type="button" class="dropdown-item" @click="close(); drawer = 'lost'"><Archive :size="14" />Não fecharam</button>
              <button v-if="canEdit" type="button" class="dropdown-item" @click="close(); confirmOff = true"><Power :size="14" />Desligar funil</button>
            </template>
          </AppDropdownActions>
        </div>
      </div>
    </header>

    <div v-if="!loading && !board" class="funnel__message" role="alert"><p>{{ error }}</p><AppButton variant="outline" @click="load()">Tentar de novo</AppButton></div>

    <div v-else-if="board && !enabled" class="funnel__message">
      <span class="funnel__icon"><Filter :size="32" aria-hidden="true" /></span>
      <h2>Seu funil está desligado</h2>
      <p>Ao ligar, quem chamar a clínica no WhatsApp e ainda não for paciente entra no quadro. O cartão muda de etapa sozinho quando a clínica responde, marca horário ou envia orçamento.</p>
      <p>Nenhuma mensagem é enviada, e as conversas antigas ficam de fora.</p>
      <AppButton v-if="canEdit" variant="primary" :loading="switching" @click="toggle(true)">Ligar funil</AppButton>
      <p v-else>Peça ao responsável pela clínica para ligar.</p>
    </div>

    <FunnelTable v-else-if="asList && board" :cards="columns.flatMap(column => column.cards)" :now="now" @open="openCard" @schedule="schedule" />

    <div v-else class="kanban-board" :aria-busy="!board">
      <section
        v-for="column in columns"
        :key="column.key"
        class="kanban-column"
        :class="{ 'is-drop-target': over === column.key && dragging?.stage !== column.key }"
        :style="stageVars(column.key)"
        :aria-label="column.label"
        @dragover="onDragOver($event, column.key)"
        @drop.prevent="onDrop(column.key)"
      >
        <header class="column-header">
          <div class="column-title-wrapper"><component :is="stageIcon(column.key)" :size="16" class="column-icon" aria-hidden="true" /><h2 class="column-title">{{ column.label }}</h2></div>
          <span class="column-count">{{ column.count }}</span>
        </header>
        <div class="column-content">
          <template v-if="!board">
            <div v-for="n in 2" :key="n" class="skeleton-card"><AppSkeleton width="70%" height="28px" /><AppSkeleton width="50%" height="22px" /><AppSkeleton height="32px" border-radius="8px" /></div>
          </template>
          <template v-else>
            <TransitionGroup name="card" tag="div" class="cards-wrapper">
              <FunnelCardItem v-for="card in column.cards" :key="card.id" :card="card" :now="now" :draggable="canEdit && mouse" :class="{ 'is-drag-source': dragging?.id === card.id }" @open="openCard(card.id)" @schedule="schedule(card)" @dragstart="onDragStart($event, card)" @dragend="onDragEnd" />
            </TransitionGroup>
            <div v-if="!column.cards.length" class="empty-column"><component :is="stageIcon(column.key)" :size="24" class="empty-icon" aria-hidden="true" /><span>{{ narrowed ? 'Ninguém com esse filtro' : 'Ninguém nesta etapa' }}</span></div>
            <p v-if="column.hidden" class="funnel__more">Mais {{ column.hidden }} fora da tela. Use a busca.</p>
          </template>
        </div>
      </section>
    </div>

    <FunnelCardDrawer v-if="cardId" :key="cardId" :card-id="cardId" @close="closeCard" @changed="refresh" />
    <FunnelNewDrawer v-if="drawer === 'new'" @close="drawer = ''" @created="refresh" />
    <FunnelLostDrawer v-if="drawer === 'lost'" @close="drawer = ''" @open="openCard" />
    <CreateAppointmentModal v-if="scheduling" :initial-data="scheduling" @close="scheduling = null" @saved="scheduled" />
    <AppConfirmDialog v-model="confirmOff" title="Desligar o funil?" description="O quadro para de se atualizar e some da tela. Os cartões ficam guardados para quando você ligar de novo." confirm-label="Desligar" :loading="switching" @confirm="toggle(false)" />
  </div>
</template>

<style scoped>
/* Medidas de AppointmentsView: as duas telas mudam juntas. */
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.5rem; }
.title { margin-bottom: 0.25rem; font-size: 2rem; font-weight: 700; letter-spacing: -0.02em; color: var(--ds-slate-800); }
.subtitle { font-size: 0.95rem; color: var(--ds-slate-500); }
.header-actions { display: flex; align-items: center; gap: 1rem; }
.funnel__search { width: 240px; }
.funnel__filter { width: 190px; }
.funnel__main-actions { display: flex; align-items: center; gap: 0.5rem; }
.view-switcher { display: flex; flex-shrink: 0; padding: 0.2rem; border: 1px solid var(--ds-slate-200); border-radius: 0.5rem; background: var(--ds-slate-100); }
.view-btn { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: none; border-radius: 0.35rem; background: transparent; color: var(--ds-slate-500); cursor: pointer; transition: all 0.2s; }
.view-btn:hover { color: var(--ds-slate-700); }
.view-btn.active { background: var(--branco); color: var(--azul-principal); box-shadow: 0 1px 2px color-mix(in srgb, var(--ds-black) 5%, transparent); }
.view-btn:focus-visible { outline: 2px solid var(--ds-border-focus); }
.kanban-board { display: grid; grid-template-columns: repeat(5, minmax(190px, 1fr)); gap: 0.3rem; width: 100%; overflow-x: auto; }
.kanban-column { display: flex; flex-direction: column; min-width: 0; height: 75vh; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; background-color: var(--ds-slate-50); transition: border-color 0.22s ease, box-shadow 0.22s ease, background-color 0.22s ease; }
.kanban-column.is-drop-target { border-color: var(--ds-brand-200); background-color: var(--branco); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ds-blue-500) 10%, transparent), 0 6px 16px color-mix(in srgb, var(--ds-slate-900) 4%, transparent); }
.column-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.75rem; overflow: hidden; border-bottom: 1px solid var(--ds-slate-200); border-radius: 0.75rem 0.75rem 0 0; background: var(--column-bg); }
.column-title-wrapper { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
.column-icon { flex-shrink: 0; color: var(--column-color); }
.column-title { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.95rem; font-weight: 600; color: var(--ds-slate-800); }
.column-count { display: flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; padding: 0 0.5rem; border-radius: 9999px; background-color: var(--column-color); font-size: 0.75rem; font-weight: 600; color: var(--branco); }
.column-content { display: flex; flex: 1; flex-direction: column; gap: 0.5rem; padding: 0.75rem; overflow-y: auto; }
.cards-wrapper { display: flex; flex-direction: column; gap: 0.75rem; }
.is-drag-source { opacity: 0.35; transform: scale(0.98); }
.skeleton-card { display: flex; flex-direction: column; gap: 0.75rem; padding: 0.6rem; border: 1px solid var(--ds-slate-200); border-radius: 0.5rem; background-color: var(--branco); }
.empty-column { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem; padding: 2rem 1rem; font-size: 0.85rem; text-align: center; color: var(--ds-slate-500); }
.empty-icon { opacity: 0.5; }
.funnel__more { margin: 0; font-size: 0.75rem; text-align: center; color: var(--ds-slate-500); }
.card-enter-active { transition: opacity 0.24s ease, transform 0.34s cubic-bezier(0.18, 0.89, 0.32, 1.16); }
.card-enter-from { opacity: 0; transform: translateY(-10px) scale(0.98); }
.card-move { transition: transform 0.34s cubic-bezier(0.18, 0.89, 0.32, 1.16); }
.funnel__message { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem; padding: 4rem 2rem; border: 1px dashed var(--ds-slate-200); border-radius: 1rem; background-color: var(--branco); text-align: center; }
.funnel__message h2 { margin: 0; font-size: 1.25rem; font-weight: 600; color: var(--ds-slate-800); }
.funnel__message p { max-width: 480px; margin: 0; line-height: 1.5; color: var(--ds-slate-500); }
.funnel__icon { display: flex; align-items: center; justify-content: center; width: 80px; height: 80px; border-radius: 50%; background-color: var(--ds-slate-50); color: var(--ds-slate-400); }
@media (max-width: 1400px) {
  .page-header { flex-direction: column; align-items: flex-start; }
  .header-actions { width: 100%; }
}
@media (max-width: 768px) {
  .title { font-size: 1.5rem; }
  .header-actions { flex-wrap: wrap; gap: 0.75rem; }
  .funnel__search { width: 100%; }
  .funnel__filter { flex: 1; min-width: 0; }
  .kanban-board { grid-template-columns: 1fr; gap: 0.75rem; }
  .kanban-column { height: auto; max-height: 60vh; }
  .empty-column { padding: 1rem; }
}
@media (prefers-reduced-motion: reduce) { .card-enter-active, .card-move { transition: none; } }
</style>
