import { beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({
  exchange: vi.fn(), verify: vi.fn(), login: vi.fn(), replace: vi.fn(() => Promise.resolve()),
}))
vi.mock('@/api/oauth', () => ({
  getOAuthProviders: vi.fn(), startOAuth: vi.fn(), startOAuthLink: vi.fn(),
  exchangeOAuthCode: mocks.exchange, completeOAuthSignup: vi.fn(), finalizeOAuthLink: vi.fn(),
}))
vi.mock('@/api/twofactor', () => ({ twoFactorVerify: mocks.verify }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ loginWithTokens: mocks.login, fetchUser: vi.fn() }) }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: { oauth: 'login', code: 'codigo-de-uso-unico', intent: 'login' }, fullPath: '/auth/callback' }),
  useRouter: () => ({ replace: mocks.replace }),
}))

import OAuthCallbackView from '@/views/pages/autenticacao/OAuthCallbackView.vue'

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  sessionStorage.setItem('oauth_binding', 'binding-aleatorio-do-navegador-1')
  mocks.exchange.mockResolvedValue({ data: { data: { kind: 'login', two_factor_required: true, challenge_token: 'desafio-de-teste' } } })
  mocks.verify.mockResolvedValue({ data: { data: { access_token: 'a', refresh_token: 'r', expires_in: 900 } } })
  mocks.login.mockResolvedValue({ success: true })
})

it('no retorno do Google, o texto marca a confiança e a envia com o código', async () => {
  const view = mount(OAuthCallbackView, { attachTo: document.body })
  try {
    await flushPromises()
    const checkbox = view.get('input[name="trust-device"]')
    expect(checkbox.element.checked).toBe(false)
    checkbox.element.closest('label').click()
    await flushPromises()
    expect(checkbox.element.checked).toBe(true)
    await view.get('input[autocomplete="one-time-code"]').setValue('123456')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(mocks.verify).toHaveBeenCalledWith('desafio-de-teste', '123456', true)
  } finally {
    view.unmount()
  }
})
