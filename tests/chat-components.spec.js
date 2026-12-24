// Componentes do chat: item da lista, balão com falha e barra de digitação (bloqueio, Enter, "/").
// Documentação: docs/chat-whatsapp.md
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ChatConversationItem from '@/features/chat/components/ChatConversationItem.vue'
import ChatMessage from '@/features/chat/components/ChatMessage.vue'
import ChatComposer from '@/features/chat/components/ChatComposer.vue'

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
    expect(w.find('.chat-item__patient').exists()).toBe(true)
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
    const w = mount(ChatMessage, { props: { message: { ...base, type: 'image', media: { status: 'remote', sizeBytes: 2048 } } } })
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
    const bad = Object.entries(files).filter(([, code]) => /:global\([^{}]*\)\s+[.#a-z][^{}]*\{/i.test(code)).map(([file]) => file)
    expect(Object.keys(files).length).toBeGreaterThan(50)
    expect(bad).toEqual([])
  })

  it('o balão do chat não está no layout', () => {
    const files = import.meta.glob('../src/layouts/DefaultLayout.vue', { query: '?raw', import: 'default', eager: true })
    expect(Object.values(files)[0]).not.toContain('ChatWidget')
  })
})
