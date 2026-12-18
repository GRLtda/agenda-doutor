// Login com verificação em duas etapas: desafio adaptativo, confiança de dispositivo e recuperação.
// Rodar: npm run test:twofactor
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMocks = vi.hoisted(() => ({
  twoFactorVerify: vi.fn(),
  twoFactorRecoveryStart: vi.fn(),
  twoFactorRecoveryConfirm: vi.fn(),
}))
vi.mock('@/api/twofactor', () => apiMocks)

const routerMocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), query: {} }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: routerMocks.query, fullPath: '/login' }),
  useRouter: () => ({ push: routerMocks.push, replace: routerMocks.replace, currentRoute: { value: { query: routerMocks.query } } }),
}))

const storeMocks = vi.hoisted(() => ({ login: vi.fn(), loginWithTokens: vi.fn(), user: null }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => storeMocks }))

import { TWO_FACTOR_ERROR_MESSAGES } from '@/composables/useTwoFactor'

const apiResponse = (data) => ({ data: { success: true, data } })
const apiError = (status, code, message, action) => ({
  response: { status, data: { error: { code, message, details: { error_id: 'x', action } } } },
})

// LoginView real: monta o fluxo completo de etapas.
const { default: LoginView } = await import('@/views/pages/autenticacao/LoginView.vue')

beforeEach(() => {
  vi.clearAllMocks()
  routerMocks.query = {}
  // Login com senha devolve o desafio por padrão (2FA ativa + risco).
  storeMocks.login.mockResolvedValue({ success: false, two_factor_required: true, challenge_token: 'tok-1234567890', challenge_expires_in: 300 })
  storeMocks.loginWithTokens.mockResolvedValue({ success: true, user: { id: 1 } })
  sessionStorage.clear()
})

async function loginAndChallenge(w) {
  await w.find('input[name=email]').setValue('ana@example.com')
  await w.find('input[type=password]').setValue('senha123')
  await w.find('form.auth-form').trigger('submit')
  await flushPromises()
}

describe('catálogo', () => {
  it('mensagens em português, sem termos técnicos', () => {
    const technical = /\b(totp|hmac|aes|hash|challenge|token|http|500)\b/i
    for (const [code, message] of Object.entries(TWO_FACTOR_ERROR_MESSAGES)) {
      expect(message, code).toBeTruthy()
      expect(message, code).not.toMatch(technical)
    }
  })
})

describe('desafio no login', () => {
  it('senha OK + 2FA exige código: tela do desafio com confiança de dispositivo', async () => {
    const w = mount(LoginView)
    await flushPromises()
    await loginAndChallenge(w)
    expect(w.text()).toContain('Verificação')
    expect(w.text()).toContain('Confiar neste dispositivo por 30 dias')
    expect(w.text()).toContain('Não consigo gerar um código agora')
  })

  it('código certo conclui o login e vai ao painel', async () => {
    apiMocks.twoFactorVerify.mockResolvedValue(apiResponse({ access_token: 'a', refresh_token: 'r', expires_in: 900 }))
    const w = mount(LoginView)
    await flushPromises()
    await loginAndChallenge(w)
    await w.find('input').setValue('123456')
    await w.find('form').trigger('submit'); await flushPromises()
    expect(apiMocks.twoFactorVerify).toHaveBeenCalledWith('tok-1234567890', '123456', false)
    expect(storeMocks.loginWithTokens).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r', expires_in: 900 })
    expect(routerMocks.push).toHaveBeenCalledWith({ name: 'resumo-dashboard' })
  })

  it('clicar no texto de confiança marca o dispositivo e envia a escolha ao entrar', async () => {
    apiMocks.twoFactorVerify.mockResolvedValue(apiResponse({ access_token: 'a', refresh_token: 'r', expires_in: 900 }))
    const w = mount(LoginView, { attachTo: document.body })
    try {
      await flushPromises()
      await loginAndChallenge(w)
      const checkbox = w.get('input[name="trust-device"]')
      expect(checkbox.element.checked).toBe(false)
      await checkbox.element.closest('label').click()
      await flushPromises()
      expect(checkbox.element.checked).toBe(true)
      await w.find('input[autocomplete="one-time-code"]').setValue('123456')
      await w.find('form').trigger('submit'); await flushPromises()
      expect(apiMocks.twoFactorVerify).toHaveBeenCalledWith('tok-1234567890', '123456', true)
    } finally {
      w.unmount()
    }
  })

  it('código incompleto não chama a API e mostra o erro no campo', async () => {
    const w = mount(LoginView)
    await flushPromises()
    await loginAndChallenge(w)
    await w.find('input').setValue('12')
    await w.find('form').trigger('submit')
    expect(apiMocks.twoFactorVerify).not.toHaveBeenCalled()
    expect(w.text()).toContain('6 dígitos')
  })

  it('código errado mostra o erro no campo; desafio expirado devolve ao login', async () => {
    apiMocks.twoFactorVerify.mockRejectedValue(apiError(400, 'code_invalid', 'Esse código não confere. Confira o app autenticador e tente de novo.', 'use_recovery_code'))
    const w = mount(LoginView)
    await flushPromises()
    await loginAndChallenge(w)
    await w.find('input').setValue('999999')
    await w.find('form').trigger('submit'); await flushPromises()
    expect(w.text()).toContain('não confere')

    apiMocks.twoFactorVerify.mockRejectedValue(apiError(400, 'challenge_invalid_or_expired', 'Essa tentativa expirou. Por segurança, entre de novo para continuar.', 'retry'))
    await w.find('input').setValue('888888')
    await w.find('form').trigger('submit'); await flushPromises()
    expect(w.text()).toContain('Bem-vindo') // de volta ao login
  })
})

describe('recuperação por e-mail', () => {
  it('"não consigo gerar um código" envia por e-mail, confirma e abre a janela de 72 h', async () => {
    apiMocks.twoFactorRecoveryStart.mockResolvedValue(apiResponse({ sent: true }))
    apiMocks.twoFactorRecoveryConfirm.mockResolvedValue(apiResponse({ recovery_pending: true, ends_at: '2026-12-16T12:00:00Z' }))
    const w = mount(LoginView)
    await flushPromises()
    await loginAndChallenge(w)

    await w.findAll('.auth-footer a')[0].trigger('click') // "Não consigo gerar um código agora"
    await flushPromises()
    // O painel abre: o botão "Receber código por e-mail" dispara o envio.
    const sendButton = w.findAll('.app-button').find((b) => b.text().includes('Receber código por e-mail'))
    await sendButton.trigger('click'); await flushPromises()
    expect(apiMocks.twoFactorRecoveryStart).toHaveBeenCalledWith({ challenge_token: 'tok-1234567890' })
    expect(w.text()).toContain('Código enviado')

    await w.find('input').setValue('654321')
    await w.find('form').trigger('submit'); await flushPromises()
    expect(apiMocks.twoFactorRecoveryConfirm).toHaveBeenCalledWith('tok-1234567890', '654321')
    expect(w.text()).toContain('Recuperação')
    expect(w.text()).toContain('Entrar agora')
  })

  it('falha no envio do e-mail vira aviso com saída, sem perder o desafio', async () => {
    apiMocks.twoFactorRecoveryStart.mockRejectedValue(apiError(503, 'unknown', 'Não conseguimos concluir agora. Tente novamente em instantes. Se continuar, fale com o suporte.', 'retry'))
    const w = mount(LoginView)
    await flushPromises()
    await loginAndChallenge(w)
    await w.findAll('.auth-footer a')[0].trigger('click'); await flushPromises()
    const sendButton = w.findAll('.app-button').find((b) => b.text().includes('Receber código por e-mail'))
    await sendButton.trigger('click'); await flushPromises()
    expect(w.text()).toContain('Não foi possível enviar o e-mail')
    expect(w.text()).toContain('Verificação') // ainda na tela do desafio
  })
})
