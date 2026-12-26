<script setup>
// Bloco das conversas: lupa que abre no lugar, um Filtrar só, lista com teclado (↑/↓/Enter) e rolagem infinita.
// Usado na tela Marketing → Chat e, compacto, no balão flutuante.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import StateNote from '@/features/marketing/components/StateNote.vue'
import ChatConversationItem from './ChatConversationItem.vue'
import ChatEmpty from './ChatEmpty.vue'
import { tagStyle } from '../chatFormat'
import { useChatStore } from '@/stores/chat'
import { usePermissions } from '@/composables/usePermissions'

const props = defineProps({
  compact: { type: Boolean, default: false },
  activeId: { type: String, default: null },
})
const emit = defineEmits(['select'])
const chat = useChatStore()
const { can } = usePermissions()
const canConnect = computed(() => can('marketing.conexao'))

const search = ref(chat.filters.search)
let searchTimer = null
watch(search, value => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => chat.setFilters({ search: value }), 300)
})

const counted = (label, n) => (n ? `${label} (${n > 99 ? '99+' : n})` : label)
// Quem atende: só no modo equipe.
const owners = computed(() => (chat.teamMode ? [
  { value: 'all', label: 'Todas' },
  { value: 'me', label: counted('Minhas', chat.summary?.mine) },
  { value: 'unassigned', label: counted('Sem responsável', chat.summary?.unassigned) },
] : []))
const owner = computed({ get: () => chat.filters.assigned, set: value => chat.setFilters({ assigned: value }) })
// Situação: "Não lidas" é um filtro à parte na API, mas para quem usa é uma escolha como as outras.
const statuses = computed(() => [
  { value: 'active', label: chat.teamMode ? 'Em aberto' : 'Todas' },
  { value: 'unread', label: counted('Não lidas', chat.summary?.unreadConversations) },
  ...(chat.teamMode ? [{ value: 'open', label: 'Abertas' }, { value: 'pending', label: 'Pendentes' }, { value: 'resolved', label: 'Finalizadas' }] : []),
  { value: 'archived', label: 'Arquivadas' },
  ...(chat.teamMode ? [{ value: 'all', label: 'Qualquer uma' }] : []),
])
const status = computed({
  get: () => (chat.filters.unread ? 'unread' : chat.filters.status),
  set: value => chat.setFilters(value === 'unread' ? { status: 'active', unread: true } : { status: value, unread: false }),
})
const tagOptions = computed(() => chat.tags.map(t => ({ value: t.id, label: t.name, color: tagStyle(t.colorKey).color })))
// A API filtra por uma tag de cada vez: escolher outra troca.
const tagIds = computed({
  get: () => (chat.filters.tagId ? [chat.filters.tagId] : []),
  set: ids => chat.setFilters({ tagId: ids.find(id => id !== chat.filters.tagId) || '' }),
})
const filtered = computed(() => !!(chat.filters.tagId || status.value !== 'active'))
const filterCount = computed(() => [chat.filters.tagId, status.value !== 'active', chat.filters.assigned !== 'all'].filter(Boolean).length)
// O título diz o que está na lista.
const title = computed(() => {
  const plain = label => label?.replace(/ \(.+\)$/, '')
  const names = [
    status.value !== 'active' && plain(statuses.value.find(({ value }) => value === status.value)?.label),
    chat.filters.assigned !== 'all' && plain(owners.value.find(({ value }) => value === chat.filters.assigned)?.label),
    chat.filters.tagId && chat.tags.find(({ id }) => id === chat.filters.tagId)?.name,
  ].filter(Boolean)
  return names.join(' · ') || 'Conversas'
})

const items = computed(() => chat.conversations)
// Fixadas em cima, com nome de grupo só quando existe alguma.
const pinnedCount = computed(() => items.value.filter(c => c.pinned).length)
const groupBefore = index => {
  if (!pinnedCount.value) return ''
  if (index === 0) return 'Fixadas'
  return index === pinnedCount.value ? 'Recentes' : ''
}

// --- Estados vazios ---
const empty = computed(() => {
  if (chat.filters.search.trim()) {
    return { kind: 'search', title: 'Nenhuma conversa encontrada', text: `Não achamos “${chat.filters.search.trim()}”. Busque por nome, celular ou os 4 últimos dígitos.` }
  }
  if (!chat.teamMode && chat.filters.unread) return { kind: 'filter', title: 'Tudo lido', text: 'Nenhuma conversa com mensagem para ler.' }
  if (!chat.teamMode && chat.filters.status === 'archived') return { kind: 'filter', title: 'Nenhuma conversa arquivada', text: 'As conversas que você arquivar ficam guardadas aqui.' }
  if (filtered.value || chat.filters.assigned !== 'all') {
    const byTab = {
      me: 'Você não está atendendo nenhuma conversa agora. Veja as que estão sem responsável.',
      unassigned: 'Todas as conversas já têm alguém atendendo.',
      all: 'Nenhuma conversa combina com os filtros escolhidos.',
    }
    return { kind: 'filter', title: 'Nada por aqui', text: filtered.value ? 'Nenhuma conversa combina com os filtros escolhidos.' : byTab[chat.filters.assigned] }
  }
  if (!chat.whatsappConnected) {
    return {
      kind: 'disconnected',
      title: 'Conecte o WhatsApp da clínica',
      text: canConnect.value ? 'Leia o QR code com o celular da clínica para ver e responder as conversas por aqui.' : 'Peça ao gerente da clínica para conectar. Depois disso, as conversas aparecem aqui.',
    }
  }
  return { kind: 'none', title: 'Nenhuma conversa ainda', text: 'Quando um paciente mandar mensagem para o WhatsApp da clínica, ela aparece aqui.' }
})

const NO_FILTER = { assigned: 'all', tagId: '', status: 'active', unread: false }
function clearFilters() {
  search.value = ''
  clearTimeout(searchTimer)
  chat.setFilters({ search: '', ...NO_FILTER })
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
  chat.loadTags().catch(() => {})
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
// Desconectado e sem conversa: nada para buscar nem filtrar, só o convite para conectar.
const nothingToFilter = computed(() => chat.list.loaded && !items.value.length && !chat.list.error && empty.value.kind === 'disconnected')
const showSkeleton = computed(() => chat.list.loading && !items.value.length)
</script>

<template>
  <section class="chat-list" :class="{ 'is-compact': compact }" aria-label="Conversas">
    <div v-if="!nothingToFilter" class="chat-list__head">
      <h2>{{ title }}</h2>
      <PatientSearch v-model="search" title="Buscar conversa" label="Buscar conversas por nome, celular ou 4 últimos dígitos" placeholder="Nome ou celular" />
      <GalleryFilter
        v-model:tags="tagIds" v-model:category="owner" v-model:type="status"
        label="Filtrar conversas" category-label="Quem atende" type-label="Mostrar" align="start" no-period
        :tag-options="tagOptions" :category-options="owners" :type-options="statuses" :count="filterCount" @clear="chat.setFilters(NO_FILTER)"
      />
    </div>

    <div class="chat-list__card">
      <div v-if="!compact && !chat.whatsappConnected && items.length" class="chat-list__connect" role="status">
        <span>Mensagens novas não estão chegando.</span>
        <AppButton v-if="canConnect" variant="outline" size="sm" to="/marketing/conexao">Conectar o WhatsApp</AppButton>
      </div>

      <StateNote v-if="chat.list.error && !items.length" role="alert" title="Não carregou" :text="chat.list.error">
        <AppButton size="sm" variant="outline" @click="chat.loadConversations()">Tentar de novo</AppButton>
      </StateNote>

      <div v-else-if="showSkeleton" class="chat-list__waiting" aria-busy="true" aria-label="Carregando conversas">
        <div v-for="n in 9" :key="n">
          <AppSkeleton width="44px" height="44px" border-radius="50%" />
          <span><AppSkeleton :width="n % 2 ? '45%' : '60%'" height="14px" /><AppSkeleton :width="n % 3 ? '80%' : '65%'" height="12px" /></span>
        </div>
      </div>

      <template v-else-if="!items.length">
        <ChatEmpty v-if="['none', 'disconnected'].includes(empty.kind)" :title="empty.title" :text="empty.text" illustration="conversations" small>
          <AppButton v-if="empty.kind === 'disconnected' && canConnect" size="sm" variant="primary" to="/marketing/conexao">Conectar o WhatsApp</AppButton>
        </ChatEmpty>
        <StateNote v-else :title="empty.title" :text="empty.text">
          <AppButton v-if="empty.kind === 'search' || filtered" size="sm" variant="outline" @click="clearFilters">{{ empty.kind === 'search' && !filterCount ? 'Limpar busca' : 'Limpar filtros' }}</AppButton>
          <AppButton v-else-if="chat.filters.assigned === 'me'" size="sm" variant="outline" @click="owner = 'unassigned'">Ver sem responsável</AppButton>
        </StateNote>
      </template>

      <div v-else ref="listRef" class="chat-list__items ds-scroll" role="list" @keydown="onKeydown">
        <template v-for="(c, index) in items" :key="c.id">
          <h3 v-if="groupBefore(index)">{{ groupBefore(index) }}</h3>
          <div class="chat-list__row" role="listitem">
            <ChatConversationItem
              :conversation="c"
              :active="c.id === activeId"
              :typing-name="typingName(c.id)"
              :compact="compact"
              :me-id="chat.meId"
              :team-mode="chat.teamMode"
              @select="id => { focusIndex = index; emit('select', id) }"
            />
          </div>
        </template>
        <div ref="sentinel" class="chat-list__sentinel" aria-hidden="true" />
        <div v-if="chat.list.loadingMore" class="chat-list__more">Carregando mais conversas…</div>
        <div v-else-if="chat.list.error" class="chat-list__more" role="alert">
          {{ chat.list.error }}
          <button type="button" @click="chat.loadMoreConversations()">Tentar de novo</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.chat-list { display: flex; flex-direction: column; min-height: 0; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); font-family: var(--fonte-principal); color: var(--ds-text); }
.chat-list.is-compact { background: none; }
.chat-list__head { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); height: 48px; padding: 0 0 var(--ds-space-2) var(--ds-space-2); }
.chat-list__head h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-base); font-weight: 600; }
/* A busca aberta fica com a linha: o título sai. */
.chat-list__head > .search { flex: 1; width: auto; min-width: 0; }
.chat-list__head:has(> .search) { padding-left: 0; }
.chat-list__head:has(> .search) h2 { display: none; }
.chat-list__card { display: flex; flex: 1; flex-direction: column; min-height: 0; overflow: hidden; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.chat-list__connect { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-2) var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); border-bottom: 1px solid var(--ds-warning-border); background: var(--ds-warning-bg); font-size: var(--ds-font-sm); color: var(--ds-warning-text); }
.chat-list__items { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
h3 { position: sticky; z-index: 1; top: 0; margin: 0; padding: 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
.chat-list__row { scroll-margin-top: 28px; }
.chat-list__row + .chat-list__row { border-top: 1px solid var(--ds-border); }
.chat-list__sentinel { height: 1px; }
.chat-list__more { padding: var(--ds-space-3); font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
.chat-list__more button { min-height: 32px; border: 0; background: none; font: inherit; font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.chat-list__waiting { overflow: hidden; }
.chat-list__waiting > div { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 68px; padding: 10px var(--ds-space-4); }
.chat-list__waiting > div + div { border-top: 1px solid var(--ds-border); }
.chat-list__waiting span { display: grid; flex: 1; gap: 8px; }
/* Celular: sem moldura, de ponta a ponta. A folga do fim deixa a última conversa subir acima da barra de vidro. */
@media (max-width: 768px) {
  .chat-list:not(.is-compact) { padding: 0; border-radius: 0; background: none; }
  .chat-list:not(.is-compact) .chat-list__head { height: 52px; padding: 0 var(--ds-space-4) var(--ds-space-2); }
  .chat-list:not(.is-compact) .chat-list__card { border-width: 1px 0 0; border-radius: 0; }
  .chat-list:not(.is-compact) .chat-list__items { padding-bottom: calc(var(--lia-toolbar-offset, 5rem) + var(--ds-space-2)); }
}
</style>
