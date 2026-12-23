// Chaves de acesso (Passkey): catálogo de erros, cerimônias e botão na tela de login.
// Rodar: npm run test:webauthn
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// Mantém em sincronia com WEBAUTHN_ERRORS (api-agendadoutor/src/v2/acesso/auth/webauthn/webauthn.errors.ts).
const BACKEND_ERROR_CODES = [
  'webauthn_disabled', 'challenge_invalid_or_expired', 'user_cancelled', 'credential_not_found',
  'credential_already_registered', 'verification_failed', 'credential_limit_reached', 'reauth_required',
  'last_login_method', 'account_disabled', 'validation_error', 'rate_limited', 'security_blocked', 'unknown',
]

const apiMocks = vi.hoisted(() => ({
  getWebAuthnStatus: vi.fn(),
  webauthnLoginOptions: vi.fn(),
  webauthnLoginVerify: vi.fn(),
  webauthnRegisterOptions: vi.fn(),
  webauthnRegisterVerify: vi.fn(),
  webauthnReauthOptions: vi.fn(),
  webauthnReauthVerify: vi.fn(),
}))
vi.mock('@/api/webauthn', () => apiMocks)

const browserMocks = vi.hoisted(() => ({
  startRegistration: vi.fn(),
  startAuthentication: vi.fn(),
  browserSupportsWebAuthn: vi.fn(() => true),
}))
vi.mock('@simplewebauthn/browser', () => browserMocks)

const authStoreMock = vi.hoisted(() => ({ loginWithTokens: vi.fn() }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => authStoreMock }))

import {
  PASSKEY_ERROR_MESSAGES, getPasskeyErrorMessage, parsePasskeyApiError, errorFromBrowserException,
  passkeyLogin, passkeyRegister, passkeyReauth, loadPasskeyStatus, deviceSupportsPasskeys,
} from '@/composables/usePasskeys'
import PasskeyLoginSection from '@/components/auth/PasskeyLoginSection.vue'

const apiResponse = (data) => ({ data: { success: true, data } })

const apiError = (status, code, message, action) => ({
  response: { status, data: { error: { code, message, details: { error_id: 'x', action } } } },
})

beforeEach(() => {
  Object.values(apiMocks).forEach((fn) => fn.mockReset())
  browserMocks.startAuthentication.mockReset()
  browserMocks.startRegistration.mockReset()
  browserMocks.browserSupportsWebAuthn.mockImplementation(() => true)
  authStoreMock.loginWithTokens.mockReset()
  authStoreMock.loginWithTokens.mockResolvedValue({ success: true, user: { id: 1 } })
})

describe('mensagens de erro', () => {
  it('cobre todos os códigos do catálogo do backend, em português e sem termos técnicos', () => {
    const technical = /\b(http|token|state|timeout|payload|undefined|null|stack|500|404|webauthn|challenge|assertion)\b/i
    for (const code of BACKEND_ERROR_CODES) {
      expect(PASSKEY_ERROR_MESSAGES[code], code).toBeTruthy()
      expect(PASSKEY_ERROR_MESSAGES[code], code).not.toMatch(technical)
    }
  })

  it('código desconhecido cai na mensagem genérica amigável', () => {
    expect(getPasskeyErrorMessage('qualquer-coisa')).toBe(PASSKEY_ERROR_MESSAGES.unknown)
  })

  it('erro de resposta da API usa mensagem, ação e campos do backend', () => {
    const parsed = parsePasskeyApiError(
      apiError(409, 'credential_limit_reached', 'Sua conta já alcançou o limite de chaves de acesso. Remova uma antes de adicionar outra.', 'none')
    )
    expect(parsed).toMatchObject({ code: 'credential_limit_reached', action: 'none' })
    expect(parsed.message).toContain('limite')
  })

  it('sem resposta (rede caiu) vira mensagem amigável para tentar de novo', () => {
    const parsed = parsePasskeyApiError(new Error('Network Error'))
    expect(parsed.code).toBe('network')
    expect(parsed.action).toBe('retry')
    expect(parsed.message).not.toMatch(/network|erro/i)
  })
})

describe('exceções do navegador/messenger', () => {
  it('usuário cancelou no dispositivo vira "cancelada", sem acusar falha', () => {
    expect(errorFromBrowserException({ name: 'NotAllowedError' }).code).toBe('user_cancelled')
    expect(errorFromBrowserException({ name: 'AbortError' }).code).toBe('user_cancelled')
  })

  it('chave já cadastrada no messenger vira mensagem própria', () => {
    expect(errorFromBrowserException({ name: 'InvalidStateError' }).code).toBe('credential_already_registered')
  })

  it('navegador sem WebAuthn vira orientação de navegador atualizado', () => {
    const parsed = errorFromBrowserException({ name: 'NotSupportedError' })
    expect(parsed.code).toBe('not_supported')
    expect(parsed.action).toBe('use_password')
    expect(parsed.message).toContain('navegador')
  })

  it('erro desconhecido não vaza detalhe técnico', () => {
    const parsed = errorFromBrowserException(new TypeError('Cannot read properties of undefined'))
    expect(parsed.code).toBe('unknown')
    expect(parsed.message).not.toMatch(/undefined|typeerror/i)
  })
})

describe('suporte do dispositivo', () => {
  it('sem WebAuthn no navegador, as cerimônias nem começam', async () => {
    browserMocks.browserSupportsWebAuthn.mockImplementation(() => false)
    expect(deviceSupportsPasskeys()).toBe(false)
    const result = await passkeyLogin()
    expect(result.ok).toBe(false)
    expect(result.error.code).toBe('not_supported')
    expect(apiMocks.webauthnLoginOptions).not.toHaveBeenCalled()
  })
})

describe('login por chave de acesso', () => {
  it('cerimônia completa devolve os tokens da API', async () => {
    apiMocks.webauthnLoginOptions.mockResolvedValue(apiResponse({ options: { challenge: 'x' } }))
    browserMocks.startAuthentication.mockResolvedValue({ id: 'cred-1' })
    apiMocks.webauthnLoginVerify.mockResolvedValue(apiResponse({ access_token: 'a', refresh_token: 'r', expires_in: 900 }))

    const result = await passkeyLogin()
    expect(result.ok).toBe(true)
    expect(result.tokens.access_token).toBe('a')
    expect(browserMocks.startAuthentication).toHaveBeenCalledWith({ optionsJSON: { challenge: 'x' } })
  })

  it('cancelamento no dispositivo vira mensagem amigável de tentar de novo', async () => {
    apiMocks.webauthnLoginOptions.mockResolvedValue(apiResponse({ options: {} }))
    browserMocks.startAuthentication.mockRejectedValue(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }))

    const result = await passkeyLogin()
    expect(result.ok).toBe(false)
    expect(result.error.code).toBe('user_cancelled')
    expect(result.error.message).toContain('cancelada')
  })

  it('recuso da API mantém o código estável e a mensagem pronta', async () => {
    apiMocks.webauthnLoginOptions.mockResolvedValue(apiResponse({ options: {} }))
    browserMocks.startAuthentication.mockResolvedValue({ id: 'cred-1' })
    apiMocks.webauthnLoginVerify.mockRejectedValue(apiError(404, 'credential_not_found', 'Essa chave de acesso não está mais cadastrada. Entre com e-mail e senha.', 'use_password'))

    const result = await passkeyLogin()
    expect(result.ok).toBe(false)
    expect(result.error.code).toBe('credential_not_found')
    expect(result.error.action).toBe('use_password')
  })
})

describe('cadastro e confirmação pela chave', () => {
  it('cadastro devolve a credencial registrada', async () => {
    const credential = { id: 'cred-1', name: 'Chave de acesso' }
    apiMocks.webauthnRegisterOptions.mockResolvedValue(apiResponse({ options: { challenge: 'x' } }))
    browserMocks.startRegistration.mockResolvedValue({ id: 'cred-1' })
    apiMocks.webauthnRegisterVerify.mockResolvedValue(apiResponse({ credential, registered: true }))

    const result = await passkeyRegister()
    expect(result.ok).toBe(true)
    expect(result.credential.name).toBe('Chave de acesso')
  })

  it('reauth pela chave confirma a identidade', async () => {
    apiMocks.webauthnReauthOptions.mockResolvedValue(apiResponse({ options: { challenge: 'x' } }))
    browserMocks.startAuthentication.mockResolvedValue({ id: 'cred-1' })
    apiMocks.webauthnReauthVerify.mockResolvedValue(apiResponse({ reauthenticated: true, valid_for_seconds: 600 }))

    const result = await passkeyReauth()
    expect(result.ok).toBe(true)
  })
})

describe('status do ambiente', () => {
  it('carrega o status uma vez e reutiliza o resultado', async () => {
    apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: true }))
    expect(await loadPasskeyStatus()).toBe(true)
    expect(await loadPasskeyStatus()).toBe(true)
    expect(apiMocks.getWebAuthnStatus).toHaveBeenCalledTimes(1)
  })

  it('falha de rede deixa o recurso invisível (login por senha segue)', async () => {
    apiMocks.getWebAuthnStatus.mockRejectedValue(new Error('Network Error'))
    expect(await loadPasskeyStatus({ force: true })).toBe(false)
  })
})

describe('PasskeyLoginSection', () => {
  const mountSection = () => mount(PasskeyLoginSection, { props: { disabled: false } })

  it('só aparece com recurso ativo no ambiente e navegador compatível', async () => {
    apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: true }))
    await loadPasskeyStatus({ force: true }) // aquece o estado compartilhado com o mock atual
    const wrapper = mountSection()
    await flushPromises()
    expect(wrapper.find('.passkey-button').exists()).toBe(true)
    expect(wrapper.text()).toContain('Entrar com chave de acesso')
  })

  it('some quando o recurso está desativado no ambiente', async () => {
    apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: false }))
    await loadPasskeyStatus({ force: true })
    const wrapper = mountSection()
    await flushPromises()
    expect(wrapper.find('.passkey-button').exists()).toBe(false)
  })

  it('some quando o navegador não suporta WebAuthn', async () => {
    browserMocks.browserSupportsWebAuthn.mockImplementation(() => false)
    apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: true }))
    await loadPasskeyStatus({ force: true })
    const wrapper = mountSection()
    await flushPromises()
    expect(wrapper.find('.passkey-button').exists()).toBe(false)
  })

  it('erro da cerimônia aparece inline, em português, sem termos técnicos', async () => {
    apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: true }))
    await loadPasskeyStatus({ force: true })
    apiMocks.webauthnLoginOptions.mockResolvedValue(apiResponse({ options: {} }))
    browserMocks.startAuthentication.mockRejectedValue(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }))

    const wrapper = mountSection()
    await flushPromises()
    await wrapper.find('.passkey-button').trigger('click')
    await flushPromises()

    const error = wrapper.find('.passkey-error')
    expect(error.exists()).toBe(true)
    expect(error.text()).toContain('cancelada')
    expect(wrapper.emitted('error')).toBeTruthy()
    expect(wrapper.emitted('success')).toBeFalsy()
  })

  it('sucesso salva a sessão (loginWithTokens) e emite para a tela escolher o destino', async () => {
    apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: true }))
    await loadPasskeyStatus({ force: true })
    apiMocks.webauthnLoginOptions.mockResolvedValue(apiResponse({ options: {} }))
    browserMocks.startAuthentication.mockResolvedValue({ id: 'cred-1' })
    const tokens = { access_token: 'a', refresh_token: 'r', expires_in: 900 }
    apiMocks.webauthnLoginVerify.mockResolvedValue(apiResponse(tokens))

    const wrapper = mountSection()
    await flushPromises()
    await wrapper.find('.passkey-button').trigger('click')
    await flushPromises()

    expect(authStoreMock.loginWithTokens).toHaveBeenCalledWith(tokens)
    expect(wrapper.emitted('success')).toBeTruthy()
    expect(wrapper.emitted('error')).toBeFalsy()
  })

  it('cerimônia OK mas sessão não aberta vira erro amigável (não deixa o usuário preso no login)', async () => {
    apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: true }))
    await loadPasskeyStatus({ force: true })
    apiMocks.webauthnLoginOptions.mockResolvedValue(apiResponse({ options: {} }))
    browserMocks.startAuthentication.mockResolvedValue({ id: 'cred-1' })
    apiMocks.webauthnLoginVerify.mockResolvedValue(apiResponse({ access_token: 'a', refresh_token: 'r', expires_in: 900 }))
    authStoreMock.loginWithTokens.mockResolvedValue({ success: false })

    const wrapper = mountSection()
    await flushPromises()
    await wrapper.find('.passkey-button').trigger('click')
    await flushPromises()

    expect(wrapper.find('.passkey-error').exists()).toBe(true)
    expect(wrapper.emitted('success')).toBeFalsy()
    expect(wrapper.emitted('error')).toBeTruthy()
  })
})
