// Botões e listas do chat: modelos, validação local, corpo da requisição e balão. Documentação: docs/chat-whatsapp.md
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ChatMessage from '@/features/chat/components/ChatMessage.vue'
import { INTERACTIVE_PRESETS, buildInteractivePayload, interactiveError } from '@/features/chat/chatInteractive'

vi.mock('@/api/chat', () => ({ getMessageMediaUrl: vi.fn() }))

const preset = id => INTERACTIVE_PRESETS.find(p => p.id === id).build({ appointmentId: 'a'.repeat(24) })

describe('interactiveError', () => {
  it('modelo de informações exige o texto de cada resposta', () => {
    const form = preset('info')
    expect(interactiveError(form)).toMatch(/Endereço/)
    form.options[0].action.text = 'Rua das Flores, 100'
    form.options[1].action.text = 'Seg a sex, 8h às 18h'
    expect(interactiveError(form)).toBe('')
  })

  it('limites do WhatsApp: 3 botões, 20 caracteres, textos únicos, https e sem misturar tipos', () => {
    const form = preset('custom')
    form.title = 'T'; form.body = 'B'
    form.options[0].label = 'a'.repeat(21)
    expect(interactiveError(form)).toMatch(/20 caracteres/)
    form.options = ['A', 'a'].map(label => ({ ...form.options[0], label, action: { type: 'none', text: '', appointmentId: '' } }))
    expect(interactiveError(form)).toMatch(/dois botões/)
    form.options[1].label = 'B'
    form.options[1].kind = 'url'; form.options[1].url = 'http://x.com'
    expect(interactiveError(form)).toMatch(/https/)
    form.options[1].url = 'https://x.com'
    expect(interactiveError(form)).toMatch(/misturar/)
  })

  it('botão de consulta exige paciente vinculado e consulta futura', () => {
    const form = preset('appointment')
    expect(interactiveError(form, { patientLinked: false, appointments: [] })).toMatch(/Vincule/)
    expect(interactiveError(form, { patientLinked: true, appointments: [] })).toMatch(/consulta futura/)
    expect(interactiveError(form, { patientLinked: true, appointments: [{ id: 'a'.repeat(24) }] })).toBe('')
  })

  it('lista de avaliação sai pronta e o corpo não leva campos vazios', () => {
    const form = preset('rating')
    expect(interactiveError(form)).toBe('')
    const payload = buildInteractivePayload(form)
    expect(payload.kind).toBe('list')
    expect(payload.options).toHaveLength(5)
    expect(payload.options[0]).toEqual({ label: '5 estrelas', kind: 'reply', action: { type: 'info', text: expect.any(String) } })
    expect(payload).not.toHaveProperty('footer')
  })
})

describe('ChatMessage com botões', () => {
  const base = { id: 'm1', direction: 'outbound', source: 'crm', type: 'interactive', status: 'sent', sentAt: new Date().toISOString(), sentBy: { name: 'Ana' } }

  it('mostra título, texto e os botões sem executar nada', () => {
    const w = mount(ChatMessage, { props: { message: { ...base, text: 'Como podemos ajudar?', interactive: { kind: 'buttons', title: 'Nossa clínica', options: [{ label: 'Endereço', kind: 'reply' }, { label: 'Site', kind: 'url' }] } } } })
    expect(w.text()).toContain('Nossa clínica')
    expect(w.findAll('.chat-msg__option')).toHaveLength(2)
  })

  it('lista mostra o botão que a abre e as linhas, mesmo com texto enorme', () => {
    const long = 'x'.repeat(300)
    const w = mount(ChatMessage, { props: { message: { ...base, text: long, interactive: { kind: 'list', title: 'Avaliação', buttonText: 'Avaliar', options: [{ label: '5 estrelas', description: long, kind: 'reply' }] } } } })
    expect(w.find('.is-list').text()).toContain('Avaliar')
    expect(w.findAll('.chat-msg__option.is-row')).toHaveLength(1)
  })

  it('mensagem de sistema vira aviso centralizado', () => {
    const w = mount(ChatMessage, { props: { message: { ...base, type: 'system', text: 'O contato pediu atendimento da recepção.' } } })
    expect(w.find('.chat-msg-system').text()).toContain('recepção')
  })
})
