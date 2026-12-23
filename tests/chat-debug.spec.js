// Depuração do chat: regras puras (diagnóstico, rótulos, junção das linhas ao vivo) e a linha do tempo ao vivo.
// Documentação: docs/chat-whatsapp-debug.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import {
  ago, clock, diagnose, duration, eventLabel, mergeNewest, outcomeInfo, stageInfo, traceChips,
} from '@/features/chat/debug/chatDebugFormat'

vi.mock('@/api/chat', () => ({
  getDebugTraces: vi.fn(),
  getDebugEvent: vi.fn(),
}))
const api = await import('@/api/chat')
const ChatDebugTimeline = (await import('@/features/chat/debug/components/ChatDebugTimeline.vue')).default

const base = () => ({
  connection: { status: 'ACTIVE' },
  environment: { webhookSecretConfigured: true, production: true },
  webhook24h: { received: 10, pending: 0, withError: 0 },
  queue: { mode: 'bullmq', counts: { waiting: 0, active: 0, failed: 0 } },
  totals: { contacts: 5, contactsNoSavedName: 1, failedMessages: 0, media: { pending: 0, failed: 0 } },
  traces24h: { total: 30, errors: 0 },
})

describe('diagnóstico automático', () => {
  it('sem problemas devolve só "tudo certo"', () => {
    const items = diagnose(base())
    expect(items).toHaveLength(1)
    expect(items[0].level).toBe('ok')
  })

  it('conexão caída vem primeiro e explica o efeito', () => {
    const overview = { ...base(), connection: { status: 'DISCONNECTED' }, traces24h: { total: 3, errors: 2 } }
    const items = diagnose(overview)
    expect(items[0].level).toBe('error')
    expect(items[0].title).toMatch(/desconectado/i)
    expect(items.map(item => item.level)).toEqual([...items.map(item => item.level)].sort((a, b) => ['error', 'warning', 'info', 'ok'].indexOf(a) - ['error', 'warning', 'info', 'ok'].indexOf(b)))
  })

  it('conectado mas sem nenhum evento em 24 h aponta o webhook', () => {
    const items = diagnose({ ...base(), webhook24h: { received: 0, pending: 0, withError: 0 }, traces24h: { total: 0, errors: 0 } })
    expect(items.some(item => /nenhum evento/i.test(item.title))).toBe(true)
  })

  it('eventos chegando sem rastro do chat e eventos com erro viram alertas', () => {
    const items = diagnose({ ...base(), webhook24h: { received: 4, pending: 1, withError: 2 }, traces24h: { total: 0, errors: 0 } })
    expect(items.some(item => item.level === 'error' && /com erro/.test(item.title))).toBe(true)
    expect(items.some(item => /não registra nada/.test(item.title))).toBe(true)
    expect(items.some(item => /sem processar/.test(item.title))).toBe(true)
  })

  it('sem segredo do webhook: erro em produção, informação em desenvolvimento', () => {
    const prod = diagnose({ ...base(), environment: { webhookSecretConfigured: false, production: true } })
    const dev = diagnose({ ...base(), environment: { webhookSecretConfigured: false, production: false } })
    expect(prod[0].level).toBe('error')
    expect(dev.find(item => /segredo/i.test(item.title)).level).toBe('info')
  })

  it('mídias e mensagens com falha, fila com falhas e contatos sem nome da agenda', () => {
    const items = diagnose({
      ...base(),
      queue: { mode: 'bullmq', counts: { waiting: 40, active: 20, failed: 3 } },
      totals: { contacts: 2, contactsNoSavedName: 2, failedMessages: 1, media: { pending: 1, failed: 2 } },
    })
    const titles = items.map(item => item.title).join(' | ')
    expect(titles).toMatch(/3 tarefa/)
    expect(titles).toMatch(/Fila acumulando/)
    expect(titles).toMatch(/2 mídia/)
    expect(titles).toMatch(/1 mensagem/)
    expect(titles).toMatch(/Nenhum contato com nome da agenda/)
  })

  it('sem dados não inventa diagnóstico', () => {
    expect(diagnose(null)).toEqual([])
  })
})

describe('rótulos e formatos', () => {
  it('traduz eventos, etapas e resultados e cai no valor original quando desconhece', () => {
    expect(eventLabel('message.received')).toBe('Mensagem recebida')
    expect(eventLabel('algo.novo')).toBe('algo.novo')
    expect(stageInfo('ingest').label).toBe('Ingestão')
    expect(stageInfo('x').tone).toBe('gray')
    expect(outcomeInfo('message_created', true)).toEqual({ label: 'Mensagem gravada', tone: 'ok' })
    expect(outcomeInfo('status_failed', false).tone).toBe('error')
    expect(outcomeInfo('inesperado', false).tone).toBe('error')
    expect(outcomeInfo('inesperado', true).tone).toBe('neutral')
  })

  it('hora com milésimos, tempo relativo e duração', () => {
    const iso = new Date(2026, 11, 8, 14, 3, 22, 481).toISOString()
    expect(clock(iso)).toBe('14:03:22.481')
    expect(clock(iso, false)).toBe('14:03:22')
    expect(clock(null)).toBe('')
    const now = Date.now()
    expect(ago(new Date(now - 3 * 60000).toISOString(), now)).toBe('há 3 min')
    expect(ago(new Date(now - 5 * 3600000).toISOString(), now)).toBe('há 5 h')
    expect(ago(null)).toBe('nunca')
    expect(duration(42)).toBe('42 ms')
    expect(duration(1500)).toBe('1,5 s')
  })

  it('etiquetas da linha: só o que existe, sem inventar', () => {
    const chips = traceChips({ externalTail: 'AB12CD', meta: { type: 'image', fromMe: true, hasMedia: true, seq: 7, durationMs: 38, lagMs: 5000, attempt: 2 } })
    expect(chips).toEqual(expect.arrayContaining(['foto', 'do celular da clínica', 'com mídia', 'nº 7', 'levou 38 ms', 'chegou 5 s depois', 'tentativa 2', 'id …AB12CD']))
    expect(traceChips({ meta: null })).toEqual([])
  })

  it('junta as linhas novas no topo sem repetir e respeita o limite', () => {
    const current = [{ id: '3' }, { id: '2' }]
    expect(mergeNewest(current, [{ id: '5' }, { id: '4' }, { id: '3' }]).map(row => row.id)).toEqual(['5', '4', '3', '2'])
    expect(mergeNewest(current, [])).toBe(current)
    expect(mergeNewest(current, [{ id: '9' }], 2).map(row => row.id)).toEqual(['9', '3'])
  })
})

const row = (id, extra = {}) => ({
  id, at: new Date().toISOString(), stage: 'ingest', event: 'message.received', outcome: 'message_created', ok: true,
  detail: null, eventId: `evt-${id}`, contact: 'Maria · …7777', externalTail: 'ABC123', meta: { type: 'text', durationMs: 20 }, ...extra,
})

describe('linha do tempo ao vivo', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
  })
  afterEach(() => vi.useRealTimers())

  const mountTimeline = (props = {}) => mount(ChatDebugTimeline, {
    props,
    global: { stubs: { StyledSelect: true, Switch: true, ChatEmpty: true } },
  })

  it('carrega as mais novas e traz só o que chegou depois do último visto', async () => {
    api.getDebugTraces.mockResolvedValueOnce({ data: { data: [row('0002'), row('0001')], nextCursor: null } })
    const wrapper = mountTimeline()
    await flushPromises()
    expect(wrapper.findAll('li.item')).toHaveLength(2)

    api.getDebugTraces.mockResolvedValueOnce({ data: { data: [row('0003')], nextCursor: null } })
    await vi.advanceTimersByTimeAsync(3100)
    await flushPromises()
    expect(api.getDebugTraces).toHaveBeenLastCalledWith(expect.objectContaining({ after: '0002' }))
    const ids = wrapper.findAll('li.item time').map(node => node.text())
    expect(ids).toHaveLength(3)
    expect(wrapper.findAll('li.item')[0].classes()).toContain('is-new')
    wrapper.unmount()
  })

  it('pausado não consulta de novo', async () => {
    api.getDebugTraces.mockResolvedValue({ data: { data: [row('0001')], nextCursor: null } })
    const wrapper = mountTimeline({ live: false })
    await flushPromises()
    api.getDebugTraces.mockClear()
    await vi.advanceTimersByTimeAsync(10000)
    expect(api.getDebugTraces).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('falha ao carregar mostra o motivo e permite tentar de novo, sem termos técnicos', async () => {
    api.getDebugTraces.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Não foi possível carregar a depuração agora.' } } })
    const wrapper = mountTimeline()
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('Não foi possível carregar a depuração agora.')
    api.getDebugTraces.mockResolvedValueOnce({ data: { data: [row('0001')], nextCursor: null } })
    await wrapper.find('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('li.item')).toHaveLength(1)
    wrapper.unmount()
  })

  it('abre a linha e o evento bruto vem da API (já redigido)', async () => {
    api.getDebugTraces.mockResolvedValueOnce({ data: { data: [row('0001')], nextCursor: null } })
    api.getDebugEvent.mockResolvedValueOnce({ data: { eventId: 'evt-0001', payload: { data: { text: '‹texto de 5 caracteres›' } } } })
    const wrapper = mountTimeline()
    await flushPromises()
    await wrapper.find('.item__main').trigger('click')
    expect(wrapper.find('.item__body').text()).toContain('message.received · message_created')
    await wrapper.find('.item__raw button').trigger('click')
    await flushPromises()
    expect(api.getDebugEvent).toHaveBeenCalledWith('evt-0001')
    expect(wrapper.find('.item__raw pre').text()).toContain('‹texto de 5 caracteres›')
    wrapper.unmount()
  })

  it('filtro por contato é enviado à API', async () => {
    api.getDebugTraces.mockResolvedValue({ data: { data: [row('0001')], nextCursor: null } })
    const wrapper = mountTimeline({ contactId: 'k1', contactLabel: 'Maria' })
    await flushPromises()
    expect(api.getDebugTraces).toHaveBeenCalledWith(expect.objectContaining({ contactId: 'k1' }))
    expect(wrapper.text()).toContain('Contato: Maria')
    wrapper.unmount()
  })
})
