// Store do chat: lista, envio otimista com clientMessageId, falha com Reenviar e eventos em tempo real.
// Documentação: docs/chat-whatsapp.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/services/firebase', () => ({ messaging: null, getToken: vi.fn(), onMessage: vi.fn() }))
vi.mock('@/features/chat/chatRealtime', () => ({
  connectChatRealtime: vi.fn(), disconnectChatRealtime: vi.fn(), emitChatTyping: vi.fn(),
}))
vi.mock('@/features/chat/chatNotify', () => ({ armChatSound: vi.fn(), playChatSound: vi.fn() }))
vi.mock('@/api/chat', () => ({
  getChatSummary: vi.fn().mockResolvedValue({ data: { unreadMessages: 3, mine: 1, unassigned: 2, whatsapp: { connected: true }, permissions: ['chat.read', 'chat.send', 'chat.assign'] } }),
  listConversations: vi.fn(),
  getConversation: vi.fn(),
  listMessages: vi.fn(),
  requestOlderMessages: vi.fn(),
  sendTextMessage: vi.fn(),
  markConversationRead: vi.fn().mockResolvedValue({}),
  getContact: vi.fn().mockResolvedValue({ data: { id: 'k1', name: 'Maria' } }),
  retryMessage: vi.fn(),
  sendMediaMessage: vi.fn(),
  sendInteractiveMessage: vi.fn(),
}))

const api = await import('@/api/chat')
const realtime = await import('@/features/chat/chatRealtime')
const notify = await import('@/features/chat/chatNotify')
const { useChatStore } = await import('@/stores/chat')
const { useAuthStore } = await import('@/stores/auth')

const conv = (id, extra = {}) => ({
  id, status: 'open', pinned: false, unreadCount: 0, lastMessageAt: '2026-12-08T10:00:00Z',
  assignedTo: { id: 'me', name: 'Ana' }, contact: { id: `k-${id}`, name: `Contato ${id}`, tags: [] }, ...extra,
})

let chat
// Modo equipe: responsável por conversa e aba "Minhas".
function teamInbox() {
  chat.summary = { teamMode: true }
  chat.filters = { ...chat.filters, assigned: 'me' }
}
beforeEach(() => {
  setActivePinia(createPinia())
  const auth = useAuthStore()
  auth.user = { id: 'me', name: 'Ana Souza' }
  chat = useChatStore()
  vi.clearAllMocks()
})

describe('chat store', () => {
  it('liga o tempo real só com permissão de leitura', async () => {
    await chat.init()
    expect(chat.enabled).toBe(true)
    expect(realtime.connectChatRealtime).toHaveBeenCalledTimes(1)
    expect(chat.unreadBadge).toBe(3)
  })

  it('não conecta quando o perfil não tem acesso ao chat', async () => {
    api.getChatSummary.mockRejectedValueOnce({ response: { status: 403, data: { message: 'Sem acesso.' } } })
    await chat.init()
    expect(chat.denied).toBe(true)
    expect(realtime.connectChatRealtime).not.toHaveBeenCalled()
  })

  it('ao sair da conta fecha o tempo real e apaga as conversas da memória', async () => {
    const auth = useAuthStore()
    auth.accessToken = 'token'
    await chat.init()
    chat.handleEvent('chat:conversation.updated', { conversation: conv('c1') })
    auth.accessToken = null
    auth.user = null
    await vi.waitFor(() => expect(realtime.disconnectChatRealtime).toHaveBeenCalled())
    expect(chat.enabled).toBe(false)
    expect(chat.summary).toBe(null)
  })

  it('carrega a lista com os filtros e pagina sem duplicar', async () => {
    teamInbox()
    api.listConversations
      .mockResolvedValueOnce({ data: { data: [conv('a'), conv('b')], nextCursor: 'n1' } })
      .mockResolvedValueOnce({ data: { data: [conv('b'), conv('c')], nextCursor: null } })
    await chat.loadConversations()
    expect(api.listConversations.mock.calls[0][0]).toMatchObject({ assigned: 'me', limit: 30 })
    await chat.loadMoreConversations()
    expect(chat.conversations.map(c => c.id)).toEqual(['a', 'b', 'c'])
  })

  it('troca a mensagem otimista pela confirmada (mesmo clientMessageId)', async () => {
    api.listConversations.mockResolvedValueOnce({ data: { data: [conv('a')], nextCursor: null } })
    api.listMessages.mockResolvedValueOnce({ data: { data: [], nextBefore: null } })
    await chat.loadConversations()
    await chat.open('a')
    await vi.waitFor(() => expect(chat.thread('a').loaded).toBe(true))

    let resolveSend
    api.sendTextMessage.mockReturnValueOnce(new Promise(r => { resolveSend = r }))
    const sending = chat.sendText('a', 'Olá')
    const local = chat.thread('a').items[0]
    expect(local).toMatchObject({ _local: true, status: 'queued', text: 'Olá' })

    // O evento pode chegar antes da resposta do POST: não duplica.
    chat.handleEvent('chat:message.created', { conversationId: 'a', message: { id: 'm1', seq: 1, clientMessageId: local.clientMessageId, direction: 'outbound', status: 'sent', text: 'Olá', sentAt: '2026-12-08T10:01:00Z' } })
    resolveSend({ data: { id: 'm1', seq: 1, clientMessageId: local.clientMessageId, direction: 'outbound', status: 'queued', text: 'Olá' } })
    await sending
    expect(chat.thread('a').items).toHaveLength(1)
    expect(chat.thread('a').items[0].id).toBe('m1')
  })

  it('mostra a falha na própria mensagem e reenvia com o mesmo clientMessageId', async () => {
    api.listMessages.mockResolvedValueOnce({ data: { data: [], nextBefore: null } })
    api.getConversation.mockResolvedValueOnce({ data: conv('a') })
    await chat.open('a')
    await vi.waitFor(() => expect(chat.thread('a').loaded).toBe(true))
    api.sendTextMessage.mockRejectedValueOnce({ response: { status: 409, data: { message: 'O WhatsApp da clínica está desconectado.' } } })
    await chat.sendText('a', 'Oi')
    const failed = chat.thread('a').items[0]
    expect(failed.status).toBe('failed')
    expect(failed.errorMessage).toBe('O WhatsApp da clínica está desconectado.')

    api.sendTextMessage.mockResolvedValueOnce({ data: { id: 'm9', clientMessageId: failed.clientMessageId, direction: 'outbound', status: 'queued', text: 'Oi' } })
    await chat.retry('a', failed)
    expect(api.sendTextMessage.mock.calls[1][1].clientMessageId).toBe(failed.clientMessageId)
    expect(chat.thread('a').items).toHaveLength(1)
    expect(chat.thread('a').items[0].id).toBe('m9')
  })

  it('tira da lista a conversa que saiu do filtro e mantém a aberta', async () => {
    teamInbox()
    api.listConversations.mockResolvedValueOnce({ data: { data: [conv('a'), conv('b')], nextCursor: null } })
    await chat.loadConversations()
    chat.handleEvent('chat:conversation.updated', { conversation: conv('a', { assignedTo: { id: 'other', name: 'Bia' } }) })
    expect(chat.conversations.map(c => c.id)).toEqual(['b'])
    chat.activeId = 'b'
    chat.handleEvent('chat:conversation.updated', { conversation: conv('b', { assignedTo: { id: 'other', name: 'Bia' } }) })
    expect(chat.conversations.map(c => c.id)).toEqual(['b'])
    // Ao fechar, a que só estava na lista por estar aberta sai dela.
    await chat.open(null)
    expect(chat.conversations.map(c => c.id)).toEqual([])
  })

  it('ignora o próprio "digitando" e mostra o de outra pessoa', () => {
    chat.handleEvent('chat:typing', { conversationId: 'a', user: { id: 'me', name: 'Ana' } })
    expect(chat.typing.a).toBeUndefined()
    chat.handleEvent('chat:typing', { conversationId: 'a', user: { id: 'u2', name: 'Bia Lima' } })
    expect(chat.typing.a.name).toBe('Bia')
  })

  it('mostra o "digitando" do cliente quando o provedor informa a presença', () => {
    chat.handleEvent('chat:typing', { conversationId: 'a', contact: { name: 'Maria Souza' } })
    expect(chat.typing.a).toMatchObject({ name: 'Maria', contact: true })
  })

  it('avisa e toca som ao receber mensagem fora da conversa aberta, com foto e prévia', async () => {
    api.getConversation.mockResolvedValueOnce({ data: conv('a', { contact: { id: 'k', name: 'Maria', photoUrl: 'https://x/f.webp' } }) })
    const message = { id: 'm1', direction: 'inbound', type: 'text', text: 'Posso remarcar?', sentAt: new Date().toISOString() }
    chat.handleEvent('chat:message.created', { conversationId: 'a', message })
    await vi.waitFor(() => expect(chat.incoming).toHaveLength(1))
    expect(chat.incoming[0]).toMatchObject({ name: 'Maria', photoUrl: 'https://x/f.webp', text: 'Posso remarcar?' })
    expect(notify.playChatSound).toHaveBeenCalledTimes(1)
    // A mesma mensagem não avisa duas vezes e a conversa de outra pessoa não incomoda.
    chat.handleEvent('chat:message.created', { conversationId: 'a', message })
    expect(chat.incoming).toHaveLength(1)
    chat.dismissIncoming(chat.incoming[0].key)
    expect(chat.incoming).toHaveLength(0)
  })

  it('não avisa quando a conversa está aberta e visível, silenciada ou é de outra pessoa', async () => {
    teamInbox()
    api.getConversation
      .mockResolvedValueOnce({ data: conv('b', { muted: true }) })
      .mockResolvedValueOnce({ data: conv('c', { assignedTo: { id: 'u9', name: 'Bia' } }) })
    const base = { direction: 'inbound', type: 'text', text: 'oi', sentAt: new Date().toISOString() }
    chat.handleEvent('chat:message.created', { conversationId: 'b', message: { ...base, id: 'm2' } })
    chat.handleEvent('chat:message.created', { conversationId: 'c', message: { ...base, id: 'm3' } })
    await new Promise(r => setTimeout(r, 20))
    expect(chat.incoming).toHaveLength(0)
    expect(notify.playChatSound).not.toHaveBeenCalled()
  })

  it('caixa compartilhada (padrão): lista tudo, avisa de todas e responder não assume', async () => {
    api.listConversations.mockResolvedValue({ data: { data: [conv('a', { assignedTo: null }), conv('b', { assignedTo: { id: 'u9', name: 'Bia' } })], nextCursor: null } })
    await chat.loadConversations()
    expect(api.listConversations.mock.calls[0][0].assigned).not.toBe('me')
    expect(chat.conversations.map(c => c.id).sort()).toEqual(['a', 'b'])
    chat.handleEvent('chat:message.created', { conversationId: 'b', message: { id: 'm8', direction: 'inbound', type: 'text', text: 'oi', sentAt: new Date().toISOString() } })
    await new Promise(r => setTimeout(r, 20))
    expect(chat.incoming).toHaveLength(1)
    api.sendTextMessage.mockResolvedValue({ data: { id: 'm9', conversationId: 'a', direction: 'outbound', type: 'text', text: 'Olá', status: 'queued', sentAt: new Date().toISOString() } })
    await chat.sendText('a', { text: 'Olá' })
    expect(chat.conversations.find(c => c.id === 'a').assignedTo).toBeNull()
  })

  it('imagem com botões: os botões só saem depois que a imagem foi enviada', async () => {
    URL.createObjectURL ??= () => 'blob:x'
    const order = []
    api.sendMediaMessage.mockImplementation(async (id, form) => { order.push('imagem'); return { data: { id: 'img', clientMessageId: form.get('clientMessageId'), conversationId: id, direction: 'outbound', type: 'image', status: 'queued', sentAt: new Date().toISOString() } } })
    api.sendInteractiveMessage.mockImplementation(async id => { order.push('botões'); return { data: { id: 'btn', conversationId: id, direction: 'outbound', type: 'interactive', status: 'queued', sentAt: new Date().toISOString() } } })
    const payload = { kind: 'buttons', title: 'T', body: 'B', options: [{ label: 'Sim', kind: 'reply', action: { type: 'none' } }] }
    const file = new File(['x'], 'foto.jpg', { type: 'image/jpeg' })
    api.getConversation.mockResolvedValue({ data: conv('a') })
    api.listMessages.mockResolvedValue({ data: { data: [], nextBefore: null } })
    await chat.open('a')
    const pending = chat.sendInteractiveWithImage('a', payload, file)
    await new Promise(r => setTimeout(r, 400))
    expect(order).toEqual(['imagem'])
    const image = chat.threads.a.items.find(m => m.id === 'img')
    chat.handleEvent('chat:message.updated', { conversationId: 'a', message: { ...image, status: 'sent' } })
    expect((await pending).ok).toBe(true)
    expect(order).toEqual(['imagem', 'botões'])

    api.sendMediaMessage.mockRejectedValueOnce({ response: { status: 413, data: { message: 'Grande demais' } } })
    expect((await chat.sendInteractiveWithImage('a', payload, file)).ok).toBe(false)
    expect(order).toEqual(['imagem', 'botões'])
  })

  it('filtro "Não lidas" vai para a API', async () => {
    api.listConversations.mockResolvedValue({ data: { data: [], nextCursor: null } })
    await chat.setFilters({ unread: true })
    expect(api.listConversations.mock.calls.at(-1)[0].unread).toBe('true')
  })

  it('mostra na hora uma aba já vista e atualiza em seguida, sem esqueleto', async () => {
    teamInbox()
    api.listConversations.mockResolvedValue({ data: { data: [conv('a')], nextCursor: null } })
    await chat.loadConversations()
    await chat.setFilters({ assigned: 'unassigned' })
    let release
    api.listConversations.mockImplementationOnce(() => new Promise(r => { release = () => r({ data: { data: [conv('a'), conv('z')], nextCursor: null } }) }))
    const pending = chat.setFilters({ assigned: 'me' })
    // A rede ainda não respondeu, mas a lista guardada já está na tela.
    expect(chat.conversations.map(c => c.id)).toEqual(['a'])
    expect(chat.list.loading).toBe(false)
    release()
    await pending
    expect(chat.conversations.map(c => c.id).sort()).toEqual(['a', 'z'])
  })

  it('não guarda busca por texto e mantém a lista se a atualização falhar', async () => {
    api.listConversations.mockResolvedValue({ data: { data: [conv('a')], nextCursor: null } })
    await chat.loadConversations()
    await chat.setFilters({ search: 'ma' })
    api.listConversations.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    await chat.setFilters({ search: '' })
    expect(chat.conversations.map(c => c.id)).toEqual(['a'])
    expect(chat.list.error).toBe('')
  })

  it('limita as conversas guardadas na memória e preserva a aberta e as com envio pendente', async () => {
    api.getConversation.mockImplementation(async id => ({ data: conv(id) }))
    api.listMessages.mockResolvedValue({ data: { data: [], nextBefore: null } })
    for (let i = 0; i < 20; i += 1) await chat.open(`t${i}`)
    const kept = Object.keys(chat.threads)
    expect(kept.length).toBeLessThanOrEqual(15)
    expect(kept).toContain('t19')
    expect(kept).not.toContain('t0')
  })
  describe('sincronização', () => {
    const msg = (id, seq, sentAt, extra = {}) => ({ id, seq, sentAt, conversationId: 'c1', direction: 'inbound', type: 'text', text: id, status: 'received', ...extra })

    it('ordena pela data de envio, e o seq só desempata (mensagem antiga que chega depois)', () => {
      const out = chat.mergeMessages([msg('c', 3, '2026-12-08T10:03:00Z'), msg('a', 4, '2026-12-08T10:01:00Z')], [msg('b', 5, '2026-12-08T10:02:00Z'), msg('b2', 6, '2026-12-08T10:02:00Z')])
      expect(out.map(m => m.id)).toEqual(['a', 'b', 'b2', 'c'])
    })

    it('mensagem que chega em tempo real enquanto o histórico carrega não se perde', async () => {
      api.getConversation.mockResolvedValue({ data: conv('c1') })
      let release
      api.listMessages.mockImplementationOnce(() => new Promise(r => { release = () => r({ data: { data: [msg('m1', 1, '2026-12-08T10:00:00Z')], nextBefore: null } }) }))
      const opening = chat.open('c1')
      await vi.waitFor(() => expect(api.listMessages).toHaveBeenCalled())
      chat.handleEvent('chat:message.created', { conversationId: 'c1', message: msg('m2', 2, '2026-12-08T10:01:00Z') })
      release()
      await opening
      await vi.waitFor(() => expect(chat.thread('c1').loaded).toBe(true))
      expect(chat.thread('c1').items.map(m => m.id)).toEqual(['m1', 'm2'])
    })

    it('mensagem removida durante o carregamento não volta', async () => {
      api.getConversation.mockResolvedValue({ data: conv('c1') })
      let release
      api.listMessages.mockImplementationOnce(() => new Promise(r => { release = () => r({ data: { data: [msg('m1', 1, '2026-12-08T10:00:00Z'), msg('eco', 2, '2026-12-08T10:01:00Z')], nextBefore: null } }) }))
      const opening = chat.open('c1')
      await vi.waitFor(() => expect(api.listMessages).toHaveBeenCalled())
      chat.handleEvent('chat:message.removed', { conversationId: 'c1', messageId: 'eco' })
      release()
      await opening
      await vi.waitFor(() => expect(chat.thread('c1').loaded).toBe(true))
      expect(chat.thread('c1').items.map(m => m.id)).toEqual(['m1'])
    })

    it('o status nunca regride: evento atrasado "enviada" não desfaz "lida"', async () => {
      api.getConversation.mockResolvedValue({ data: conv('c1') })
      api.listMessages.mockResolvedValue({ data: { data: [msg('o1', 1, '2026-12-08T10:00:00Z', { direction: 'outbound', status: 'read', readAt: '2026-12-08T10:05:00Z' })], nextBefore: null } })
      await chat.open('c1')
      await vi.waitFor(() => expect(chat.thread('c1').loaded).toBe(true))
      chat.handleEvent('chat:message.updated', { conversationId: 'c1', message: msg('o1', 1, '2026-12-08T10:00:00Z', { direction: 'outbound', status: 'sent' }) })
      expect(chat.thread('c1').items[0].status).toBe('read')
    })

    it('no topo da conversa pede ao celular, e o que chega entra acima na ordem', async () => {
      vi.useFakeTimers()
      try {
        api.getConversation.mockResolvedValue({ data: conv('c1') })
        api.listMessages.mockResolvedValue({ data: { data: [msg('m5', 5, '2026-12-08T10:00:00Z')], nextBefore: null } })
        await chat.open('c1')
        await vi.waitFor(() => expect(chat.thread('c1').loaded).toBe(true))
        api.requestOlderMessages.mockResolvedValue({ data: { requested: true } })
        await chat.askPhone('c1')
        await chat.askPhone('c1')
        expect(api.requestOlderMessages).toHaveBeenCalledTimes(1)
        chat.handleEvent('chat:message.created', { conversationId: 'c1', message: msg('medico', 9, '2026-12-01T10:00:00Z', { direction: 'outbound', source: 'phone', status: 'read' }) })
        chat.handleEvent('chat:message.created', { conversationId: 'c1', message: msg('paciente', 8, '2026-11-30T10:00:00Z') })
        expect(chat.thread('c1').items.map(m => m.id)).toEqual(['paciente', 'medico', 'm5'])
        expect(chat.thread('c1').phone).toBe('asking')
        vi.advanceTimersByTime(2000)
        expect(chat.thread('c1').phone).toBe('idle')
        await chat.askPhone('c1')
        vi.advanceTimersByTime(26000)
        expect(chat.thread('c1').phone).toBe('empty')
      } finally { vi.useRealTimers() }
    })

    it('mensagem antiga não abre buraco quando ainda há páginas guardadas para carregar', async () => {
      api.getConversation.mockResolvedValue({ data: conv('c1') })
      api.listMessages.mockResolvedValue({ data: { data: [msg('m5', 5, '2026-12-08T10:00:00Z')], nextBefore: 5 } })
      await chat.open('c1')
      await vi.waitFor(() => expect(chat.thread('c1').loaded).toBe(true))
      chat.handleEvent('chat:message.created', { conversationId: 'c1', message: msg('velha', 9, '2026-11-01T10:00:00Z') })
      expect(chat.thread('c1').items.map(m => m.id)).toEqual(['m5'])
      await chat.askPhone('c1')
      expect(api.requestOlderMessages).not.toHaveBeenCalled()
    })
  })

  describe('mensagens antigas em pacote', () => {
    const msg = (id, seq, minute, extra = {}) => ({ id, seq, sentAt: new Date(Date.UTC(2026, 11, 1, 10, minute)).toISOString(), direction: 'inbound', status: 'received', type: 'text', text: id, ...extra })
    const ids = () => chat.thread('c1').items.map(m => m.id)
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    it('vários pacotes seguidos: a conversa aberta busca uma vez só e mostra tudo em ordem', async () => {
      api.listMessages.mockResolvedValueOnce({ data: { data: [msg('b', 2, 30)], nextBefore: null } })
      await chat.loadThread('c1')
      api.listMessages.mockClear()
      api.listMessages.mockResolvedValue({ data: { data: [msg('a', 3, 10), msg('b', 2, 30), msg('c', 4, 40)], nextBefore: null } })
      for (let i = 0; i < 5; i += 1) chat.handleEvent('chat:history.synced', { conversationId: 'c1', messages: 50 })
      await vi.advanceTimersByTimeAsync(1000)
      expect(api.listMessages).toHaveBeenCalledTimes(1)
      expect(ids()).toEqual(['a', 'b', 'c'])
    })

    it('conversa que ninguém abriu não busca nada', async () => {
      chat.handleEvent('chat:history.synced', { conversationId: 'c9', messages: 50 })
      await vi.advanceTimersByTimeAsync(1000)
      expect(api.listMessages).not.toHaveBeenCalled()
    })

    it('quem já subiu a conversa não perde o que está lendo, nem o que chegou enquanto buscava', async () => {
      api.listMessages.mockResolvedValueOnce({ data: { data: [msg('a', 1, 1), msg('z', 9, 50)], nextBefore: null } })
      await chat.loadThread('c1')
      api.listMessages.mockClear()
      api.listMessages.mockImplementationOnce(async () => {
        chat.handleEvent('chat:message.created', { conversationId: 'c1', message: msg('nova', 20, 59) })
        return { data: { data: [msg('m', 11, 20), msg('z', 9, 50)], nextBefore: 11 } }
      }).mockResolvedValueOnce({ data: { data: [msg('a', 1, 1), msg('k', 10, 15)], nextBefore: null } })
      chat.handleEvent('chat:history.synced', { conversationId: 'c1', messages: 2 })
      await vi.advanceTimersByTimeAsync(1000)
      expect(api.listMessages).toHaveBeenLastCalledWith('c1', { limit: 100, before: 11 })
      expect(ids()).toEqual(['a', 'k', 'm', 'z', 'nova'])
    })

    it('mensagens pedidas ao celular chegam pelo pacote e o "Buscando" termina', async () => {
      api.listMessages.mockResolvedValueOnce({ data: { data: [msg('b', 2, 30)], nextBefore: null } })
      await chat.loadThread('c1')
      api.requestOlderMessages.mockResolvedValueOnce({ data: { requested: true } })
      await chat.askPhone('c1')
      expect(chat.thread('c1').phone).toBe('asking')
      api.listMessages.mockResolvedValueOnce({ data: { data: [msg('a', 3, 10), msg('b', 2, 30)], nextBefore: null } })
      chat.handleEvent('chat:history.synced', { conversationId: 'c1', messages: 1 })
      await vi.advanceTimersByTimeAsync(1000)
      expect(chat.thread('c1').phone).toBe('idle')
      expect(ids()).toEqual(['a', 'b'])
    })
  })
})
