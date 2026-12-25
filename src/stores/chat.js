// Estado do chat do WhatsApp: resumo (balão), lista, mensagens, contato e tempo real.
// Contrato: docs/chat-whatsapp.md e api-clinic/docs/chat/ROTAS.md.
import { defineStore } from 'pinia'
import { computed, ref, shallowRef, triggerRef, watch } from 'vue'
import * as api from '@/api/chat'
import { useAuthStore } from '@/stores/auth'
import { connectChatRealtime, disconnectChatRealtime, emitChatTyping } from '@/features/chat/chatRealtime'
import {
  chatErrorMessage, compareConversations, matchesFilters, newClientMessageId, kindFromFile, contactName, previewInfo,
} from '@/features/chat/chatFormat'
import { armChatSound, playChatSound } from '@/features/chat/chatNotify'

const PAGE_SIZE = 30
const MESSAGES_PAGE = 40
const TYPING_MS = 4000
const TYPING_EMIT_MS = 2000
const INCOMING_MS = 6000
const INCOMING_MAX = 3
const FRESH_MESSAGE_MS = 2 * 60 * 1000
// Cache em memória (some ao recarregar a página). Tudo limitado para nunca crescer sem fim.
const LIST_CACHE_MAX = 6 // abas/filtros guardados
const LIST_CACHE_TTL_MS = 10 * 60 * 1000 // depois disso o filtro volta a esperar a rede
const THREADS_CACHE_MAX = 15 // conversas com mensagens guardadas
const INFO_CACHE_MAX = 50 // conversas usadas só nos avisos de mensagem nova

const emptyThread = () => ({ items: [], nextBefore: null, loaded: false, loading: false, loadingOlder: false, error: '', phone: 'idle' })

export const useChatStore = defineStore('chat', () => {
  const auth = useAuthStore()
  const meId = computed(() => auth.user?.id || auth.user?._id || null)

  // --- Resumo e permissões ---
  const summary = ref(null)
  const enabled = ref(false) // false quando o perfil não tem chat.read ou a API não respondeu
  const initialized = ref(false)
  const denied = ref(false) // perfil sem chat.read (403) ou chat desligado (404)
  const permissions = computed(() => new Set(summary.value?.permissions || []))
  const can = perm => permissions.value.has(perm)
  // Modo equipe (responsável, assumir, transferir, finalizar). Desligado: caixa compartilhada, como no WhatsApp Web.
  const teamMode = computed(() => summary.value?.teamMode === true)
  const whatsappConnected = computed(() => summary.value?.whatsapp?.connected !== false)
  const realtimeState = ref('idle') // idle | connected | reconnecting | offline

  // --- Lista ---
  // Mapa por id + ordem. shallowRef: trocamos objetos inteiros, sem reatividade profunda em 30–100 itens.
  const byId = shallowRef(new Map())
  const order = ref([])
  const filters = ref({ assigned: 'all', status: 'active', tagId: '', search: '', unread: false })
  const inFilter = conversation => matchesFilters(conversation, filters.value, meId.value, { teamMode: teamMode.value })
  const list = ref({ loading: false, loadingMore: false, error: '', nextCursor: null, loaded: false })
  let listRequest = 0
  let listAbort = null

  const conversations = computed(() => order.value.map(id => byId.value.get(id)).filter(Boolean))

  // --- Conversa aberta ---
  const activeId = ref(null)
  const active = computed(() => (activeId.value ? byId.value.get(activeId.value) || null : null))
  const threads = shallowRef({}) // { [conversationId]: thread }
  const contacts = shallowRef({}) // { [contactId]: ContactDetail }
  const notes = shallowRef({}) // { [contactId]: { items, loading, error } }
  const typing = ref({}) // { [conversationId]: { name, until } }
  // Avisos animados de mensagem recebida (foto + prévia), mostrados pelo balão em qualquer tela.
  const incoming = ref([]) // [{ key, conversationId, name, photoUrl, text, icon, at }]
  const incomingTimers = new Map()
  const soundOn = ref(typeof localStorage !== 'undefined' ? localStorage.getItem('chat:sound') !== 'off' : true)
  const seenIncoming = new Set()
  const tags = ref([])
  const quickReplies = ref([])
  const tagsLoaded = ref(false)
  const quickRepliesLoaded = ref(false)

  const thread = id => threads.value[id] || emptyThread()
  const setThread = (id, patch) => {
    threads.value = { ...threads.value, [id]: { ...thread(id), ...patch } }
  }

  // --- Helpers de lista ---
  function upsert(conversation, { insert = true } = {}) {
    if (!conversation?.id) return
    const map = byId.value
    const exists = map.has(conversation.id)
    if (!exists && !insert) return
    map.set(conversation.id, conversation)
    if (!exists) order.value = [...order.value, conversation.id]
    resort()
    triggerRef(byId)
  }
  function remove(id) {
    if (!byId.value.has(id)) return
    byId.value.delete(id)
    order.value = order.value.filter(x => x !== id)
    triggerRef(byId)
  }
  function resort() {
    const map = byId.value
    order.value = [...order.value].sort((a, b) => compareConversations(map.get(a), map.get(b)))
  }
  function patchConversation(id, patch) {
    const current = byId.value.get(id)
    if (!current) return
    byId.value.set(id, { ...current, ...patch })
    triggerRef(byId)
  }

  // --- Resumo ---
  let summaryTimer = null
  async function loadSummary() {
    try {
      const { data } = await api.getChatSummary()
      summary.value = data
      enabled.value = (data?.permissions || []).includes('chat.read')
      denied.value = !enabled.value
    } catch (error) {
      if ([403, 404].includes(error?.response?.status)) { enabled.value = false; denied.value = true }
    }
  }
  function refreshSummarySoon() {
    clearTimeout(summaryTimer)
    summaryTimer = setTimeout(loadSummary, 1200)
  }

  // --- Inicialização ---
  async function init() {
    if (initialized.value) return
    initialized.value = true
    armChatSound()
    await loadSummary()
    // Sem resposta do resumo (queda de internet) seguimos: o tempo real recarrega o resumo ao conectar.
    if (denied.value) return
    connectChatRealtime({
      getToken: () => auth.accessToken,
      refresh: () => auth.refreshTokens(),
      onEvent: handleEvent,
      onState: state => { realtimeState.value = state },
      onReconnect: () => {
        loadSummary()
        if (list.value.loaded) loadConversations()
        if (activeId.value) reloadThread(activeId.value)
      },
    })
  }

  // Saiu da conta: fecha o tempo real e limpa conversas, contatos e notas da memória.
  watch(() => auth.isAuthenticated, ok => { if (!ok && initialized.value) teardown() })

  function teardown() {
    disconnectChatRealtime()
    clearTimeout(summaryTimer)
    listAbort?.abort()
    initialized.value = false
    enabled.value = false
    denied.value = false
    summary.value = null
    byId.value = new Map()
    order.value = []
    threads.value = {}
    contacts.value = {}
    notes.value = {}
    typing.value = {}
    listCache.clear()
    threadOrder.length = 0
    infoCache.clear()
    clearTimeout(warmTimer)
    incoming.value = []
    incomingTimers.forEach(clearTimeout)
    incomingTimers.clear()
    seenIncoming.clear()
    activeId.value = null
    list.value = { loading: false, loadingMore: false, error: '', nextCursor: null, loaded: false }
    realtimeState.value = 'idle'
  }

  // --- Lista de conversas ---
  function queryParams(cursor) {
    const f = filters.value
    const params = { limit: PAGE_SIZE, assigned: f.assigned }
    if (f.status && f.status !== 'active') params.status = f.status
    if (f.tagId) params.tagId = f.tagId
    if (f.unread) params.unread = 'true'
    if (f.search.trim()) params.search = f.search.trim()
    if (cursor) params.cursor = cursor
    return params
  }

  // Cache por aba/filtro (stale-while-revalidate): ao voltar para uma aba já vista, a lista aparece na hora
  // e é atualizada em seguida pela rede. Busca por texto nunca é guardada. LRU com limite e validade.
  const listCache = new Map() // chave -> { items, nextCursor, at }
  const cacheKey = f => `${f.assigned}|${f.status}|${f.tagId}|${f.unread ? 1 : ''}`
  const cacheable = f => !f.search.trim()
  function rememberList() {
    const f = filters.value
    if (!cacheable(f) || !list.value.loaded) return
    const key = cacheKey(f)
    listCache.delete(key)
    listCache.set(key, { items: conversations.value.slice(), nextCursor: list.value.nextCursor, at: Date.now() })
    while (listCache.size > LIST_CACHE_MAX) listCache.delete(listCache.keys().next().value)
  }
  function applyCachedList() {
    const f = filters.value
    if (!cacheable(f)) return false
    const hit = listCache.get(cacheKey(f))
    if (!hit) return false
    if (Date.now() - hit.at > LIST_CACHE_TTL_MS) { listCache.delete(cacheKey(f)); return false }
    const map = new Map(hit.items.map(c => [c.id, c]))
    const open = activeId.value && byId.value.get(activeId.value)
    if (open && !map.has(open.id)) map.set(open.id, open)
    byId.value = map
    order.value = hit.items.map(c => c.id)
    list.value = { loading: false, loadingMore: false, error: '', nextCursor: hit.nextCursor, loaded: true }
    return true
  }

  // Aquece as outras abas quando o navegador está ocioso, para o clique em "Sem responsável"/"Todas" ser instantâneo.
  let warmTimer = null
  function warmOtherTabs() {
    clearTimeout(warmTimer)
    const base = { ...filters.value }
    if (!cacheable(base) || base.status !== 'active' || base.tagId || base.unread || !teamMode.value) return
    const pending = ['me', 'unassigned', 'all'].filter(a => a !== base.assigned && !listCache.has(cacheKey({ ...base, assigned: a })))
    const next = () => {
      const assigned = pending.shift()
      if (!assigned || !initialized.value) return
      const f = { ...base, assigned }
      const params = { limit: PAGE_SIZE, assigned }
      api.listConversations(params).then(({ data }) => {
        if (!initialized.value) return
        const key = cacheKey(f)
        listCache.delete(key)
        listCache.set(key, { items: data?.data || [], nextCursor: data?.nextCursor || null, at: Date.now() })
        while (listCache.size > LIST_CACHE_MAX) listCache.delete(listCache.keys().next().value)
      }).catch(() => {}).finally(() => { warmTimer = setTimeout(next, 600) })
    }
    warmTimer = setTimeout(next, 1500)
  }

  async function loadConversations() {
    const request = ++listRequest
    listAbort?.abort()
    listAbort = new AbortController()
    // Com cache, mostra na hora e atualiza em silêncio (sem esqueleto nem erro piscando).
    const cached = applyCachedList()
    if (!cached) list.value = { ...list.value, loading: true, error: '' }
    try {
      const { data } = await api.listConversations(queryParams(), { signal: listAbort.signal })
      if (request !== listRequest) return
      const map = new Map()
      for (const c of data?.data || []) map.set(c.id, c)
      const ids = [...map.keys()]
      // A conversa aberta continua disponível mesmo fora do filtro (ex.: aberta por link).
      const open = activeId.value && byId.value.get(activeId.value)
      if (open && !map.has(open.id)) map.set(open.id, open)
      byId.value = map
      order.value = ids
      // A API já entrega fixadas primeiro; mantemos a ordem dela e só reordenamos em eventos.
      list.value = { loading: false, loadingMore: false, error: '', nextCursor: data?.nextCursor || null, loaded: true }
      rememberList()
      warmOtherTabs()
    } catch (error) {
      if (request !== listRequest) return
      const message = chatErrorMessage(error, 'Não conseguimos carregar as conversas. Tente de novo.')
      if (!message) return
      if (cached) { list.value = { ...list.value, loading: false }; return } // mantém o que já está na tela
      list.value = { ...list.value, loading: false, error: message, loaded: true }
    }
  }

  async function loadMoreConversations() {
    const cursor = list.value.nextCursor
    if (!cursor || list.value.loadingMore || list.value.loading) return
    const request = listRequest
    list.value = { ...list.value, loadingMore: true }
    try {
      const { data } = await api.listConversations(queryParams(cursor))
      if (request !== listRequest) return
      const map = byId.value
      const added = []
      for (const c of data?.data || []) {
        if (!map.has(c.id)) added.push(c.id)
        map.set(c.id, c)
      }
      order.value = [...order.value, ...added]
      triggerRef(byId)
      list.value = { ...list.value, loadingMore: false, nextCursor: data?.nextCursor || null }
      rememberList()
    } catch (error) {
      list.value = { ...list.value, loadingMore: false, error: chatErrorMessage(error, 'Não conseguimos carregar mais conversas. Tente de novo.') }
    }
  }

  function setFilters(patch) {
    filters.value = { ...filters.value, ...patch }
    return loadConversations()
  }

  // Mensagens de conversas já abertas ficam guardadas (abrir de novo é instantâneo), só as últimas
  // THREADS_CACHE_MAX; nunca sai a aberta nem uma com envio em andamento ou falho.
  const threadOrder = []
  function trimThreads(current) {
    const at = threadOrder.indexOf(current)
    if (at >= 0) threadOrder.splice(at, 1)
    threadOrder.push(current)
    while (threadOrder.length > THREADS_CACHE_MAX) {
      const victim = threadOrder.find(id => id !== activeId.value && !threads.value[id]?.items?.some(m => m._local))
      if (!victim) break
      threadOrder.splice(threadOrder.indexOf(victim), 1)
      const next = { ...threads.value }
      delete next[victim]
      threads.value = next
    }
  }

  // --- Abrir conversa ---
  async function open(id) {
    const previous = activeId.value
    activeId.value = id
    if (id) trimThreads(id)
    // A conversa que ficou na lista só por estar aberta sai dela quando outra é aberta ou ao fechar.
    if (previous && previous !== id) {
      const old = byId.value.get(previous)
      if (old && !inFilter(old)) remove(previous)
    }
    if (!id) return
    const conversation = byId.value.get(id)
    if (!conversation) {
      try {
        const { data } = await api.getConversation(id)
        upsert(data)
      } catch (error) {
        setThread(id, { error: chatErrorMessage(error, 'Não conseguimos abrir esta conversa. Ela pode ter sido apagada.'), loaded: true })
        return
      }
    }
    const t = thread(id)
    if (!t.loaded && !t.loading) loadThread(id)
    const contactId = byId.value.get(id)?.contact?.id
    if (contactId) loadContact(contactId)
    markRead(id)
  }

  /** Busca a conversa de novo (ex.: a posse mudou durante uma ação). */
  async function refreshConversation(id) {
    try {
      const { data } = await api.getConversation(id)
      if (data?.id) upsert(data)
      return data
    } catch {
      return null
    }
  }

  // Eventos em tempo real que chegam enquanto a lista de mensagens está sendo buscada: a resposta pode
  // ter sido montada antes deles, então são reaplicados por cima dela (senão a mensagem some até recarregar).
  const loadingBuffer = new Map() // conversationId -> { messages: [], removed: Set }
  async function loadThread(id) {
    loadingBuffer.set(id, { messages: [], removed: new Set() })
    setThread(id, { loading: true, error: '' })
    try {
      const { data } = await api.listMessages(id, { limit: MESSAGES_PAGE })
      const buffered = loadingBuffer.get(id) || { messages: [], removed: new Set() }
      // Mantém mensagens otimistas ainda não confirmadas.
      const pending = thread(id).items.filter(m => m._local)
      const items = mergeMessages(data?.data || [], [...buffered.messages, ...pending]).filter(m => !buffered.removed.has(m.id))
      setThread(id, { items, nextBefore: data?.nextBefore ?? null, loaded: true, loading: false })
    } catch (error) {
      setThread(id, { loading: false, loaded: true, error: chatErrorMessage(error, 'Não conseguimos carregar as mensagens. Tente de novo.') })
    } finally {
      loadingBuffer.delete(id)
    }
  }
  const reloadThread = id => loadThread(id)

  async function loadOlder(id) {
    const t = thread(id)
    if (!t.nextBefore || t.loadingOlder) return false
    setThread(id, { loadingOlder: true })
    try {
      const { data } = await api.listMessages(id, { limit: MESSAGES_PAGE, before: t.nextBefore })
      const current = thread(id)
      setThread(id, { items: mergeMessages(data?.data || [], current.items), nextBefore: data?.nextBefore ?? null, loadingOlder: false })
      return true
    } catch (error) {
      setThread(id, { loadingOlder: false, error: chatErrorMessage(error, 'Não conseguimos carregar as mensagens antigas. Tente de novo.') })
      return false
    }
  }

  // Topo da conversa: o que falta só existe no celular da clínica. Pede uma página, que chega em tempo real.
  // phone: idle (pode pedir) | asking | empty (não veio nada: fim da conversa ou celular sem internet).
  const PHONE_WAIT_MS = 25000
  const PHONE_QUIET_MS = 1500
  const phoneTimers = new Map()
  function phoneState(id, state, wait) {
    clearTimeout(phoneTimers.get(id))
    phoneTimers.delete(id)
    if (threads.value[id]) setThread(id, { phone: state })
    if (wait) phoneTimers.set(id, setTimeout(() => phoneState(id, wait.next), wait.ms))
  }
  async function askPhone(id) {
    const t = thread(id)
    if (!t.loaded || t.nextBefore || t.phone === 'asking' || !t.items.length) return
    phoneState(id, 'asking', { next: 'empty', ms: PHONE_WAIT_MS })
    try {
      const { data } = await api.requestOlderMessages(id)
      if (!data?.requested) phoneState(id, 'empty')
    } catch {
      phoneState(id, 'empty')
    }
  }

  /** Junta listas sem duplicar (por id e clientMessageId) e ordena por seq/horário. */
  function mergeMessages(a, b) {
    const out = new Map()
    for (const m of [...a, ...b]) {
      const key = m.clientMessageId || m.id
      const prev = out.get(key)
      if (prev && !prev._local && m._local) continue // a versão do servidor vence a otimista
      out.set(key, keepNewerStatus(prev, m))
    }
    return [...out.values()].sort(compareMessages)
  }
  // O status só avança (fila < enviada < entregue < lida). Resposta atrasada de um envio ou evento fora de
  // ordem não pode fazer uma mensagem "lida" voltar a "enviada". Falha → reenvio (queued) é permitido.
  const STATUS_RANK = { queued: 0, sent: 1, delivered: 2, read: 3 }
  function keepNewerStatus(prev, next) {
    if (!prev || prev._local || next._local) return next
    const before = STATUS_RANK[prev.status]
    const after = STATUS_RANK[next.status]
    if (before == null || after == null || after >= before) return next
    return { ...next, status: prev.status, deliveredAt: next.deliveredAt || prev.deliveredAt, readAt: next.readAt || prev.readAt }
  }
  // Ordem cronológica pela data de envio; o seq (ordem de chegada) só desempata. Igual à API, para uma
  // mensagem antiga que chega depois (histórico, atraso do provedor) cair no lugar certo.
  function compareMessages(a, b) {
    if (a._local || b._local) {
      if (a._local && b._local) return a._t - b._t
      return a._local ? 1 : -1
    }
    const byDate = new Date(a.sentAt || 0) - new Date(b.sentAt || 0)
    if (byDate) return byDate
    if (a.seq != null && b.seq != null) return a.seq - b.seq
    return 0
  }

  let readTimer = null
  function markRead(id) {
    const c = byId.value.get(id)
    if (!c || !c.unreadCount) return
    clearTimeout(readTimer)
    readTimer = setTimeout(async () => {
      patchConversation(id, { unreadCount: 0 })
      try { await api.markConversationRead(id) } catch { /* a contagem volta no próximo evento */ }
      refreshSummarySoon()
    }, 300)
  }

  // --- Eventos em tempo real ---
  function handleEvent(name, payload) {
    if (name === 'chat:conversation.updated') return onConversationUpdated(payload?.conversation)
    if (name === 'chat:message.created' || name === 'chat:message.updated') return onMessage(payload)
    if (name === 'chat:message.removed') return onMessageRemoved(payload)
    if (name === 'chat:history.synced') return onHistorySynced(payload?.conversationId)
    if (name === 'chat:typing') return onTyping(payload)
  }

  function onConversationUpdated(conversation) {
    if (!conversation?.id) return
    refreshSummarySoon()
    const visible = inFilter(conversation)
    const searching = !!filters.value.search.trim()
    if (conversation.id === activeId.value) {
      // A aberta continua na lista mesmo saindo do filtro, para não sumir debaixo do usuário.
      upsert(conversation)
      if (conversation.unreadCount && isActiveVisible()) markRead(conversation.id)
      return
    }
    if (!visible) return remove(conversation.id)
    upsert(conversation, { insert: list.value.loaded && !searching })
  }

  function isActiveVisible() {
    return typeof document === 'undefined' || document.visibilityState === 'visible'
  }

  function onMessage(payload) {
    const id = payload?.conversationId
    const message = payload?.message
    if (!id || !message) return
    if (payload && message.direction === 'inbound' && !message.id?.startsWith?.('local:')) notifyInbound(id, message)
    loadingBuffer.get(id)?.messages.push(message)
    const t = threads.value[id]
    if (!t?.loaded) return
    const items = [...t.items]
    const index = items.findIndex(m => m.id === message.id || (message.clientMessageId && m.clientMessageId === message.clientMessageId))
    if (index >= 0) {
      // Preserva a prévia local (objectURL) até a mídia do servidor ficar pronta.
      const prev = items[index]
      const next = keepNewerStatus(prev, message)
      items[index] = prev._local && prev._preview && message.media?.status !== 'stored'
        ? { ...next, _preview: prev._preview }
        : next
    } else {
      const older = t.items[0] && !t.items[0]._local && compareMessages(message, t.items[0]) < 0
      // Mais antiga que o trecho aberto: já está guardada e aparece quando a pessoa subir até lá.
      if (older && t.nextBefore) return
      if (older && t.phone !== 'idle') phoneState(id, 'asking', { next: 'idle', ms: PHONE_QUIET_MS })
      items.push(message)
    }
    setThread(id, { items: items.sort(compareMessages) })
    if (message.direction === 'inbound') clearTyping(id)
  }

  // Mensagens antigas entraram de uma vez (pacote de histórico). Só a conversa já carregada busca de novo;
  // vários pacotes seguidos viram uma busca.
  const HISTORY_SETTLE_MS = 400
  const HISTORY_PAGE = 100
  const HISTORY_MAX_PAGES = 5
  const historyTimers = new Map()
  function onHistorySynced(id) {
    const t = threads.value[id]
    if (!t || (!t.loaded && !t.loading)) return
    clearTimeout(historyTimers.get(id))
    historyTimers.set(id, setTimeout(() => {
      historyTimers.delete(id)
      // Ainda abrindo: a primeira página pode ter sido montada antes do pacote.
      if (threads.value[id]?.loading) return onHistorySynced(id)
      syncThread(id)
    }, HISTORY_SETTLE_MS))
  }

  /** Relê do fim até o ponto que a pessoa já tinha aberto, sem tirar da tela o que ela está lendo. */
  async function syncThread(id) {
    const oldest = thread(id).items.find(m => !m._local)
    try {
      let items = []
      let before
      for (let page = 0; page < HISTORY_MAX_PAGES; page += 1) {
        const { data } = await api.listMessages(id, { limit: HISTORY_PAGE, ...(before ? { before } : {}) })
        items = [...(data?.data || []), ...items]
        before = data?.nextBefore ?? null
        if (!before || !oldest || compareMessages(items[0], oldest) <= 0) break
      }
      const current = thread(id)
      // O que chegou enquanto buscava continua. O que ficou antes do trecho relido volta ao subir a conversa.
      const recent = current.items.filter(m => m._local || !items.length || compareMessages(m, items[0]) >= 0)
      const older = items.some(m => oldest && compareMessages(m, oldest) < 0)
      setThread(id, { items: mergeMessages(items, recent), nextBefore: before })
      if ((older || before) && thread(id).phone !== 'idle') phoneState(id, 'idle')
    } catch { /* a conversa continua como estava; o próximo pacote ou a reconexão atualiza */ }
  }

  function onMessageRemoved(payload) {
    loadingBuffer.get(payload?.conversationId)?.removed.add(payload?.messageId)
    const t = threads.value[payload?.conversationId]
    if (!t?.loaded) return
    setThread(payload.conversationId, { items: t.items.filter(m => m.id !== payload.messageId) })
  }

  // --- Mensagem recebida: som e aviso animado quando a pessoa não está olhando aquela conversa ---
  const infoCache = new Map()
  async function conversationInfo(id) {
    const known = byId.value.get(id) || infoCache.get(id)
    if (known) return known
    try {
      const { data } = await api.getConversation(id)
      if (data?.id) {
        infoCache.set(id, data)
        if (infoCache.size > INFO_CACHE_MAX) infoCache.delete(infoCache.keys().next().value)
      }
      return data || null
    } catch {
      return null
    }
  }
  function dismissIncoming(key) {
    clearTimeout(incomingTimers.get(key))
    incomingTimers.delete(key)
    incoming.value = incoming.value.filter(n => n.key !== key)
  }
  function setSound(on) {
    soundOn.value = !!on
    try { localStorage.setItem('chat:sound', on ? 'on' : 'off') } catch { /* sem armazenamento */ }
  }
  async function notifyInbound(id, message) {
    if (!message.id || seenIncoming.has(message.id)) return
    seenIncoming.add(message.id)
    if (seenIncoming.size > 200) seenIncoming.delete(seenIncoming.values().next().value)
    // Mensagem antiga (reenvio de sincronização) não apita.
    if (message.sentAt && Date.now() - new Date(message.sentAt).getTime() > FRESH_MESSAGE_MS) return
    const watching = activeId.value === id && typeof document !== 'undefined' && document.visibilityState === 'visible'
    if (watching) return
    const conversation = await conversationInfo(id)
    if (conversation?.muted) return
    // Conversa de outra pessoa da equipe não incomoda quem não está nela.
    if (teamMode.value && conversation?.assignedTo && conversation.assignedTo.id !== meId.value) return
    if (soundOn.value) playChatSound()
    const info = previewInfo({ type: message.type, preview: message.text || '' })
    const key = `${id}:${message.id}`
    const notice = {
      key, conversationId: id, name: contactName(conversation?.contact), photoUrl: conversation?.contact?.photoUrl || '',
      text: info.text, icon: info.icon, at: Date.now(),
    }
    // Mensagens seguidas da mesma conversa atualizam o mesmo aviso em vez de empilhar.
    const same = incoming.value.find(n => n.conversationId === id)
    if (same) dismissIncoming(same.key)
    incoming.value = [...incoming.value, notice].slice(-INCOMING_MAX)
    incomingTimers.set(key, setTimeout(() => dismissIncoming(key), INCOMING_MS))
  }

  const typingTimers = new Map()
  function onTyping(payload) {
    const id = payload?.conversationId
    // Equipe: { user }. Cliente digitando no WhatsApp (quando o provedor informa a presença): { contact }.
    const user = payload?.user || payload?.contact
    if (!id || !user || user.id === meId.value && payload?.user) return
    const fallback = payload?.contact ? (contactName(byId.value.get(id)?.contact).split(' ')[0]) : 'Alguém'
    typing.value = { ...typing.value, [id]: { name: user.name?.split(' ')[0] || fallback, until: Date.now() + TYPING_MS, contact: !!payload?.contact } }
    clearTimeout(typingTimers.get(id))
    typingTimers.set(id, setTimeout(() => clearTyping(id), TYPING_MS))
  }
  function clearTyping(id) {
    if (!typing.value[id]) return
    const next = { ...typing.value }
    delete next[id]
    typing.value = next
  }

  let lastTypingEmit = 0
  function notifyTyping(id) {
    const now = Date.now()
    if (now - lastTypingEmit < TYPING_EMIT_MS) return
    lastTypingEmit = now
    emitChatTyping(id)
  }

  // --- Envio ---
  function me() {
    return { id: meId.value, name: auth.user?.name || '' }
  }

  function addLocal(id, message) {
    const t = thread(id)
    setThread(id, { items: [...t.items, message].sort(compareMessages) })
  }
  function replaceLocal(id, clientMessageId, next) {
    const t = thread(id)
    const items = t.items.map(m => (m.clientMessageId === clientMessageId ? keepNewerStatus(m, next) : m))
    setThread(id, { items: items.sort(compareMessages) })
  }

  async function sendText(id, text, replyTo = null, existingId = null) {
    const clientMessageId = existingId || newClientMessageId()
    const local = {
      id: `local:${clientMessageId}`, clientMessageId, _local: true, _t: Date.now(), conversationId: id,
      direction: 'outbound', source: 'crm', type: 'text', text, status: 'queued', sentAt: new Date().toISOString(),
      sentBy: me(), replyTo: replyTo ? { id: replyTo.id, type: replyTo.type, preview: replyTo.text || '', direction: replyTo.direction } : null,
      reactions: [], media: null,
    }
    if (existingId) replaceLocal(id, clientMessageId, local)
    else addLocal(id, local)
    try {
      const { data } = await api.sendTextMessage(id, { text, clientMessageId, ...(replyTo?.id ? { replyToId: replyTo.id } : {}) })
      replaceLocal(id, clientMessageId, { ...data })
      claimIfUnassigned(id)
      return { ok: true }
    } catch (error) {
      const message = chatErrorMessage(error, 'A mensagem não foi enviada. Tente de novo.')
      replaceLocal(id, clientMessageId, { ...local, status: 'failed', errorMessage: message, _retry: { kind: 'text', text, replyTo } })
      return { ok: false, error }
    }
  }

  // Botões ou lista. O texto das ações fica só no servidor; a mensagem local mostra apenas os rótulos.
  async function sendInteractive(id, payload, existingId = null) {
    const clientMessageId = existingId || newClientMessageId()
    const local = {
      id: `local:${clientMessageId}`, clientMessageId, _local: true, _t: Date.now(), conversationId: id,
      direction: 'outbound', source: 'crm', type: 'interactive', text: payload.body, status: 'queued', sentAt: new Date().toISOString(),
      sentBy: me(), replyTo: null, reactions: [], media: null,
      interactive: {
        kind: payload.kind, title: payload.title, footer: payload.footer || null, buttonText: payload.buttonText || null,
        options: payload.options.map(o => ({ label: o.label, description: o.description || null, kind: o.kind || 'reply', url: o.url || null, phone: o.phone || null, action: o.action?.type || 'none' })),
      },
    }
    if (existingId) replaceLocal(id, clientMessageId, local)
    else addLocal(id, local)
    try {
      const { data } = await api.sendInteractiveMessage(id, { ...payload, clientMessageId })
      replaceLocal(id, clientMessageId, { ...data })
      claimIfUnassigned(id)
      return { ok: true }
    } catch (error) {
      const message = chatErrorMessage(error, 'Os botões não foram enviados. Tente de novo.')
      replaceLocal(id, clientMessageId, { ...local, status: 'failed', errorMessage: message, _retry: { kind: 'interactive', payload } })
      return { ok: false, error }
    }
  }

  /**
   * Imagem seguida dos botões. O WhatsApp da clínica não junta os dois na mesma mensagem, então os botões
   * só saem depois que a imagem foi enviada (ou após `waitMs`), para não chegarem na ordem trocada.
   * Imagem recusada: nada de botões, ela fica na conversa com o motivo.
   */
  async function sendInteractiveWithImage(id, payload, file, waitMs = 20_000) {
    if (!file) return sendInteractive(id, payload)
    const sent = await sendMedia(id, { file })
    if (!sent.ok) return sent
    const until = Date.now() + waitMs
    while (Date.now() < until) {
      const image = thread(id).items.find(m => m.clientMessageId === sent.clientMessageId)
      if (!image || image.status !== 'queued') break
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    return sendInteractive(id, payload)
  }

  async function sendMedia(id, { file, caption = '', kind = 'auto', durationSec = null, replyTo = null, existingId = null, onProgress }) {
    const clientMessageId = existingId || newClientMessageId()
    const previewUrl = URL.createObjectURL(file)
    const type = kind === 'voice' ? 'voice' : kind === 'sticker' ? 'sticker' : kindFromFile(file)
    const local = {
      id: `local:${clientMessageId}`, clientMessageId, _local: true, _t: Date.now(), conversationId: id,
      direction: 'outbound', source: 'crm', type, text: caption, status: 'queued', sentAt: new Date().toISOString(),
      sentBy: me(), replyTo: null, reactions: [], _preview: previewUrl, _progress: 0,
      media: { status: 'pending', mimeType: file.type, sizeBytes: file.size, durationSec, fileName: file.name, thumbnailUrl: null },
    }
    if (existingId) replaceLocal(id, clientMessageId, local)
    else addLocal(id, local)
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    form.append('clientMessageId', clientMessageId)
    if (caption) form.append('caption', caption)
    if (durationSec) form.append('durationSec', String(Math.round(durationSec)))
    if (replyTo?.id) form.append('replyToId', replyTo.id)
    try {
      const { data } = await api.sendMediaMessage(id, form, e => {
        if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100))
      })
      replaceLocal(id, clientMessageId, { ...data, _preview: previewUrl })
      claimIfUnassigned(id)
      return { ok: true, clientMessageId }
    } catch (error) {
      const message = chatErrorMessage(error, 'O arquivo não foi enviado. Tente de novo.')
      replaceLocal(id, clientMessageId, {
        ...local, status: 'failed', errorMessage: message,
        _retry: { kind: 'media', file, caption, mediaKind: kind, durationSec, replyTo },
      })
      return { ok: false, error }
    }
  }

  async function retry(id, message) {
    if (message._retry?.kind === 'interactive') return sendInteractive(id, message._retry.payload, message.clientMessageId)
    if (message._retry?.kind === 'text') return sendText(id, message._retry.text, message._retry.replyTo, message.clientMessageId)
    if (message._retry?.kind === 'media') {
      const r = message._retry
      return sendMedia(id, { file: r.file, caption: r.caption, kind: r.mediaKind, durationSec: r.durationSec, replyTo: r.replyTo, existingId: message.clientMessageId })
    }
    try {
      const { data } = await api.retryMessage(message.id)
      if (data?.id) onMessage({ conversationId: id, message: data })
      return { ok: true }
    } catch (error) {
      return { ok: false, error }
    }
  }

  // Enviar numa conversa sem responsável já a assume na API: reflete na hora.
  function claimIfUnassigned(id) {
    const c = byId.value.get(id)
    if (teamMode.value && c && !c.assignedTo && can('chat.assign')) patchConversation(id, { assignedTo: me() })
  }

  // --- Ações da conversa ---
  async function runConversationAction(id, action) {
    const calls = {
      assume: () => api.assumeConversation(id),
      release: () => api.releaseConversation(id),
      resolve: () => api.resolveConversation(id),
      reopen: () => api.reopenConversation(id),
    }
    const { data } = await calls[action]()
    if (data?.id) upsert(data)
    refreshSummarySoon()
    return data
  }
  async function transfer(id, userId) {
    const { data } = await api.transferConversation(id, userId)
    if (data?.id) upsert(data)
    refreshSummarySoon()
    return data
  }
  async function updateFlags(id, patch) {
    const previous = byId.value.get(id)
    patchConversation(id, patch)
    resort()
    try {
      const { data } = await api.updateConversation(id, patch)
      if (data?.id) upsert(data)
      return data
    } catch (error) {
      if (previous) upsert(previous)
      throw error
    }
  }
  async function startConversation(payload) {
    const { data } = await api.createConversation(payload)
    upsert(data)
    refreshSummarySoon()
    return data
  }

  // --- Contato ---
  async function loadContact(contactId, { force = false } = {}) {
    if (!force && contacts.value[contactId]?._loaded) return contacts.value[contactId]
    contacts.value = { ...contacts.value, [contactId]: { ...(contacts.value[contactId] || {}), _loading: true, _error: '' } }
    try {
      const { data } = await api.getContact(contactId)
      contacts.value = { ...contacts.value, [contactId]: { ...data, _loaded: true, _loading: false, _error: '' } }
      return data
    } catch (error) {
      contacts.value = { ...contacts.value, [contactId]: { ...(contacts.value[contactId] || {}), _loading: false, _error: chatErrorMessage(error, 'Não conseguimos carregar os dados deste contato. Tente de novo.') } }
      return null
    }
  }
  function applyContact(contact) {
    if (!contact?.id) return
    contacts.value = { ...contacts.value, [contact.id]: { ...(contacts.value[contact.id] || {}), ...contact, _loaded: true } }
    // Reflete nome, tags e paciente nos itens da lista.
    let changed = false
    for (const [cid, c] of byId.value) {
      if (c.contact?.id === contact.id) {
        byId.value.set(cid, { ...c, contact: { ...c.contact, ...pickContact(contact) } })
        changed = true
      }
    }
    if (changed) triggerRef(byId)
  }
  const pickContact = c => {
    const out = {}
    for (const k of ['name', 'pushName', 'phone', 'phoneFormatted', 'photoUrl', 'patient', 'tags', 'blocked']) if (k in c) out[k] = c[k]
    return out
  }
  async function updateContact(contactId, patch) {
    const { data } = await api.updateContact(contactId, patch)
    applyContact(data?.id ? data : { id: contactId, ...patch, ...(patch.displayName ? { name: patch.displayName } : {}) })
    return data
  }
  async function linkPatient(contactId, patientId) {
    await api.linkContactPatient(contactId, patientId)
    return loadContact(contactId, { force: true }).then(c => { if (c) applyContact(c); return c })
  }
  async function unlinkPatient(contactId) {
    await api.unlinkContactPatient(contactId)
    return loadContact(contactId, { force: true }).then(c => { if (c) applyContact(c); return c })
  }
  async function setTags(contactId, tagIds) {
    const { data } = await api.setContactTags(contactId, tagIds)
    const nextTags = data?.tags || tags.value.filter(t => tagIds.includes(t.id)).map(({ id, name, colorKey }) => ({ id, name, colorKey }))
    applyContact({ id: contactId, tags: nextTags })
  }

  async function loadNotes(contactId) {
    notes.value = { ...notes.value, [contactId]: { items: notes.value[contactId]?.items || [], loading: true, error: '' } }
    try {
      const { data } = await api.listContactNotes(contactId)
      notes.value = { ...notes.value, [contactId]: { items: data?.data || [], loading: false, error: '' } }
    } catch (error) {
      notes.value = { ...notes.value, [contactId]: { items: [], loading: false, error: chatErrorMessage(error, 'Não conseguimos carregar as notas. Tente de novo.') } }
    }
  }
  async function addNote(contactId, text) {
    const { data } = await api.createContactNote(contactId, text)
    const current = notes.value[contactId]?.items || []
    notes.value = { ...notes.value, [contactId]: { items: [data, ...current], loading: false, error: '' } }
  }
  async function removeNote(contactId, noteId) {
    await api.deleteContactNote(contactId, noteId)
    const current = notes.value[contactId]?.items || []
    notes.value = { ...notes.value, [contactId]: { items: current.filter(n => n.id !== noteId), loading: false, error: '' } }
  }

  // --- Tags e respostas rápidas (carregadas sob demanda, uma vez) ---
  async function loadTags(force = false) {
    if (tagsLoaded.value && !force) return tags.value
    const { data } = await api.listTags()
    tags.value = data?.data || []
    tagsLoaded.value = true
    return tags.value
  }
  async function saveTag(tag) {
    const { data } = tag.id ? await api.updateTag(tag.id, { name: tag.name, colorKey: tag.colorKey }) : await api.createTag({ name: tag.name, colorKey: tag.colorKey })
    await loadTags(true)
    return data
  }
  async function removeTag(id) {
    await api.deleteTag(id)
    tags.value = tags.value.filter(t => t.id !== id)
    for (const [cid, c] of byId.value) {
      if (c.contact?.tags?.some(t => t.id === id)) byId.value.set(cid, { ...c, contact: { ...c.contact, tags: c.contact.tags.filter(t => t.id !== id) } })
    }
    triggerRef(byId)
  }
  async function loadQuickReplies(force = false) {
    if (quickRepliesLoaded.value && !force) return quickReplies.value
    const { data } = await api.listQuickReplies()
    quickReplies.value = data?.data || []
    quickRepliesLoaded.value = true
    return quickReplies.value
  }
  async function saveQuickReply(reply) {
    const payload = { shortcut: reply.shortcut, title: reply.title, text: reply.text }
    const { data } = reply.id ? await api.updateQuickReply(reply.id, payload) : await api.createQuickReply(payload)
    await loadQuickReplies(true)
    return data
  }
  async function removeQuickReply(id) {
    await api.deleteQuickReply(id)
    quickReplies.value = quickReplies.value.filter(r => r.id !== id)
  }

  const unreadBadge = computed(() => summary.value?.unreadMessages || 0)

  return {
    // estado
    summary, enabled, denied, initialized, permissions, teamMode, whatsappConnected, realtimeState, filters, list, conversations,
    activeId, active, threads, contacts, notes, typing, incoming, soundOn, tags, quickReplies, unreadBadge, meId,
    // leitura
    can, thread,
    // ciclo
    init, teardown, loadSummary,
    // lista
    loadConversations, loadMoreConversations, setFilters,
    // avisos
    dismissIncoming, setSound,
    // conversa
    open, refreshConversation, loadThread, loadOlder, askPhone, markRead, notifyTyping, sendText, sendInteractive, sendInteractiveWithImage, sendMedia, retry,
    runConversationAction, transfer, updateFlags, startConversation,
    // contato
    loadContact, updateContact, linkPatient, unlinkPatient, setTags, loadNotes, addNote, removeNote,
    // catálogo
    loadTags, saveTag, removeTag, loadQuickReplies, saveQuickReply, removeQuickReply,
    // testes
    handleEvent, mergeMessages,
  }
})
