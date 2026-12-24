<script setup lang="ts">
// Marketing → Funil. Computador: 5 colunas, com arrastar e soltar. Celular: uma etapa por vez.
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
import FunnelCardItem from '@/features/funnel/components/FunnelCardItem.vue'
import FunnelTable from '@/features/funnel/components/FunnelTable.vue'
import { stageIcon, stageVars } from '@/features/funnel/stages'
import { useMedia } from '@/features/chat/useMedia'
import { usePermissions } from '@/composables/usePermissions'
import { useChatStore } from '@/stores/chat'
import { useFunnel } from '@/features/funnel/useFunnel'
import { FILTERS, funnelErrorMessage, matchesFilter, matchesSearch, money, STAGES } from '@/features/funnel/funnel'
import type { FunnelCard, FunnelFilter, FunnelStage } from '@/features/funnel/funnel'

const FunnelCardDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelCardDrawer.vue'))
const FunnelNewDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelNewDrawer.vue'))
const CreateAppointmentModal = defineAsyncComponent(() => import('@/components/pages/dashboard/CreateAppointmentModal.vue'))
const FunnelLostDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelLostDrawer.vue'))

const { can } = usePermissions()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const mobile = useMedia('(max-width: 900px)')
const canEdit = computed(() => can('funil.edit'))
const { board, cards, loading, error, now, load, refresh, move, setEnabled } = useFunnel(message => toast.error(message))

// O tempo real do quadro usa a mesma conexão do chat. Sem acesso ao chat, o quadro se atualiza a cada 20 s.
const chat = useChatStore()
onMounted(() => { if (can('chat.read')) void chat.init() })

const enabled = computed(() => Boolean(board.value?.settings.enabled))
const search = ref('')
const stage = ref<FunnelStage>('new')
const filter = ref<FunnelFilter | ''>('')
const narrowed = computed(() => Boolean(search.value.trim() || filter.value))
const filters = computed(() => FILTERS.map(item => ({ ...item, count: cards.value.filter(card => matchesFilter(card, item.key, now.value)).length })))
const passes = (card: FunnelCard) => matchesSearch(card, search.value) && (!filter.value || matchesFilter(card, filter.value, now.value))

const VIEW_KEY = 'funil:view'
const view = ref<'board' | 'list'>(localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'board')
function setView(next: 'board' | 'list') { view.value = next; localStorage.setItem(VIEW_KEY, next) }
const asList = computed(() => view.value === 'list' && !mobile.value)
const columns = computed(() => STAGES.map(info => {
  const column = board.value?.columns.find(item => item.stage === info.key)
  const visible = (column?.cards ?? []).filter(passes)
  return { ...info, cards: visible, count: narrowed.value ? visible.length : column?.total ?? 0, value: money(column?.valueCents ?? null), hidden: narrowed.value ? 0 : Math.max(0, (column?.total ?? 0) - visible.length) }
}))
const shown = computed(() => (mobile.value ? columns.value.filter(column => column.key === stage.value) : columns.value))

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
    <header class="funnel__head">
      <div><h1>Funil</h1><p>Quem chamou a clínica e em que etapa está.</p></div>
      <div v-if="enabled" class="funnel__tools">
        <div class="funnel__search"><AppSearchInput v-model="search" placeholder="Buscar nome ou celular" /></div>
        <div v-if="!mobile" class="funnel__views" role="group" aria-label="Forma de ver">
          <button type="button" title="Quadro" aria-label="Ver em quadro" :aria-pressed="view === 'board'" @click="setView('board')"><LayoutGrid :size="18" aria-hidden="true" /></button>
          <button type="button" title="Lista" aria-label="Ver em lista" :aria-pressed="view === 'list'" @click="setView('list')"><List :size="18" aria-hidden="true" /></button>
        </div>
        <AppButton v-if="canEdit" variant="primary" @click="drawer = 'new'"><Plus :size="16" aria-hidden="true" /> Adicionar</AppButton>
        <AppDropdownActions menu-width="200px">
          <template #default="{ close }">
            <button type="button" class="dropdown-item" @click="close(); drawer = 'lost'"><Archive :size="14" />Não fecharam</button>
            <button v-if="canEdit" type="button" class="dropdown-item" @click="close(); confirmOff = true"><Power :size="14" />Desligar funil</button>
          </template>
        </AppDropdownActions>
      </div>
    </header>

    <div v-if="loading && !board" class="funnel__board" aria-busy="true"><div v-for="n in mobile ? 1 : 5" :key="n" class="funnel__column funnel__skeleton"><AppSkeleton height="20px" width="60%" /><AppSkeleton height="84px" /><AppSkeleton height="84px" /></div></div>
    <div v-else-if="!board" class="funnel__message" role="alert"><p>{{ error }}</p><AppButton variant="outline" @click="load()">Tentar de novo</AppButton></div>

    <div v-else-if="!enabled" class="funnel__message">
      <span class="funnel__icon"><Filter :size="26" aria-hidden="true" /></span>
      <h2>Seu funil está desligado</h2>
      <p>Ao ligar, quem chamar a clínica no WhatsApp e ainda não for paciente entra no quadro. O cartão muda de etapa sozinho quando a clínica responde, marca horário ou envia orçamento.</p>
      <p>Nenhuma mensagem é enviada, e as conversas antigas ficam de fora.</p>
      <AppButton v-if="canEdit" variant="primary" size="lg" :loading="switching" @click="toggle(true)">Ligar funil</AppButton>
      <p v-else>Peça ao responsável pela clínica para ligar.</p>
    </div>

    <template v-else>
      <div class="funnel__filters" role="group" aria-label="Filtrar">
        <button type="button" :aria-pressed="!filter" @click="filter = ''">Todos</button>
        <button v-for="item in filters" :key="item.key" type="button" :aria-pressed="filter === item.key" @click="filter = filter === item.key ? '' : item.key">{{ item.label }} <b :class="{ 'is-zero': !item.count }">{{ item.count }}</b></button>
      </div>
      <div v-if="mobile" class="funnel__tabs" role="group" aria-label="Etapa">
        <button v-for="column in columns" :key="column.key" type="button" :style="stageVars(column.key)" :aria-pressed="stage === column.key" @click="stage = column.key"><component :is="stageIcon(column.key)" :size="16" aria-hidden="true" />{{ column.label }} <b>{{ column.count }}</b></button>
      </div>
      <FunnelTable v-if="asList" :cards="columns.flatMap(column => column.cards)" :now="now" @open="openCard" />
      <div v-else class="funnel__board">
        <section
          v-for="column in shown"
          :key="column.key"
          class="funnel__column"
          :class="{ 'is-over': over === column.key && dragging?.stage !== column.key }"
          :style="stageVars(column.key)"
          :aria-label="column.label"
          @dragover="onDragOver($event, column.key)"
          @drop.prevent="onDrop(column.key)"
        >
          <header>
            <component :is="stageIcon(column.key)" :size="16" aria-hidden="true" />
            <div><h2>{{ column.label }}</h2><small v-if="column.value && !narrowed">{{ column.value }}</small></div>
            <span>{{ column.count }}</span>
          </header>
          <div class="funnel__cards ds-scroll">
            <TransitionGroup name="funnel-move">
              <FunnelCardItem v-for="card in column.cards" :key="card.id" :card="card" :now="now" :draggable="canEdit && !mobile" :class="{ 'is-dragging': dragging?.id === card.id }" @open="openCard(card.id)" @schedule="schedule(card)" @dragstart="onDragStart($event, card)" @dragend="onDragEnd" />
            </TransitionGroup>
            <div v-if="!column.cards.length" class="funnel__empty"><component :is="stageIcon(column.key)" :size="24" aria-hidden="true" /><p>{{ narrowed ? 'Ninguém nesta etapa com esse filtro.' : column.empty }}</p></div>
            <p v-if="column.hidden" class="funnel__more">Mais {{ column.hidden }} fora da tela. Use a busca.</p>
          </div>
        </section>
      </div>
    </template>

    <FunnelCardDrawer v-if="cardId" :key="cardId" :card-id="cardId" @close="closeCard" @changed="refresh" />
    <FunnelNewDrawer v-if="drawer === 'new'" @close="drawer = ''" @created="refresh" />
    <FunnelLostDrawer v-if="drawer === 'lost'" @close="drawer = ''" @open="openCard" />
    <CreateAppointmentModal v-if="scheduling" :initial-data="scheduling" @close="scheduling = null" @saved="scheduled" />
    <AppConfirmDialog v-model="confirmOff" title="Desligar o funil?" description="O quadro para de se atualizar e some da tela. Os cartões ficam guardados para quando você ligar de novo." confirm-label="Desligar" :loading="switching" @confirm="toggle(false)" />
  </div>
</template>

<style scoped>
.funnel { display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; min-height: 0; padding: var(--ds-space-5); }
.funnel__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-3); }
.funnel__head h1 { margin: 0; font-size: 2rem; font-weight: 700; letter-spacing: -0.02em; color: var(--ds-text); }
.funnel__head p { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.funnel__tools { display: flex; align-items: center; gap: var(--ds-space-2); }
.funnel__search { width: 260px; }
.funnel__views { display: flex; flex-shrink: 0; padding: 3px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); background: var(--ds-slate-100); }
.funnel__views button { display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: 0; border-radius: 6px; background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.funnel__views button[aria-pressed='true'] { background: var(--ds-surface); color: var(--azul-principal); box-shadow: 0 1px 2px color-mix(in srgb, var(--ds-black) 8%, transparent); }
.funnel__views button:focus-visible, .funnel__filters button:focus-visible, .funnel__tabs button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.funnel__filters { display: flex; gap: var(--ds-space-2); overflow-x: auto; padding: 2px; scrollbar-width: none; }
.funnel__filters button { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; min-height: 34px; padding: 0 12px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-full); background: var(--ds-surface); font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); cursor: pointer; }
.funnel__filters button[aria-pressed='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); color: var(--azul-principal); font-weight: 600; }
.funnel__filters b { min-width: 20px; padding: 1px 6px; border-radius: var(--ds-radius-full); background: var(--ds-danger-bg); font-size: var(--ds-font-xs); text-align: center; color: var(--ds-danger-text); }
.funnel__filters b.is-zero { background: var(--ds-slate-100); color: var(--ds-text-muted); }
.funnel__board { flex: 1; display: grid; grid-template-columns: repeat(5, minmax(196px, 1fr)); gap: var(--ds-space-2); min-height: 0; overflow-x: auto; }
.funnel__column { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-slate-50); transition: border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease; }
.funnel__column.is-over { border-color: var(--stage); background: var(--ds-surface); box-shadow: inset 0 0 0 1px var(--stage); }
.funnel__column > header { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 56px; padding: var(--ds-space-2) var(--ds-space-3); border-bottom: 1px solid var(--ds-border); background: color-mix(in srgb, var(--stage-bg) 60%, var(--ds-surface)); }
.funnel__column > header svg { flex-shrink: 0; color: var(--stage); }
.funnel__column header div { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.funnel__column h2 { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-sm); font-weight: 700; color: var(--ds-text); }
.funnel__column header small { font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-secondary); }
.funnel__column header span { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; padding: 0 7px; border-radius: var(--ds-radius-full); background: var(--stage); font-size: var(--ds-font-xs); font-weight: 700; color: var(--branco); }
.funnel__cards { flex: 1; display: flex; flex-direction: column; gap: var(--ds-space-2); min-height: 80px; padding: var(--ds-space-2); overflow-y: auto; }
.funnel__cards > * { flex-shrink: 0; }
.funnel__empty { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-2); padding: var(--ds-space-8) var(--ds-space-3); text-align: center; color: var(--ds-text-muted); }
.funnel__empty svg { color: var(--stage); opacity: 0.45; }
.funnel__empty p, .funnel__more { margin: 0; font-size: var(--ds-font-xs); line-height: 1.5; color: var(--ds-text-muted); text-align: center; }
.funnel__skeleton { gap: var(--ds-space-2); padding: var(--ds-space-3); }
.funnel-move-move, .funnel-move-enter-active { transition: transform 0.3s cubic-bezier(0.18, 0.89, 0.32, 1.1), opacity 0.24s ease; }
.funnel-move-enter-from { opacity: 0; transform: translateY(-8px); }
.is-dragging { opacity: 0.45; }
.funnel__message { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); max-width: 520px; margin: 0 auto; text-align: center; }
.funnel__message h2 { margin: 0; font-size: var(--ds-font-xl); font-weight: 700; color: var(--ds-text); }
.funnel__message p { margin: 0; font-size: var(--ds-font-sm); line-height: 1.6; color: var(--ds-text-secondary); }
.funnel__icon { display: inline-flex; align-items: center; justify-content: center; width: 60px; height: 60px; border-radius: var(--ds-radius-full); background: var(--ds-surface-brand); color: var(--azul-principal); }
.funnel__tabs { display: flex; gap: var(--ds-space-2); overflow-x: auto; margin: 0 calc(var(--ds-space-4) * -1); padding: 2px var(--ds-space-4); scrollbar-width: none; }
.funnel__tabs button { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; min-height: 40px; padding: 0 14px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-full); background: var(--ds-surface); font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); cursor: pointer; }
.funnel__tabs button[aria-pressed='true'] { border-color: var(--stage); background: var(--stage-bg); color: var(--stage); font-weight: 700; }
@media (max-width: 900px) {
  .funnel { height: auto; min-height: 100%; padding: var(--ds-space-4); }
  .funnel { min-width: 0; }
  .funnel__tools { width: 100%; }
  .funnel__search { flex: 1 1 0; width: auto; min-width: 0; }
  .funnel__board { grid-template-columns: 1fr; overflow: visible; }
  .funnel__head h1 { font-size: 1.5rem; }
  .funnel__column { overflow: visible; border: 0; background: transparent; }
  .funnel__column > header { display: none; }
  .funnel__cards { padding: 0; overflow: visible; }
}
@media (prefers-reduced-motion: reduce) { .funnel-move-move, .funnel-move-enter-active { transition: none; } }
</style>
