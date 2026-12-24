// Funções puras do chat: cores de tag, mensagens de erro, datas, links, anexos e filtros.
// Documentação: docs/chat-whatsapp.md
import { EMOJI_CATEGORIES, searchEmojis } from '@/features/chat/chatEmojis'
import { describe, expect, it } from 'vitest'
import {
  capitalizeSentences, chatErrorMessage, compareConversations, dayKey, dayLabel, formatText, linkify, matchesFilters, plainText, previewInfo,
  relativeTime, shortDate, shortDateTime, sourceLabel, statusInfo, tagStyle, timeHM, validateAttachment,
} from '@/features/chat/chatFormat'

describe('chatFormat', () => {
  it('mapeia colorKey para tokens e cai no cinza quando a cor é desconhecida', () => {
    expect(tagStyle('pink')).toEqual({ background: 'var(--ds-tag-pink-bg)', color: 'var(--ds-tag-pink-text)' })
    expect(tagStyle('#ff0000').background).toBe('var(--ds-tag-gray-bg)')
  })

  it('usa a mensagem da API e nunca mostra termos técnicos', () => {
    expect(chatErrorMessage({ response: { status: 409, data: { message: 'Esta conversa está com Ana.' } } }, 'x')).toBe('Esta conversa está com Ana.')
    expect(chatErrorMessage({ message: 'Network Error' }, 'x')).toMatch(/Confira a internet/)
    expect(chatErrorMessage({ response: { status: 500, data: {} } }, 'Não conseguimos enviar.')).toBe('Não conseguimos enviar.')
    expect(chatErrorMessage({ response: { status: 429, data: {} } }, 'x')).toMatch(/Espere alguns segundos/)
  })

  it('formata hora relativa e rótulos de dia', () => {
    const now = new Date('2026-12-08T15:00:00-03:00')
    expect(relativeTime('2026-12-08T09:05:00-03:00', now)).toBe('09:05')
    expect(relativeTime('2026-12-07T09:05:00-03:00', now)).toBe('Ontem')
    expect(dayLabel('2026-12-08T09:05:00-03:00', now)).toBe('Hoje')
    expect(dayLabel('2026-12-07T09:05:00-03:00', now)).toBe('Ontem')
  })

  it('mostra o horário de Brasília com o aparelho em qualquer fuso', () => {
    const previous = process.env.TZ
    try {
      for (const tz of ['Europe/Madrid', 'Asia/Tokyo', 'America/Los_Angeles', 'America/Recife']) {
        process.env.TZ = tz
        const now = new Date('2026-12-24T12:54:00Z')
        expect(timeHM('2026-12-14T18:06:00Z')).toBe('15:06')
        expect(timeHM('2026-12-24T03:00:00Z')).toBe('00:00')
        // 23:04 do dia 16 em Brasília, já dia 17 na Espanha
        expect(dayLabel('2026-12-17T02:04:00Z', now)).toBe('16 de dezembro')
        expect(dayKey('2026-12-17T02:04:00Z')).toBe(dayKey('2026-12-16T12:00:00Z'))
        expect(dayLabel('2026-12-24T02:59:00Z', now)).toBe('Ontem')
        expect(relativeTime('2026-12-20T12:00:00Z', now)).toBe('Dom')
        expect(shortDateTime('2026-12-24T12:30:00Z')).toBe('24 de dez às 09:30')
        expect(shortDate('2027-01-01T01:00:00Z')).toBe('31 de dez de 2026')
      }
      expect(timeHM(null)).toBe('')
      expect(shortDate('')).toBe('')
    } finally {
      if (previous === undefined) delete process.env.TZ
      else process.env.TZ = previous
    }
  })

  it('separa links do texto sem gerar HTML', () => {
    const parts = linkify('Veja www.exemplo.com.br, ok?')
    expect(parts.map(p => p.type)).toEqual(['text', 'link', 'text'])
    expect(parts[1].href).toBe('https://www.exemplo.com.br')
  })

  it('aplica as marcas do WhatsApp e não mexe no que não é marca', () => {
    expect(formatText('Seu atendimento no *Instituto Exemplo* foi _remarcado_')).toEqual([
      { type: 'text', value: 'Seu atendimento no ' }, { type: 'text', value: 'Instituto Exemplo', bold: true },
      { type: 'text', value: ' foi ' }, { type: 'text', value: 'remarcado', italic: true },
    ])
    expect(formatText('*_oi_* ~não~ `x*y*z`')).toEqual([
      { type: 'text', value: 'oi', bold: true, italic: true }, { type: 'text', value: ' ' },
      { type: 'text', value: 'não', strike: true }, { type: 'text', value: ' ' }, { type: 'text', value: 'x*y*z', code: true },
    ])
    expect(formatText('*veja* https://ex.com/a_b_c').at(-1)).toMatchObject({ type: 'link', href: 'https://ex.com/a_b_c' })
    for (const text of ['2*3*4', 'nome_do_arquivo', '* item', 'R$ 10*', '**', '<b>oi</b>']) expect(plainText(text)).toBe(text)
    expect(plainText('*Data:* 10/01\n*Hora:* 9h')).toBe('Data: 10/01\nHora: 9h')
    expect(previewInfo({ type: 'text', preview: 'Olá, *João*' }).text).toBe('Olá, João')
    expect(String(formatText)).not.toContain('(?<')
  })

  it('valida anexos com mensagem que explica o limite', () => {
    const big = new File([new Uint8Array(11 * 1024 * 1024)], 'foto.jpg', { type: 'image/jpeg' })
    expect(validateAttachment(big)).toMatch(/limite é 10 MB/)
    expect(validateAttachment(new File(['x'], 'virus.exe'))).toMatch(/não pode ser enviado/)
    expect(validateAttachment(new File(['ok'], 'doc.pdf', { type: 'application/pdf' }))).toBe('')
  })

  it('busca emojis em português, sem acento e sem emoji repetido na categoria', () => {
    expect(searchEmojis('coração azul').map(e => e.char)).toContain('💙')
    expect(searchEmojis('CORACAO').length).toBeGreaterThan(5)
    expect(searchEmojis('xyzxyz')).toEqual([])
    for (const c of EMOJI_CATEGORIES) {
      expect(new Set(c.items.map(i => i.char)).size).toBe(c.items.length)
      expect(c.items.every(i => i.char && i.words)).toBe(true)
    }
  })

  it('ordena fixadas primeiro e depois pela mais recente', () => {
    const list = [
      { id: 'a', pinned: false, lastMessageAt: '2026-12-08T10:00:00Z' },
      { id: 'b', pinned: true, lastMessageAt: '2026-12-01T10:00:00Z' },
      { id: 'c', pinned: false, lastMessageAt: '2026-12-08T11:00:00Z' },
    ].sort(compareConversations)
    expect(list.map(c => c.id)).toEqual(['b', 'c', 'a'])
  })

  it('aplica os filtros da lista aos eventos em tempo real', () => {
    const c = { status: 'open', assignedTo: { id: 'u1' }, contact: { tags: [{ id: 't1' }] } }
    expect(matchesFilters(c, { assigned: 'me', status: 'active' }, 'u1')).toBe(true)
    expect(matchesFilters(c, { assigned: 'me', status: 'active' }, 'u2')).toBe(false)
    expect(matchesFilters(c, { assigned: 'unassigned', status: 'active' }, 'u1')).toBe(false)
    expect(matchesFilters({ ...c, status: 'resolved' }, { assigned: 'all', status: 'active' }, 'u1')).toBe(false)
    expect(matchesFilters(c, { assigned: 'all', status: 'all', tagId: 't2' }, 'u1')).toBe(false)
    expect(matchesFilters({ ...c, unreadCount: 0 }, { assigned: 'all', status: 'active', unread: true }, 'u1')).toBe(false)
    expect(matchesFilters({ ...c, status: 'resolved' }, { assigned: 'all', status: 'active' }, 'u1', { teamMode: false })).toBe(true)
    expect(matchesFilters({ ...c, status: 'archived' }, { assigned: 'all', status: 'active' }, 'u1', { teamMode: false })).toBe(false)
  })

  it('descreve prévia, status e origem com texto (não só ícone)', () => {
    expect(previewInfo({ type: 'voice', preview: '' })).toEqual({ icon: 'mic', text: 'Áudio' })
    expect(statusInfo('read').label).toBe('Lida')
    expect(sourceLabel({ direction: 'outbound', source: 'automation' })).toBe('Automática')
    expect(sourceLabel({ direction: 'outbound', source: 'crm', sentBy: { name: 'Ana Souza' } })).toBe('Ana')
  })

  it('põe maiúscula no começo do texto e das frases, como o teclado do celular', () => {
    expect(capitalizeSentences('oi, tudo bem? vou sim. até logo!\nobrigada')).toBe('Oi, tudo bem? Vou sim. Até logo!\nObrigada')
    expect(capitalizeSentences('www.exemplo.com')).toBe('Www.exemplo.com')
    expect(capitalizeSentences('veja www.exemplo.com/a')).toBe('Veja www.exemplo.com/a')
    expect(capitalizeSentences('')).toBe('')
  })
})
