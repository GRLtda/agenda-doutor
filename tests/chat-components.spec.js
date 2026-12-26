// Componentes do chat: item da lista, balão com falha e barra de digitação (bloqueio, Enter, "/").
// Documentação: docs/chat-whatsapp.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ChatConversationList from '@/features/chat/components/ChatConversationList.vue'
import { useChatStore } from '@/stores/chat'
import { usePermissionsStore } from '@/stores/permissions'
import ChatConversationItem from '@/features/chat/components/ChatConversationItem.vue'
import ChatMessage from '@/features/chat/components/ChatMessage.vue'
import ChatComposer from '@/features/chat/components/ChatComposer.vue'
import ChatMediaViewer from '@/features/chat/components/ChatMediaViewer.vue'
import { clearMediaCache } from '@/features/chat/chatMedia'
import { getMessageMediaUrl } from '@/api/chat'

vi.mock('@/api/chat', () => ({ getMessageMediaUrl: vi.fn() }))

const stubs = { RouterLink: { template: '<a><slot /></a>' } }

describe('ChatConversationItem', () => {
  const conversation = {
    id: 'c1', pinned: true, muted: false, unreadCount: 120, lastMessageAt: new Date().toISOString(),
    lastMessage: { type: 'image', preview: '', direction: 'outbound', status: 'read' },
    assignedTo: null,
    contact: { name: 'Maria Souza', tags: [{ id: '1', name: 'Lead', colorKey: 'blue' }, { id: '2', name: 'VIP', colorKey: 'pink' }, { id: '3', name: 'Retorno', colorKey: 'green' }] },
  }

  it('modo simples: como no WhatsApp, sem responsável, com o paciente e as tags discretas', () => {
    const patient = { id: 'p1', name: 'Maria Souza' }
    const w = mount(ChatConversationItem, { props: { conversation: { ...conversation, contact: { ...conversation.contact, patient } } } })
    expect(w.text()).not.toContain('Sem responsável')
    expect(w.find('.chat-avatar.is-toned').attributes('title')).toBe('Paciente')
    expect(w.find('button').attributes('aria-label')).toContain('Paciente')
    expect(w.find('button').attributes('aria-label')).toContain('Fixada')
    expect(w.findAll('.chat-item__dots i')).toHaveLength(3)
    expect(w.attributes('aria-label')).toContain('Paciente')
    expect(w.attributes('aria-label')).not.toContain('responsável')
  })

  it('modo equipe: badge 99+, no máximo 2 tags e "Sem responsável"', () => {
    const w = mount(ChatConversationItem, { props: { conversation, teamMode: true } })
    expect(w.find('.chat-item__badge').text()).toBe('99+')
    expect(w.findAll('.chat-tag')).toHaveLength(2)
    expect(w.find('.chat-item__more').text()).toBe('+1')
    expect(w.text()).toContain('Sem responsável')
    expect(w.text()).toContain('Foto')
    expect(w.attributes('aria-label')).toContain('120 mensagens não lidas')
  })

  it('troca a prévia por "digitando…"', () => {
    const w = mount(ChatConversationItem, { props: { conversation, typingName: 'Bia' } })
    expect(w.text()).toContain('Bia está digitando…')
  })
})

describe('ChatMessage', () => {
  it('mostra o motivo da falha e o botão Reenviar', async () => {
    const message = { id: 'local:1', _local: true, direction: 'outbound', source: 'crm', type: 'text', text: 'Oi', status: 'failed', errorMessage: 'O contato está bloqueado.', sentAt: new Date().toISOString(), sentBy: { name: 'Ana' } }
    const w = mount(ChatMessage, { props: { message } })
    expect(w.text()).toContain('O contato está bloqueado.')
    await w.find('.chat-msg__retry').trigger('click')
    expect(w.emitted('retry')[0][0]).toEqual(message)
    expect(w.find('.sr-only').text()).toContain('Não enviada')
  })

  it('renderiza links clicáveis sem HTML do texto', () => {
    const message = { id: 'm1', direction: 'inbound', type: 'text', text: '<b>oi</b> https://exemplo.com', status: 'received', sentAt: new Date().toISOString() }
    const w = mount(ChatMessage, { props: { message } })
    expect(w.find('.chat-msg__text b').exists()).toBe(false)
    expect(w.find('.chat-msg__text a').attributes('href')).toBe('https://exemplo.com')
  })
})

describe('ChatMessage: quem enviou', () => {
  const base = { id: 'm9', direction: 'outbound', source: 'crm', type: 'text', text: 'Oi', status: 'read', sentAt: new Date().toISOString(), sentBy: { id: 'u1', name: 'Ana' } }
  it('mostra o nome só quando foi outra pessoa da equipe', () => {
    expect(mount(ChatMessage, { props: { message: base, first: true, meId: 'u1' } }).find('.chat-msg__source').exists()).toBe(false)
    expect(mount(ChatMessage, { props: { message: base, first: true, meId: 'u2' } }).find('.chat-msg__source').text()).toBe('Ana')
  })
})

describe('ChatComposer', () => {
  it('vira aviso quando a conversa está com outra pessoa', () => {
    const w = mount(ChatComposer, { props: { conversationId: 'c1', lock: { kind: 'other', name: 'Ana' }, canTakeOver: true }, global: { stubs } })
    expect(w.text()).toContain('Esta conversa está com Ana.')
    expect(w.text()).toContain('Transferir para mim')
    expect(w.find('textarea').exists()).toBe(false)
  })

  it('envia com Enter e quebra linha com Shift+Enter', async () => {
    const w = mount(ChatComposer, { props: { conversationId: 'c2' }, global: { stubs } })
    const ta = w.find('textarea')
    await ta.setValue('Bom dia')
    await ta.trigger('keydown', { key: 'Enter', shiftKey: true })
    expect(w.emitted('send-text')).toBeFalsy()
    await ta.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('send-text')[0]).toEqual(['Bom dia'])
  })

  it('"/" abre as respostas rápidas filtradas e Enter escolhe', async () => {
    const quickReplies = [{ id: 'q1', shortcut: 'endereco', title: 'Endereço', text: 'Rua A, 10' }, { id: 'q2', shortcut: 'horario', title: 'Horário', text: '8h às 18h' }]
    const w = mount(ChatComposer, { props: { conversationId: 'c3', quickReplies }, global: { stubs } })
    const ta = w.find('textarea')
    await ta.setValue('/hor')
    expect(w.findAll('.chat-composer__quick-item')).toHaveLength(1)
    await ta.trigger('keydown', { key: 'Enter' })
    expect(ta.element.value).toBe('8h às 18h')
    expect(w.emitted('send-text')).toBeFalsy()
  })
})

describe('ChatMessage: o que só existe no celular', () => {
  const base = { id: 'm9', direction: 'inbound', status: 'received', sentAt: new Date().toISOString(), text: null, media: null }

  it('visualização única e tipo desconhecido dizem o que são, sem botão que não funciona', () => {
    const once = mount(ChatMessage, { props: { message: { ...base, type: 'video', viewOnce: true } } })
    expect(once.text()).toContain('Vídeo de visualização única')
    expect(once.find('.chat-msg__visual').exists()).toBe(false)
    expect(mount(ChatMessage, { props: { message: { ...base, type: 'unsupported' } } }).text()).toContain('Mensagem para ver no celular')
  })

  it('mensagem que ainda não chegou diz o que fazer', () => {
    const w = mount(ChatMessage, { props: { message: { ...base, type: 'unsupported', waiting: true } } })
    expect(w.text()).toContain('Aguardando mensagem')
    expect(w.text()).toContain('Abra o WhatsApp no celular da clínica')
  })

  it('arquivo de conversa antiga é buscado só quando a pessoa pede', async () => {
    const { getMessageMediaUrl } = await import('@/api/chat')
    getMessageMediaUrl.mockRejectedValue({ response: { status: 409, data: { code: 'CHAT_MEDIA_LOADING', message: 'Buscando' } } })
    const w = mount(ChatMessage, { props: { message: { ...base, type: 'document', media: { status: 'remote', sizeBytes: 2048 } } } })
    expect(getMessageMediaUrl).not.toHaveBeenCalled()
    await w.find('.chat-msg__phone.is-button').trigger('click')
    await new Promise(r => setTimeout(r))
    expect(getMessageMediaUrl).toHaveBeenCalledWith('m9', 'original')
    expect(w.text()).toContain('Buscando no WhatsApp')
    expect(w.find('.chat-msg__error').exists()).toBe(false)
  })

  it('negrito do WhatsApp aparece em negrito', () => {
    const w = mount(ChatMessage, { props: { message: { ...base, type: 'text', text: 'Olá, *João*' } } })
    expect(w.find('.chat-msg__text .is-bold').text()).toBe('João')
    expect(w.find('.chat-msg__text').text()).not.toContain('*')
  })
})

describe('estilos globais', () => {
  it('nenhum :global() deixa seletor do lado de fora (o Vue descarta e a regra vale para a página toda)', () => {
    const files = import.meta.glob('../src/**/*.vue', { query: '?raw', import: 'default', eager: true })
    const bad = Object.entries(files).filter(([, code]) => /:global\((?:[^(){}]|\([^(){}]*\))*\)\s+[.#a-z][^{}]*\{/i.test(code)).map(([file]) => file)
    expect(Object.keys(files).length).toBeGreaterThan(50)
    expect(bad).toEqual([])
  })

  it('o balão do chat não está no layout', () => {
    const files = import.meta.glob('../src/layouts/DefaultLayout.vue', { query: '?raw', import: 'default', eager: true })
    expect(Object.values(files)[0]).not.toContain('ChatWidget')
  })
})

describe('ChatMessage: mídia que ainda está no WhatsApp', () => {
  const base = { id: 'mr1', direction: 'inbound', source: 'contact', status: 'received', text: null, sentAt: new Date().toISOString() }
  const loadingError = { response: { data: { code: 'CHAT_MEDIA_LOADING', message: 'Buscando' } } }
  let show
  beforeEach(() => {
    clearMediaCache()
    getMessageMediaUrl.mockReset()
    vi.stubGlobal('IntersectionObserver', class { constructor(cb) { show = () => cb([{ isIntersecting: true }]) } observe() {} disconnect() {} })
  })
  afterEach(() => vi.unstubAllGlobals())
  const remote = over => ({ props: { message: { ...base, media: { status: 'remote', sizeBytes: 2048 }, ...over } } })

  it('foto e figurinha carregam sozinhas quando aparecem na tela, uma vez só', async () => {
    getMessageMediaUrl.mockRejectedValue(loadingError)
    const w = mount(ChatMessage, remote({ type: 'sticker' }))
    expect(getMessageMediaUrl).not.toHaveBeenCalled()
    show(); await flushPromises(); show(); await flushPromises()
    expect(getMessageMediaUrl).toHaveBeenCalledTimes(1)
    expect(w.find('.chat-msg__loading.is-sticker').exists()).toBe(true)
    expect(w.text()).not.toContain('Carregar figurinha')
  })

  it('vídeo espera o toque; sem permissão ou sem internet a foto volta a ter o botão', async () => {
    show = null
    mount(ChatMessage, remote({ type: 'video' }))
    expect(show).toBe(null)
    getMessageMediaUrl.mockRejectedValue(new Error('rede'))
    const w = mount(ChatMessage, remote({ id: 'mr2', type: 'image' }))
    show(); await flushPromises()
    expect(w.text()).toContain('Carregar foto')
    expect(w.find('.chat-msg__error').exists()).toBe(true)
  })

  it('mostra a prévia borrada na hora e abre a galeria', async () => {
    const w = mount(ChatMessage, remote({ type: 'image', media: { status: 'pending', previewUrl: 'data:image/jpeg;base64,/9j/AA' } }))
    expect(w.find('.chat-msg__visual img.is-blur').attributes('src')).toContain('/9j/')
    await w.find('.chat-msg__visual').trigger('click')
    expect(w.emitted('open-media')).toHaveLength(1)
  })
})

describe('ChatMediaViewer', () => {
  const item = (id, over = {}) => ({ id, type: 'image', direction: 'inbound', text: null, sentAt: '2026-12-24T03:00:00Z', media: { status: 'stored', thumbnailUrl: `t-${id}` }, ...over })
  const open = props => mount(ChatMediaViewer, { props: { items: ['a', 'b', 'c', 'd', 'e'].map(id => item(id)), startId: 'c', contactName: 'Maria', ...props }, global: { stubs: { teleport: true } } })
  beforeEach(() => {
    clearMediaCache()
    getMessageMediaUrl.mockReset()
    getMessageMediaUrl.mockImplementation(async id => ({ data: { url: `o-${id}`, expiresAt: new Date(Date.now() + 300000).toISOString() } }))
  })

  it('abre na foto tocada e baixa só ela e as vizinhas', async () => {
    const w = open()
    await flushPromises()
    expect(w.text()).toContain('3 de 5')
    expect(w.text()).toContain('Foto de Maria')
    expect(getMessageMediaUrl.mock.calls.map(c => c[0]).sort()).toEqual(['b', 'c', 'd'])
    expect(w.findAll('.chat-viewer__slide')[2].find('img').attributes('src')).toBe('o-c')
  })

  it('anda por seta, teclado e miniatura, e para nas pontas', async () => {
    const w = open()
    await w.find('dialog').trigger('keydown', { key: 'ArrowRight' })
    expect(w.text()).toContain('4 de 5')
    await w.findAll('.chat-viewer__thumb')[4].trigger('click')
    expect(w.text()).toContain('5 de 5')
    expect(w.find('.is-next').exists()).toBe(false)
    await w.find('dialog').trigger('keydown', { key: 'ArrowRight' })
    expect(w.text()).toContain('5 de 5')
  })

  it('perto do começo pede as mais antigas e continua na mesma foto quando elas entram', async () => {
    const w = open({ startId: 'a', hasOlder: true })
    expect(w.emitted('older')).toBeTruthy()
    await w.setProps({ items: ['y', 'z', 'a', 'b'].map(id => item(id)) })
    expect(w.text()).toContain('3 de 4')
  })

  it('mídia ainda no WhatsApp: pede, espera e mostra quando chega', async () => {
    getMessageMediaUrl.mockRejectedValueOnce({ response: { data: { code: 'CHAT_MEDIA_LOADING' } } })
    const w = open({ items: [item('r', { media: { status: 'remote' } })], startId: 'r' })
    await flushPromises()
    expect(w.find('.chat-viewer__spin').exists()).toBe(true)
    await w.setProps({ items: [item('r')] })
    await flushPromises()
    expect(w.find('.chat-viewer__slide img').attributes('src')).toBe('o-r')
  })
})

describe('ChatConversationList sem WhatsApp', () => {
  const build = ({ connected = false, conversations = [], allowed = true } = {}) => {
    setActivePinia(createPinia())
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
    usePermissionsStore().applyFromServer({ isOwner: false, permissions: allowed ? ['marketing.conexao'] : [] })
    const chat = useChatStore()
    chat.summary = { whatsapp: { connected }, permissions: ['chat.read'], teamMode: false }
    chat.list.loaded = true
    chat.loadTags = vi.fn(async () => {})
    if (conversations.length) chat.conversations.push(...conversations)
    return mount(ChatConversationList, { global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, ChatConversationItem: true } } })
  }
  const link = w => w.findAll('a').find(a => a.text().includes('Conectar o WhatsApp'))
  afterEach(() => vi.unstubAllGlobals())

  it('sem conversa: só o convite, com o botão para a tela de conexão', () => {
    const w = build()
    expect(w.text()).toContain('Conecte o WhatsApp da clínica')
    expect(link(w).attributes('href')).toBe('/marketing/conexao')
    expect(w.find('.chat-list__head').exists()).toBe(false)
  })

  it('sem permissão para conectar: explica a quem pedir, sem botão', () => {
    const w = build({ allowed: false })
    expect(link(w)).toBeUndefined()
    expect(w.text()).toContain('Peça ao gerente')
  })

  it('um Filtrar só, fixadas em grupo e o título dizendo o que está na lista', async () => {
    const w = build({ connected: true, conversations: [{ id: 'c1', pinned: true, contact: {} }, { id: 'c2', contact: {} }] })
    expect(w.find('.chat-list__head h2').text()).toBe('Conversas')
    expect(w.findAll('.chat-list__items h3').map(h => h.text())).toEqual(['Fixadas', 'Recentes'])
    expect(w.find('.chat-list__head').text()).toContain('Filtrar')
    const chat = useChatStore()
    chat.tags = [{ id: 't1', name: 'VIP', colorKey: 'pink' }]
    Object.assign(chat.filters, { unread: true, tagId: 't1' })
    await flushPromises()
    expect(w.find('.chat-list__head h2').text()).toBe('Não lidas · VIP')
  })

  it('conectado e sem conversa: não fala em conectar', () => {
    const w = build({ connected: true })
    expect(w.text()).toContain('Nenhuma conversa ainda')
    expect(link(w)).toBeUndefined()
    expect(w.find('.chat-list__head').exists()).toBe(true)
  })
})
