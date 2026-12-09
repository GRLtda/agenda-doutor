<script setup>
// Coluna de conversas: busca, abas, filtros, lista com teclado (↑/↓/Enter) e rolagem infinita.
// Usada na tela Marketing → Chat e, compacta, no balão flutuante.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { MessageSquarePlus, RefreshCw, SearchX, Filter } from 'lucide-vue-next'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppTabs from '@/components/global/AppTabs.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import ChatConversationItem from './ChatConversationItem.vue'
import ChatEmpty from './ChatEmpty.vue'
import { useChatStore } from '@/stores/chat'

const props = defineProps({
  compact: { type: Boolean, default: false },
  activeId: { type: String, default: null },
})
const emit = defineEmits(['select', 'new-conversation'])
const chat = useChatStore()

const search = ref(chat.filters.search)
let searchTimer = null
watch(search, value => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => chat.setFilters({ search: value }), 300)
})

const count = n => (n ? ` (${n > 99 ? '99+' : n})` : '')
const tabs = computed(() => [
  { value: 'me', label: `Minhas${count(chat.summary?.mine)}` },
  { value: 'unassigned', label: `Sem responsável${count(chat.summary?.unassigned)}` },
  { value: 'all', label: 'Todas' },
])
const assigned = computed({
  get: () => chat.filters.assigned,
  set: value => chat.setFilters({ assigned: value }),
})
const statusOptions = [
  { value: 'active', label: 'Em aberto' },
  { value: 'open', label: 'Abertas' },
  { value: 'pending', label: 'Pendentes' },
  { value: 'resolved', label: 'Finalizadas' },
  { value: 'archived', label: 'Arquivadas' },
  { value: 'all', label: 'Todas' },
]
const status = computed({
  get: () => chat.filters.status,
  set: value => chat.setFilters({ status: value }),
})
const tagOptions = computed(() => [{ value: '', label: 'Todas as tags' }, ...chat.tags.map(t => ({ value: t.id, label: t.name }))])
const tagId = computed({
  get: () => chat.filters.tagId,
  set: value => chat.setFilters({ tagId: value || '' }),
})
const filtered = computed(() => !!(chat.filters.tagId || chat.filters.status !== 'active'))

const items = computed(() => chat.conversations)
const lastPinnedIndex = computed(() => {
  let index = -1
  items.value.forEach((c, i) => { if (c.pinned) index = i })
  return index < items.value.length - 1 ? index : -1
})

// --- Estados vazios ---
const empty = computed(() => {
  if (chat.filters.search.trim()) {
    return { kind: 'search', title: 'Nenhuma conversa encontrada', text: `Não achamos “${chat.filters.search.trim()}”. Busque por nome, celular ou os 4 últimos dígitos.` }
  }
  if (filtered.value || chat.filters.assigned !== 'all') {
    const byTab = {
      me: 'Você não está atendendo nenhuma conversa agora. Veja as que estão sem responsável.',
      unassigned: 'Todas as conversas já têm alguém atendendo.',
      all: 'Nenhuma conversa combina com os filtros escolhidos.',
    }
    return { kind: 'filter', title: 'Nada por aqui', text: filtered.value ? 'Nenhuma conversa combina com os filtros escolhidos.' : byTab[chat.filters.assigned] }
  }
  return { kind: 'none', title: 'Nenhuma conversa ainda', text: 'Quando um paciente mandar mensagem para o WhatsApp da clínica, ela aparece aqui.' }
})

function clearFilters() {
  search.value = ''
  clearTimeout(searchTimer)
  chat.setFilters({ search: '', tagId: '', status: 'active' })
}

// --- Teclado: ↑/↓ movem, Enter abre, Home/End ---
const listRef = ref(null)
const focusIndex = ref(-1)
function onKeydown(event) {
  const total = items.value.length
  if (!total) return
  const keys = { ArrowDown: 1, ArrowUp: -1 }
  if (event.key in keys) {
    event.preventDefault()
    const start = focusIndex.value < 0 ? items.value.findIndex(c => c.id === props.activeId) : focusIndex.value
    focusIndex.value = Math.min(total - 1, Math.max(0, start + keys[event.key]))
    focusItem()
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    focusIndex.value = event.key === 'Home' ? 0 : total - 1
    focusItem()
  }
}
function focusItem() {
  nextTick(() => {
    const el = listRef.value?.querySelectorAll('.chat-item')[focusIndex.value]
    el?.focus()
    el?.scrollIntoView({ block: 'nearest' })
  })
}

// --- Rolagem infinita ---
const sentinel = ref(null)
let observer = null
onMounted(() => {
  if (!chat.list.loaded && !chat.list.loading) chat.loadConversations()
  if (!props.compact) chat.loadTags().catch(() => {})
  observer = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) chat.loadMoreConversations()
  }, { root: listRef.value, rootMargin: '200px' })
  if (sentinel.value) observer.observe(sentinel.value)
})
watch(sentinel, (el, old) => {
  if (old) observer?.unobserve(old)
  if (el) observer?.observe(el)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearTimeout(searchTimer)
})

const typingName = id => chat.typing[id]?.name || ''
const showSkeleton = computed(() => chat.list.loading && !items.value.length)
</script>

<template>
  <section class="chat-list" :class="{ 'is-compact': compact }" aria-label="Conversas">
    <div class="chat-list__head">
      <div class="chat-list__search">
        <AppSearchInput v-model="search" placeholder="Buscar por nome ou celular" aria-label="Buscar conversas por nome, celular ou 4 últimos dígitos" />
        <AppButton v-if="!compact && chat.can('chat.send')" variant="primary" size="lg" class="chat-list__new" aria-label="Nova conversa" title="Nova conversa" @click="emit('new-conversation')">
          <MessageSquarePlus :size="18" aria-hidden="true" />
        </AppButton>
      </div>
      <AppTabs v-model="assigned" :items="tabs" class="chat-list__tabs" />
      <div v-if="!compact" class="chat-list__filters">
        <StyledSelect v-model="status" :options="statusOptions" prefix="Status:" />
        <StyledSelect v-if="chat.tags.length" v-model="tagId" :options="tagOptions" prefix="Tag:" />
      </div>
    </div>

    <div v-if="chat.list.error && !items.length" class="chat-list__state" role="alert">
      <ChatEmpty title="Não conseguimos carregar as conversas" :text="chat.list.error" :icon="RefreshCw" small>
        <AppButton variant="outline" @click="chat.loadConversations()">Tentar de novo</AppButton>
      </ChatEmpty>
    </div>

    <div v-else-if="showSkeleton" class="chat-list__skeleton" aria-busy="true" aria-label="Carregando conversas">
      <div v-for="n in 7" :key="n" class="chat-list__sk-row">
        <AppSkeleton width="44px" height="44px" border-radius="50%" />
        <div class="chat-list__sk-lines">
          <AppSkeleton width="60%" height="12px" />
          <AppSkeleton width="85%" height="10px" />
        </div>
      </div>
    </div>

    <div v-else-if="!items.length" class="chat-list__state">
      <ChatEmpty
        :title="empty.title"
        :text="empty.text"
        :illustration="empty.kind === 'none' ? 'conversations' : ''"
        :icon="empty.kind === 'search' ? SearchX : Filter"
        :small="compact || empty.kind !== 'none'"
      >
        <AppButton v-if="empty.kind === 'search' || filtered" variant="outline" @click="clearFilters">Limpar busca e filtros</AppButton>
        <AppButton v-else-if="empty.kind === 'filter' && chat.filters.assigned === 'me'" variant="outline" @click="assigned = 'unassigned'">Ver sem responsável</AppButton>
        <AppButton v-else-if="empty.kind === 'none' && !chat.whatsappConnected" variant="primary" to="/marketing/conexao">Conectar o WhatsApp</AppButton>
      </ChatEmpty>
    </div>

    <div v-else ref="listRef" class="chat-list__items ds-scroll" role="list" @keydown="onKeydown">
      <template v-for="(c, index) in items" :key="c.id">
        <div role="listitem">
          <ChatConversationItem
            :conversation="c"
            :active="c.id === activeId"
            :typing-name="typingName(c.id)"
            :compact="compact"
            :me-id="chat.meId"
            @select="id => { focusIndex = index; emit('select', id) }"
          />
        </div>
        <hr v-if="index === lastPinnedIndex" class="chat-list__divider" aria-hidden="true" />
      </template>
      <div ref="sentinel" class="chat-list__sentinel" aria-hidden="true" />
      <div v-if="chat.list.loadingMore" class="chat-list__more">Carregando mais conversas…</div>
      <div v-else-if="chat.list.error" class="chat-list__more" role="alert">
        {{ chat.list.error }}
        <button type="button" class="chat-list__link" @click="chat.loadMoreConversations()">Tentar de novo</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.chat-list { display: flex; flex-direction: column; min-height: 0; height: 100%; background: var(--ds-surface); }
.chat-list__head { display: flex; flex-direction: column; gap: var(--ds-space-3); padding: var(--ds-space-4) var(--ds-space-4) var(--ds-space-2); }
.is-compact .chat-list__head { padding: var(--ds-space-3) var(--ds-space-3) var(--ds-space-1); gap: var(--ds-space-2); }
.chat-list__search { display: flex; gap: var(--ds-space-2); }
.chat-list__new { flex-shrink: 0; width: var(--ds-control-height); padding: 0; }
.chat-list__tabs :deep(.tab-button) { white-space: nowrap; }
.chat-list__filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: var(--ds-space-2); }
.chat-list__items { flex: 1; min-height: 0; padding: var(--ds-space-1) var(--ds-space-2) var(--ds-space-4); }
.chat-list__divider { margin: var(--ds-space-1) var(--ds-space-3); border: 0; border-top: 1px solid var(--ds-border-subtle); }
.chat-list__sentinel { height: 1px; }
.chat-list__more { padding: var(--ds-space-3); text-align: center; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.chat-list__link { margin-left: var(--ds-space-1); border: 0; background: none; color: var(--azul-principal); font: inherit; font-weight: 600; cursor: pointer; }
.chat-list__state { flex: 1; min-height: 0; overflow-y: auto; }
@media (max-width: 768px) { .chat-list__filters { grid-template-columns: 1fr; } }
.chat-list__skeleton { padding: var(--ds-space-2) var(--ds-space-4); display: flex; flex-direction: column; gap: var(--ds-space-4); }
.chat-list__sk-row { display: flex; align-items: center; gap: var(--ds-space-3); }
.chat-list__sk-lines { flex: 1; display: flex; flex-direction: column; gap: var(--ds-space-2); }
</style>
