// O que vai para o Sentry e como o app se recupera de arquivo que não baixou e de conexão que caiu.
// Documentação: docs/observabilidade.md e docs/carregamento-telas.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import axios from 'axios'
import { createPinia, setActivePinia } from 'pinia'

const mocks = vi.hoisted(() => ({ capture: vi.fn() }))
vi.mock('@/services/firebase', () => ({ messaging: null, messagingReady: Promise.resolve(), getToken: vi.fn(), onMessage: vi.fn() }))
vi.mock('@/services/clarity', () => ({ trackClarityEvent: vi.fn() }))
vi.mock('@sentry/vue', () => ({ captureException: mocks.capture, setUser: vi.fn() }))
import api from '@/api/index'
import { isApiUnavailable } from '@/services/apiAvailability'
import { isMonitoredHost } from '@/services/sentryPolicy'

const CHUNK_ERROR = 'Failed to fetch dynamically imported module: http://localhost:3000/assets/Tela-abc.js'
const fail = (config, status) => new axios.AxiosError('falha', 'ERR_BAD_REQUEST', config, {}, { status, data: {}, config })
const offline = (config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config, {})
const ok = (config) => ({ data: 'ok', status: 200, headers: {}, config })

beforeEach(() => {
  vi.useFakeTimers()
  mocks.capture.mockClear()
  localStorage.clear()
  setActivePinia(createPinia())
  isApiUnavailable.value = false
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('respostas da API', () => {
  it('409 é resposta prevista e não vai ao Sentry; 400 e 500 continuam indo', async () => {
    for (const [status, times] of [[409, 0], [400, 1], [500, 2]]) {
      await expect(api.get('/v2/x', { skipAuth: true, adapter: async (config) => { throw fail(config, status) } })).rejects.toBeDefined()
      expect(mocks.capture).toHaveBeenCalledTimes(times)
    }
  })

  it('consulta que perde a conexão tenta de novo e se recupera sem aviso', async () => {
    const adapter = vi.fn().mockImplementationOnce(async (config) => { throw offline(config) }).mockImplementation(async (config) => ok(config))
    const request = api.get('/v2/chat/summary', { skipAuth: true, adapter })
    await vi.advanceTimersByTimeAsync(1000)
    await expect(request).resolves.toMatchObject({ data: 'ok' })
    expect(adapter).toHaveBeenCalledTimes(2)
    expect(adapter.mock.calls[1][0].url).toBe('/v2/chat/summary')
    expect(mocks.capture).not.toHaveBeenCalled()
    expect(isApiUnavailable.value).toBe(false)
  })

  it('se a segunda tentativa também falhar, avisa e registra uma vez só', async () => {
    const adapter = vi.fn(async (config) => { throw offline(config) })
    const request = expect(api.get('/v2/x', { skipAuth: true, adapter })).rejects.toMatchObject({ code: 'ERR_NETWORK' })
    await vi.advanceTimersByTimeAsync(1000)
    await request
    expect(adapter).toHaveBeenCalledTimes(2)
    expect(mocks.capture).toHaveBeenCalledTimes(1)
    expect(isApiUnavailable.value).toBe(true)
  })

  it('envio nunca se repete sozinho', async () => {
    const adapter = vi.fn(async (config) => { throw offline(config) })
    await expect(api.post('/v2/x', {}, { skipAuth: true, adapter })).rejects.toBeDefined()
    expect(adapter).toHaveBeenCalledTimes(1)
  })

  it('sem internet no aparelho, não insiste nem registra', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const adapter = vi.fn(async (config) => { throw offline(config) })
    await expect(api.get('/v2/x', { skipAuth: true, adapter })).rejects.toBeDefined()
    expect(adapter).toHaveBeenCalledTimes(1)
    expect(mocks.capture).not.toHaveBeenCalled()
  })
})

describe('arquivo do app que não baixou', () => {
  // `recovering` vive no módulo: cada teste carrega uma cópia nova.
  const fresh = async () => {
    vi.resetModules()
    return { ...(await import('@/services/assetRecovery')), ...(await import('@/services/sentryPolicy')) }
  }

  it('busca de novo, sem cache, o arquivo citado no erro', async () => {
    const fetchMock = vi.fn().mockResolvedValue({})
    vi.stubGlobal('fetch', fetchMock)
    const { refreshFailedAssets } = await fresh()
    await refreshFailedAssets(new Error(CHUNK_ERROR.replace('http://localhost:3000', window.location.origin)))
    expect(fetchMock.mock.calls).toEqual([[`${window.location.origin}/assets/Tela-abc.js`, { cache: 'reload' }]])
  })

  it('no Safari, que não cita o arquivo, confere só os do app pedidos há pouco', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('x'))
    vi.stubGlobal('fetch', fetchMock)
    const now = performance.now()
    performance.getEntriesByType = vi.fn(() => [
      { name: `${window.location.origin}/assets/Nova.js`, startTime: now },
      { name: `${window.location.origin}/assets/Antiga.js`, startTime: now - 60000 },
      { name: 'https://outro.com/assets/x.js', startTime: now },
      { name: `${window.location.origin}/v2/patients`, startTime: now },
    ])
    const { refreshFailedAssets } = await fresh()
    await refreshFailedAssets(new Error('Importing a module script failed.'))
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${window.location.origin}/assets/Nova.js`])
  })

  it('rede travada não segura a recarga por mais de 3 segundos', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const { refreshFailedAssets } = await fresh()
    const done = vi.fn()
    refreshFailedAssets(new Error(CHUNK_ERROR.replace('http://localhost:3000', window.location.origin))).then(done)
    await vi.advanceTimersByTimeAsync(2900)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(done).toHaveBeenCalled()
  })

  it('o Sentry só ignora a falha que a recarga resolve', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({}))
    const { beforeSend, refreshFailedAssets } = await fresh()
    const event = {}
    const chunk = { originalException: new Error(CHUNK_ERROR) }
    expect(beforeSend(event, chunk)).toBe(event) // falhou de novo depois da recarga: a pessoa vê o aviso
    void refreshFailedAssets(chunk.originalException)
    expect(beforeSend(event, chunk)).toBeNull()
    expect(beforeSend(event, { originalException: new TypeError('x is undefined') })).toBe(event)
  })
})

describe('service worker', () => {
  it('falha no registro não vira erro solto', async () => {
    vi.stubEnv('PROD', true)
    const register = vi.fn().mockRejectedValue(new TypeError('Failed to register a ServiceWorker'))
    vi.stubGlobal('navigator', { serviceWorker: { register } })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { registerServiceWorker } = await import('@/services/serviceWorker')
    registerServiceWorker()
    window.dispatchEvent(new Event('load'))
    await vi.advanceTimersByTimeAsync(0)
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' })
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

describe('publicação', () => {
  it('prévia da Vercel não envia erros; o app publicado envia', () => {
    expect(isMonitoredHost('crm-clinica-abc.vercel.app')).toBe(false)
    expect(isMonitoredHost('app.agendadoutor.com')).toBe(true)
  })

  it('"não encontrado" em /assets nunca fica guardado no Cloudflare', () => {
    const rule = JSON.parse(readFileSync('vercel.json', 'utf8')).headers.find((item) => item.source === '/assets/(.*)')
    expect(rule.headers).toContainEqual({ key: 'Cloudflare-CDN-Cache-Control', value: 'no-store' })
    const assets = readFileSync('nginx.conf', 'utf8').match(/location \/assets\/ \{[\s\S]*?\n {2}\}/)[0]
    expect(assets).toContain('immutable";')
    expect(assets).not.toMatch(/immutable" always/)
  })
})
