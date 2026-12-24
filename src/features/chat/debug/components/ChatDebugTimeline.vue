<script setup>
// Linha do tempo ao vivo: cada etapa do caminho de uma mensagem (webhook → ingestão → fila → tempo real).
// Novas linhas entram no topo sozinhas. Docs: docs/chat-whatsapp-debug.md
import { computed, onMounted, reactive, ref, toRef, watch } from 'vue'
import { ChevronDown, CircleAlert, CircleCheck, CircleMinus, TriangleAlert, X } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import Switch from '@/components/global/Switch.vue'
import ChatEmpty from '@/features/chat/components/ChatEmpty.vue'
import { getDebugEvent, getDebugTraces } from '@/api/chat'
import { chatErrorMessage, tagStyle } from '@/features/chat/chatFormat'
import {
  clock, eventLabel, mergeNewest, outcomeInfo, STAGE_OPTIONS, stageInfo, traceChips,
} from '@/features/chat/debug/chatDebugFormat'
import { useDebugPolling } from '@/features/chat/debug/useDebugPolling'

const props = defineProps({
  live: { type: Boolean, default: true },
  contactId: { type: String, default: '' },
  contactLabel: { type: String, default: '' },
})
const emit = defineEmits(['clear-contact'])

const rows = ref([])
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const nextCursor = ref(null)
const stage = ref('')
const onlyFailures = ref(false)
const expanded = ref(new Set())
const fresh = ref(new Set())
const raw = reactive({})

const query = () => ({
  ...(stage.value ? { stage: stage.value } : {}),
  ...(onlyFailures.value ? { ok: 'false' } : {}),
  ...(props.contactId ? { contactId: props.contactId } : {}),
})

async function loadFirst() {
  loading.value = true
  try {
    const { data } = await getDebugTraces({ ...query(), limit: 100 })
    rows.value = data.data
    nextCursor.value = data.nextCursor
    error.value = ''
  } catch (e) {
    error.value = chatErrorMessage(e, 'Não foi possível carregar a linha do tempo agora. Tente de novo em instantes.')
  } finally {
    loading.value = false
  }
}

async function poll() {
  if (loading.value || error.value) return
  const newest = rows.value[0]?.id
  const { data } = await getDebugTraces({ ...query(), limit: 100, ...(newest ? { after: newest } : {}) })
  if (!newest) {
    rows.value = data.data
    nextCursor.value = data.nextCursor
    return
  }
  if (!data.data.length) return
  const next = new Set(data.data.map(row => row.id))
  fresh.value = next
  rows.value = mergeNewest(rows.value, data.data)
  setTimeout(() => { fresh.value = new Set() }, 2200)
}

async function loadMore() {
  if (!nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  try {
    const { data } = await getDebugTraces({ ...query(), limit: 100, before: nextCursor.value })
    const seen = new Set(rows.value.map(row => row.id))
    rows.value = [...rows.value, ...data.data.filter(row => !seen.has(row.id))]
    nextCursor.value = data.nextCursor
  } catch (e) {
    error.value = chatErrorMessage(e, 'Não foi possível carregar os registros mais antigos agora.')
  } finally {
    loadingMore.value = false
  }
}

const { failing, refresh } = useDebugPolling(poll, { interval: 3000, live: toRef(props, 'live') })
onMounted(loadFirst)
watch([stage, onlyFailures, () => props.contactId], () => { expanded.value = new Set(); loadFirst() })
defineExpose({ refresh: () => loadFirst() })

function toggle(row) {
  const next = new Set(expanded.value)
  if (next.has(row.id)) next.delete(row.id)
  else next.add(row.id)
  expanded.value = next
}

async function showRaw(row) {
  if (!row.eventId || raw[row.eventId]?.loading) return
  raw[row.eventId] = { loading: true, data: null, error: '' }
  try {
    raw[row.eventId] = { loading: false, data: (await getDebugEvent(row.eventId)).data, error: '' }
  } catch (e) {
    raw[row.eventId] = {
      loading: false, data: null,
      error: chatErrorMessage(e, 'Não foi possível abrir o evento bruto agora. Tente de novo em instantes.'),
    }
  }
}

const toneIcon = { ok: CircleCheck, neutral: CircleMinus, warning: TriangleAlert, error: CircleAlert }
const decorated = computed(() => rows.value.map(row => ({
  ...row, stageMeta: stageInfo(row.stage), result: outcomeInfo(row.outcome, row.ok), chips: traceChips(row),
})))
const hasFilters = computed(() => Boolean(stage.value || onlyFailures.value || props.contactId))
function clearFilters() { stage.value = ''; onlyFailures.value = false; emit('clear-contact') }
</script>

<template>
  <div class="tl">
    <div class="tl__filters">
      <StyledSelect v-model="stage" :options="STAGE_OPTIONS" prefix="Etapa:" placeholder="Todas as etapas" />
      <Switch v-model="onlyFailures" label="Só falhas" />
      <span v-if="contactId" class="tl__contact">
        Contato: {{ contactLabel || 'selecionado' }}
        <button type="button" aria-label="Remover filtro de contato" @click="emit('clear-contact')"><X :size="12" /></button>
      </span>
      <span class="tl__live" :class="{ 'is-off': !live, 'is-failing': failing }" role="status">
        <i aria-hidden="true" />
        {{ failing ? 'Sem resposta, tentando de novo…' : live ? 'Ao vivo' : 'Pausado' }}
      </span>
    </div>

    <div v-if="error" class="tl__error" role="alert">
      <span>{{ error }}</span>
      <AppButton variant="outline" size="sm" @click="loadFirst">Tentar de novo</AppButton>
    </div>

    <div v-if="loading" class="tl__skeleton" aria-busy="true" aria-label="Carregando a linha do tempo">
      <AppSkeleton v-for="n in 8" :key="n" height="44px" border-radius="10px" />
    </div>

    <ChatEmpty
      v-else-if="!decorated.length && !error"
      :title="hasFilters ? 'Nada com esses filtros' : 'Nenhum rastro ainda'"
      :text="hasFilters
        ? 'Nenhum registro bate com os filtros escolhidos. Remova um filtro para ver mais.'
        : 'Assim que uma mensagem chegar, sair ou o WhatsApp conectar, cada etapa aparece aqui em tempo real.'"
      illustration="conversations"
      small
    >
      <AppButton v-if="hasFilters" variant="outline" @click="clearFilters">Limpar filtros</AppButton>
    </ChatEmpty>

    <ol v-else class="tl__list" aria-label="Eventos de sincronização, do mais novo para o mais antigo">
      <li v-for="row in decorated" :key="row.id" class="item" :class="{ 'is-new': fresh.has(row.id), 'is-open': expanded.has(row.id) }">
        <button type="button" class="item__main" :aria-expanded="expanded.has(row.id)" @click="toggle(row)">
          <time class="item__time" :datetime="row.at">{{ clock(row.at) }}</time>
          <span class="chip" :style="tagStyle(row.stageMeta.tone)" :title="row.stageMeta.hint">{{ row.stageMeta.label }}</span>
          <span class="item__what">
            <strong>{{ eventLabel(row.event) }}</strong>
            <span class="item__result" :class="`is-${row.result.tone}`">
              <component :is="toneIcon[row.result.tone]" :size="13" aria-hidden="true" />{{ row.result.label }}
            </span>
          </span>
          <span v-if="row.contact" class="item__contact">{{ row.contact }}</span>
          <ChevronDown :size="15" class="item__chevron" aria-hidden="true" />
        </button>

        <div v-if="expanded.has(row.id)" class="item__body">
          <p v-if="row.detail" class="item__detail" :class="{ 'is-error': !row.ok }">{{ row.detail }}</p>
          <ul v-if="row.chips.length" class="item__chips"><li v-for="chip in row.chips" :key="chip">{{ chip }}</li></ul>
          <code class="item__event">{{ row.event }} · {{ row.outcome }}</code>
          <div v-if="row.eventId" class="item__raw">
            <AppButton v-if="!raw[row.eventId]?.data" variant="outline" size="sm" :loading="raw[row.eventId]?.loading" @click="showRaw(row)">
              Ver evento bruto
            </AppButton>
            <p v-if="raw[row.eventId]?.error" class="item__detail is-error">{{ raw[row.eventId].error }}</p>
            <template v-if="raw[row.eventId]?.data">
              <p class="item__hint">Texto, nomes, números e chaves aparecem ocultos.</p>
              <pre>{{ JSON.stringify(raw[row.eventId].data, null, 2) }}</pre>
            </template>
          </div>
        </div>
      </li>
    </ol>

    <div v-if="nextCursor && !loading" class="tl__more">
      <AppButton variant="outline" :loading="loadingMore" @click="loadMore">Carregar registros mais antigos</AppButton>
    </div>
  </div>
</template>

<style scoped>
.tl { display: flex; flex-direction: column; gap: var(--ds-space-3); min-width: 0; }
.tl__filters { display: flex; align-items: center; gap: var(--ds-space-3); flex-wrap: wrap; }
.tl__filters :deep(.styled-select-container) { min-width: 200px; }
.tl__contact { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: var(--ds-radius-full); background: var(--ds-surface-brand); color: var(--ds-text); font-size: var(--ds-font-xs); font-weight: 600; }
.tl__contact button { display: grid; place-items: center; width: 18px; height: 18px; border: 0; border-radius: 50%; background: transparent; color: inherit; cursor: pointer; }
.tl__contact button:hover { background: var(--ds-surface-muted); }
.tl__live { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-success-text); }
.tl__live i { width: 8px; height: 8px; border-radius: 50%; background: currentColor; animation: tl-pulse 1.6s ease-in-out infinite; }
.tl__live.is-off { color: var(--ds-text-muted); }
.tl__live.is-off i { animation: none; }
.tl__live.is-failing { color: var(--ds-warning-text); }
@keyframes tl-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.35; transform: scale(0.8); } }
.tl__error { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); flex-wrap: wrap; padding: var(--ds-space-3) var(--ds-space-4); border-radius: var(--ds-radius-md); background: var(--ds-danger-bg); border: 1px solid var(--ds-danger-border); color: var(--ds-danger-text); font-size: var(--ds-font-sm); }
.tl__skeleton { display: flex; flex-direction: column; gap: var(--ds-space-2); }
.tl__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); overflow: hidden; }
.item { border-bottom: 1px solid var(--ds-border-subtle); transition: background-color 1.6s ease; }
.item:last-child { border-bottom: 0; }
.item.is-new { background: var(--ds-surface-brand); animation: tl-in 0.35s var(--ds-ease-out, ease-out); }
@keyframes tl-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
.item__main { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; padding: 10px var(--ds-space-4); border: 0; background: transparent; text-align: left; cursor: pointer; font: inherit; min-width: 0; }
.item__main:hover { background: var(--ds-surface-subtle); }
.item__main:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.item__time { flex: 0 0 auto; font-family: var(--ds-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chip { flex: 0 0 auto; padding: 2px 9px; border-radius: var(--ds-radius-full); font-size: 0.6875rem; font-weight: 600; white-space: nowrap; }
.item__what { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.item__what strong { font-size: var(--ds-font-sm); color: var(--ds-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item__result { display: inline-flex; align-items: center; gap: 4px; font-size: var(--ds-font-xs); color: var(--ds-text-secondary); }
.item__result.is-ok { color: var(--ds-success-text); }
.item__result.is-warning { color: var(--ds-warning-text); }
.item__result.is-error { color: var(--ds-danger-text); font-weight: 600; }
.item__contact { flex: 0 1 220px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-xs); color: var(--ds-text-secondary); text-align: right; }
.item__chevron { flex: 0 0 auto; color: var(--ds-text-muted); transition: transform 0.2s ease; }
.item.is-open .item__chevron { transform: rotate(180deg); }
.item__body { display: flex; flex-direction: column; gap: var(--ds-space-2); padding: 0 var(--ds-space-4) var(--ds-space-3) var(--ds-space-4); }
.item__detail { margin: 0; font-size: var(--ds-font-xs); color: var(--ds-text-secondary); line-height: 1.5; }
.item__detail.is-error { color: var(--ds-danger-text); }
.item__chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.item__chips li { padding: 2px 8px; border-radius: var(--ds-radius-sm); background: var(--ds-surface-muted); font-size: 0.6875rem; color: var(--ds-text-secondary); }
.item__event { font-family: var(--ds-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 0.6875rem; color: var(--ds-text-muted); }
.item__raw { display: flex; flex-direction: column; gap: var(--ds-space-2); align-items: flex-start; }
.item__hint { margin: 0; font-size: 0.6875rem; color: var(--ds-text-muted); }
.item__raw pre { align-self: stretch; margin: 0; max-height: 320px; overflow: auto; padding: var(--ds-space-3); border-radius: var(--ds-radius-md); background: var(--ds-surface-muted); font-family: var(--ds-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 0.6875rem; line-height: 1.5; color: var(--ds-text); }
.tl__more { display: flex; justify-content: center; padding: var(--ds-space-2) 0 var(--ds-space-4); }
@media (max-width: 768px) {
  .item__main { flex-wrap: wrap; row-gap: 4px; }
  .item__what { flex-basis: 100%; order: 4; }
  .item__contact { flex-basis: auto; order: 2; margin-left: auto; text-align: right; }
  .item__chevron { order: 3; }
  .tl__live { margin-left: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .tl__live i, .item.is-new { animation: none; }
  .item, .item__chevron { transition: none; }
}
</style>
