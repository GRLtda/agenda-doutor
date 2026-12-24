// Sessão em cookie (VITE_AUTH_COOKIES) e leitura de erros da v2.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import apiClient from '@/api/index'
import { parseApiError } from '@/utils/apiError'
import { exposeErrorMessage } from '@/utils/errorBody'

const mocks = vi.hoisted(() => ({ me: vi.fn(), refresh: vi.fn(), logout: vi.fn(), login: vi.fn() }))
vi.mock('@/api/auth-v2', () => ({ getMeV2: mocks.me, refreshV2: mocks.refresh, logoutV2: mocks.logout, loginV2: mocks.login }))
vi.mock('@/router', () => ({ default: { replace: vi.fn().mockResolvedValue() } }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ setClinic: vi.fn() }) }))
vi.mock('@/stores/permissions', () => ({ usePermissionsStore: () => ({ reset: vi.fn(), applyFromServer: vi.fn(), syncVersion: vi.fn() }) }))
vi.mock('@/services/firebase', () => ({ messaging: null, messagingReady: Promise.resolve(), getToken: vi.fn(), onMessage: vi.fn() }))
vi.mock('@/services/clarity', () => ({ trackClarityEvent: vi.fn() }))
vi.mock('@sentry/vue', () => ({ setUser: vi.fn(), captureException: vi.fn() }))

const cookieData = { data: { data: { token_type: 'Cookie', expires_in: 900 } } }
const sent = async (config = {}) => {
  let request
  await apiClient.get('/patients', { ...config, adapter: async (c) => { request = c; return { data: {}, status: 200, headers: {}, config: c, statusText: 'OK' } } })
  return request
}

beforeEach(() => {
  vi.stubEnv('VITE_AUTH_COOKIES', 'true')
  localStorage.clear()
  delete apiClient.defaults.headers.common.Authorization
  setActivePinia(createPinia())
  mocks.me.mockResolvedValue({ data: { data: { id: 'u', name: 'Pessoa', token: 'nao-guardar' } } })
  mocks.logout.mockResolvedValue({})
})
afterEach(() => vi.unstubAllEnvs())

it('login guarda só a marca da sessão e envia cookies, sem Authorization', async () => {
  mocks.login.mockResolvedValue(cookieData)
  const store = useAuthStore()
  expect((await store.login({ email: 'a@b.c', password: 'x' })).success).toBe(true)
  expect(Object.keys(JSON.parse(localStorage.getItem('auth_tokens'))).sort()).toEqual(['expires_at', 'session'])
  expect(localStorage.getItem('user')).not.toContain('nao-guardar')

  const request = await sent()
  expect(request.withCredentials).toBe(true)
  expect(request.headers['X-Auth-Mode']).toBe('cookie')
  expect(request.headers.Authorization).toBeUndefined()
})

it('entrar de novo não faz logout da sessão em cookie que acabou de abrir', async () => {
  localStorage.setItem('auth_tokens', JSON.stringify({ session: 'cookie', expires_at: Date.now() + 600000 }))
  const store = useAuthStore()
  expect(store.isAuthenticated).toBe(true)
  await store.loginWithTokens({ token_type: 'Cookie', expires_in: 900 })
  expect(mocks.logout).not.toHaveBeenCalled()
})

it('rotas públicas não enviam cookie nem header', async () => {
  const request = await sent({ skipAuth: true })
  expect(request.withCredentials).toBeFalsy()
  expect(request.headers['X-Auth-Mode']).toBeUndefined()
  expect(request.headers['X-App-Version']).toBeUndefined()
})

it('toda requisição da área logada diz qual app está em uso', async () => {
  expect((await sent()).headers['X-App-Version']).toBe('dev')
  document.head.innerHTML = '<meta name="app-version" content="2026-12-23T22:41Z">'
  vi.resetModules()
  expect((await import('@/utils/appVersion')).APP_VERSION).toBe('2026-12-23T22:41Z')
  document.head.innerHTML = ''
})

it('quem já estava logado troca os tokens por cookie na primeira chamada', async () => {
  localStorage.setItem('auth_tokens', JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: Date.now() + 3600000 }))
  mocks.refresh.mockResolvedValue(cookieData)
  useAuthStore()
  const request = await sent()
  expect(mocks.refresh).toHaveBeenCalledWith('r')
  expect(request.headers.Authorization).toBeUndefined()
  expect(localStorage.getItem('auth_tokens')).not.toContain('refresh_token')
})

it('outra aba já renovou: não renova de novo', async () => {
  localStorage.setItem('auth_tokens', JSON.stringify({ session: 'cookie', expires_at: Date.now() + 10000 }))
  const store = useAuthStore()
  localStorage.setItem('auth_tokens', JSON.stringify({ session: 'cookie', expires_at: Date.now() + 900000 }))
  expect(await store.refreshTokens()).toBe(true)
  expect(mocks.refresh).not.toHaveBeenCalled()
})

it('erro da v2: campos viram { campo: mensagem } e a mensagem chega na raiz', () => {
  const data = { success: false, error: { code: 'VALIDATION_ERROR', message: 'Confira os campos.', details: { fields: [{ field: 'name', message: 'Informe o nome.' }] } } }
  expect(parseApiError({ response: { status: 400, data } }).fields).toEqual({ name: 'Informe o nome.' })
  exposeErrorMessage({ response: { data } })
  expect(data.message).toBe('Confira os campos.')
  expect(data.code).toBe('VALIDATION_ERROR')
})

it.each([
  ['http://localhost:3001/', true],
  ['http://192.168.10.222:3001/', false],
  ['https://api-dev.agendadoutor.com', false],
])('em desenvolvimento, API em %s usa cookie: %s', async (url, cookie) => {
  vi.stubEnv('VITE_API_BASE_URL', url)
  const request = await sent()
  expect(request.headers['X-Auth-Mode']).toBe(cookie ? 'cookie' : undefined)
  expect(Boolean(request.withCredentials)).toBe(cookie)
})

it('API por IP da rede: descarta a marca de cookie antiga e o login segue com token', async () => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://192.168.10.222:3001/')
  localStorage.setItem('auth_tokens', JSON.stringify({ session: 'cookie', expires_at: Date.now() + 600000 }))
  mocks.login.mockResolvedValue({ data: { data: { token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 900 } } })
  const store = useAuthStore()
  expect(store.isAuthenticated).toBe(false)
  expect((await store.login({ email: 'a@b.c', password: 'x' })).success).toBe(true)
  expect((await sent()).headers.Authorization).toBe('Bearer a')
})

it('na versão publicada o cookie não depende do endereço da API', async () => {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.agendadoutor.com')
  expect((await sent()).headers['X-Auth-Mode']).toBe('cookie')
})
