<script setup lang="ts">
// Marketing → Funil. Computador: 5 colunas, com arrastar e soltar. Celular: uma etapa por vez.
// ?card=<id> abre um cartão. Docs: docs/funil.md
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import { Archive, Filter, Plus, Power } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import FunnelCardItem from '@/features/funnel/components/FunnelCardItem.vue'
import { useMedia } from '@/features/chat/useMedia'
import { usePermissions } from '@/composables/usePermissions'
import { useChatStore } from '@/stores/chat'
import { useFunnel } from '@/features/funnel/useFunnel'
import { funnelErrorMessage, matchesSearch, money, STAGES } from '@/features/funnel/funnel'
import type { FunnelCard, FunnelStage } from '@/features/funnel/funnel'

const FunnelCardDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelCardDrawer.vue'))
const FunnelNewDrawer = defineAsyncComponent(() => import('@/features/funnel/components/FunnelNewDrawer.vue'))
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
const columns = computed(() => STAGES.map(info => {
  const column = board.value?.columns.find(item => item.stage === info.key)
  const visible = (column?.cards ?? []).filter(card => matchesSearch(card, search.value))
  return { ...info, cards: visible, count: search.value.trim() ? visible.length : column?.total ?? 0, value: money(column?.valueCents ?? null), hidden: search.value.trim() ? 0 : Math.max(0, (column?.total ?? 0) - visible.length) }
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
        <AppButton v-if="canEdit" variant="primary" @click="drawer = 'new'"><Plus :size="16" aria-hidden="true" /> Adicionar</AppButton>
        <AppDropdownActions menu-width="200px">
          <template #default="{ close }">
            <button type="button" class="dropdown-item" @click="close(); drawer = 'lost'"><Archive :size="14" />Não fecharam</button>
            <button v-if="canEdit" type="button" class="dropdown-item" @click="close(); confirmOff = true"><Power :size="14" />Desligar funil</button>
          </template>
        </AppDropdownActions>
      </div>
    </header>

    <div v-if="loading && !board" class="funnel__board" aria-busy="true"><div v-for="n in mobile ? 1 : 5" :key="n" class="funnel__column"><AppSkeleton height="20px" width="60%" /><AppSkeleton height="84px" /><AppSkeleton height="84px" /></div></div>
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
      <div v-if="mobile" class="funnel__tabs" role="group" aria-label="Etapa">
        <button v-for="column in columns" :key="column.key" type="button" :aria-pressed="stage === column.key" @click="stage = column.key">{{ column.label }} <b>{{ column.count }}</b></button>
      </div>
      <div class="funnel__board">
        <section
          v-for="column in shown"
          :key="column.key"
          class="funnel__column"
          :class="{ 'is-over': over === column.key && dragging?.stage !== column.key }"
          :aria-label="column.label"
          @dragover="onDragOver($event, column.key)"
          @drop.prevent="onDrop(column.key)"
        >
          <header><h2>{{ column.label }}</h2><span>{{ column.count }}</span><small v-if="column.value">{{ column.value }}</small></header>
          <div class="funnel__cards ds-scroll">
            <FunnelCardItem v-for="card in column.cards" :key="card.id" :card="card" :now="now" :draggable="canEdit && !mobile" :class="{ 'is-dragging': dragging?.id === card.id }" @open="openCard(card.id)" @dragstart="onDragStart($event, card)" @dragend="onDragEnd" />
            <p v-if="!column.cards.length">{{ search.trim() ? 'Ninguém com essa busca.' : column.empty }}</p>
            <p v-if="column.hidden">Mais {{ column.hidden }} fora da tela.</p>
          </div>
        </section>
      </div>
    </template>

    <FunnelCardDrawer v-if="cardId" :key="cardId" :card-id="cardId" @close="closeCard" @changed="refresh" />
    <FunnelNewDrawer v-if="drawer === 'new'" @close="drawer = ''" @created="refresh" />
    <FunnelLostDrawer v-if="drawer === 'lost'" @close="drawer = ''" @open="openCard" />
    <AppConfirmDialog v-model="confirmOff" title="Desligar o funil?" description="O quadro para de se atualizar e some da tela. Os cartões ficam guardados para quando você ligar de novo." confirm-label="Desligar" :loading="switching" @confirm="toggle(false)" />
  </div>
</template>

<style scoped>
.funnel { display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; min-height: 0; padding: var(--ds-space-5); }
.funnel__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-3); }
.funnel__head h1 { margin: 0; font-size: var(--ds-font-xl); font-weight: 700; color: var(--ds-text); }
.funnel__head p { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.funnel__tools { display: flex; align-items: center; gap: var(--ds-space-2); }
.funnel__search { width: 260px; }
.funnel__board { flex: 1; display: grid; grid-template-columns: repeat(5, minmax(220px, 1fr)); gap: var(--ds-space-3); min-height: 0; overflow-x: auto; }
.funnel__column { display: flex; flex-direction: column; gap: var(--ds-space-3); min-height: 0; padding: var(--ds-space-3); border: 1px solid transparent; border-radius: var(--ds-radius-lg); background: var(--ds-surface-subtle); }
.funnel__column.is-over { border-color: var(--azul-principal); background: var(--ds-brand-75); }
.funnel__column > header { display: flex; align-items: center; gap: 6px; }
.funnel__column h2 { margin: 0; font-size: var(--ds-font-sm); font-weight: 700; color: var(--ds-text); }
.funnel__column header span { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.funnel__column header small { margin-left: auto; font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-secondary); }
.funnel__cards { flex: 1; display: flex; flex-direction: column; gap: var(--ds-space-2); min-height: 80px; overflow-y: auto; }
.funnel__cards > * { flex-shrink: 0; }
.funnel__cards p { margin: 0; padding: var(--ds-space-2); font-size: var(--ds-font-xs); line-height: 1.5; color: var(--ds-text-muted); }
.is-dragging { opacity: 0.45; }
.funnel__message { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); max-width: 520px; margin: 0 auto; text-align: center; }
.funnel__message h2 { margin: 0; font-size: var(--ds-font-xl); font-weight: 700; color: var(--ds-text); }
.funnel__message p { margin: 0; font-size: var(--ds-font-sm); line-height: 1.6; color: var(--ds-text-secondary); }
.funnel__icon { display: inline-flex; align-items: center; justify-content: center; width: 60px; height: 60px; border-radius: var(--ds-radius-full); background: var(--ds-surface-brand); color: var(--azul-principal); }
.funnel__tabs { display: flex; gap: var(--ds-space-2); overflow-x: auto; margin: 0 calc(var(--ds-space-4) * -1); padding: 2px var(--ds-space-4); scrollbar-width: none; }
.funnel__tabs button { flex-shrink: 0; min-height: 40px; padding: 0 14px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-full); background: var(--ds-surface); font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); cursor: pointer; }
.funnel__tabs button[aria-pressed='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); color: var(--azul-principal); font-weight: 600; }
@media (max-width: 900px) {
  .funnel { height: auto; min-height: 100%; padding: var(--ds-space-4); }
  .funnel { min-width: 0; }
  .funnel__tools { width: 100%; }
  .funnel__search { flex: 1 1 0; width: auto; min-width: 0; }
  .funnel__board { grid-template-columns: 1fr; overflow: visible; }
  .funnel__column { padding: 0; background: transparent; }
  .funnel__column > header { display: none; }
  .funnel__cards { overflow: visible; }
}
</style>
