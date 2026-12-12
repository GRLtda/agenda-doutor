// Cartão "Verificação em duas etapas": ativação em etapas (QR → código → códigos de
// recuperação), desativação/regeneração com reforço e dispositivos confiáveis.
// Rodar: npm run test:twofactor
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMocks = vi.hoisted(() => ({
  getTwoFactorStatus: vi.fn(),
  twoFactorSetupStart: vi.fn(),
  twoFactorSetupConfirm: vi.fn(),
  twoFactorDisable: vi.fn(),
  twoFactorRegenerateRecoveryCodes: vi.fn(),
  twoFactorRecoveryCancel: vi.fn(),
  getTrustedDevices: vi.fn(),
  revokeTrustedDevice: vi.fn(),
}))
vi.mock('@/api/twofactor', () => apiMocks)

const oauthMocks = vi.hoisted(() => ({ reauthWithPassword: vi.fn() }))
vi.mock('@/api/oauth', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, reauthWithPassword: oauthMocks.reauthWithPassword }
})

const storeMock = vi.hoisted(() => ({
  twoFactor: { enabled: false, recoveryPending: { active: false } },
  passkeys: [],
  hasPassword: true,
  connectedIdentities: [],
  fetchUser: vi.fn(),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get twoFactor() { return storeMock.twoFactor },
    get passkeys() { return storeMock.passkeys },
    get hasPassword() { return storeMock.hasPassword },
    get connectedIdentities() { return storeMock.connectedIdentities },
    fetchUser: storeMock.fetchUser,
  }),
}))

const routerMock = vi.hoisted(() => ({ fullPath: '/perfil?tab=security' }))
vi.mock('vue-router', () => ({ useRoute: () => routerMock }))

import TwoFactorManager from '@/components/profile/TwoFactorManager.vue'
import { formatTwoFactorSecret, parseTwoFactorApiError } from '@/composables/useTwoFactor'

const apiResponse = (data) => ({ data: { success: true, data } })
const apiError = (status, code, message, action) => ({
  response: { status, data: { error: { code, message, details: { error_id: 'x', action } } } },
})

beforeEach(() => {
  Object.values(apiMocks).forEach((fn) => fn.mockReset())
  storeMock.fetchUser.mockReset()
  storeMock.hasPassword = true
  storeMock.passkeys = []
  storeMock.twoFactor = { enabled: false, recoveryPending: { active: false } }
  apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse({ enabled: false, recovery_pending: { active: false } }))
  apiMocks.getTrustedDevices.mockResolvedValue(apiResponse({ devices: [] }))
})

const mountedCards = []
afterEach(() => mountedCards.splice(0).forEach(card => card.unmount()))

const mountCard = async () => {
  const wrapper = mount(TwoFactorManager, { attachTo: document.body })
  mountedCards.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('chave secreta e mensagens', () => {
  it('formata a chave manual em grupos de 4', () => {
    expect(formatTwoFactorSecret('ABCD2345EFGH6789')).toBe('ABCD 2345 EFGH 6789')
  })
  it('catálogo traduzido sem termos técnicos', () => {
    const parsed = parseTwoFactorApiError(apiError(400, 'code_invalid', 'Esse código não confere. Confira o app autenticador e tente de novo.', 'use_recovery_code'))
    expect(parsed).toMatchObject({ code: 'code_invalid', action: 'use_recovery_code' })
    const network = parseTwoFactorApiError(new Error('boom'))
    expect(network.code).toBe('network')
    expect(network.message).not.toMatch(/boom|erro/i)
  })
})

describe('ativação', () => {
  it('configurar → reforço → QR + chave manual → código → códigos de recuperação → concluído', async () => {
    apiMocks.twoFactorSetupStart.mockResolvedValue(apiResponse({ qr_data_url: 'data:image/png;base64,x', secret: 'ABCD2345EFGH6789' }))
    apiMocks.twoFactorSetupConfirm.mockResolvedValue(apiResponse({ enabled: true, recovery_codes: ['AAAAA-11111', 'BBBBB-22222'] }))
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))

    const w = await mountCard()
    await w.find('.pk-head .app-button').trigger('click') // Configurar → painel de reforço (base)
    await flushPromises()
    expect(w.find('.step-up').exists()).toBe(true)
    await w.find('.step-up input[type=password]').setValue('senha123')
    await w.find('.step-up form').trigger('submit')
    await flushPromises()
    expect(w.find('.pk-qr').exists()).toBe(true)
    expect(w.text()).toContain('ABCD 2345 EFGH 6789')

    // Continuar (QR → código); erro no campo quando incompleto
    await w.find('.pk-actions .app-button').trigger('click')
    await w.find('input').setValue('12')
    await w.findAll('.pk-actions .app-button')[0].trigger('click') // Ativar
    expect(w.text()).toContain('6 dígitos')

    await w.find('input').setValue('123456')
    await w.findAll('.pk-actions .app-button')[0].trigger('click') // Ativar
    await flushPromises()
    expect(apiMocks.twoFactorSetupConfirm).toHaveBeenCalledWith('123456')
    expect(w.text()).toContain('códigos de recuperação')
    expect(w.findAll('.pk-codes code')).toHaveLength(2)

    // "Concluir" sem marcar que guardou: fica desabilitado até confirmar
    const conclude = w.find('.pk-actions .app-button')
    expect(conclude.attributes('disabled')).toBeDefined()
    await w.find('.pk-check input').element.closest('label').click()
    await flushPromises()
    expect(w.find('.pk-actions .app-button').attributes('disabled')).toBeUndefined()

    await w.find('.pk-actions .app-button').trigger('click')
    await flushPromises()
    expect(storeMock.fetchUser).toHaveBeenCalled()
    expect(w.find('.pk-banner.is-success').exists()).toBe(true)
  })

  it('confirmação com código errado mostra o erro no campo, sem derrubar o fluxo', async () => {
    apiMocks.twoFactorSetupStart.mockResolvedValue(apiResponse({ qr_data_url: 'data:image/png;base64,x', secret: 'ABCD2345EFGH6789' }))
    apiMocks.twoFactorSetupConfirm.mockRejectedValue(apiError(400, 'code_invalid', 'Esse código não confere. Confira o app autenticador e tente de novo.', 'use_recovery_code'))

    const w = await mountCard()
    await w.find('.pk-head .app-button').trigger('click'); await flushPromises()
    await w.find('.step-up input[type=password]').setValue('senha123')
    await w.find('.step-up form').trigger('submit'); await flushPromises()
    await w.find('.pk-actions .app-button').trigger('click') // Continuar → etapa do código
    await w.find('input').setValue('999999')
    await w.findAll('.pk-actions .app-button')[0].trigger('click'); await flushPromises() // Ativar
    expect(w.text()).toContain('não confere')
    expect(w.find('.pk-qr').exists()).toBe(false) // segue na etapa do código (sem derrubar o fluxo)
  })
})

describe('recuperação em andamento (janela de 72 h)', () => {
  it('mostra o aviso crítico com cancelamento', async () => {
    storeMock.twoFactor = { enabled: true, recoveryPending: { active: true, ends_at: '2026-12-20T12:00:00Z' } }
    apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse(storeMock.twoFactor))
    const w = await mountCard()
    expect(w.text()).toContain('Recuperação em andamento')
    const btn = w.find('.pk-banner .pk-inline-action')
    await btn.trigger('click'); await flushPromises()
    expect(apiMocks.twoFactorRecoveryCancel).toHaveBeenCalled()
    expect(storeMock.fetchUser).toHaveBeenCalled()
  })

  it('quando ativa e sem pendência, o botão abre o gerenciamento', async () => {
    storeMock.twoFactor = { enabled: true, recoveryPending: { active: false } }
    apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse(storeMock.twoFactor))
    const w = await mountCard()
    await w.find('.pk-head .app-button').trigger('click')
    expect(w.text()).toContain('Códigos de recuperação')
    expect(w.text()).toContain('Desativar verificação')
  })
})

describe('dispositivos confiáveis', () => {
  it('lista e permite revogar', async () => {
    storeMock.twoFactor = { enabled: true, recoveryPending: { active: false } }
    apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse(storeMock.twoFactor))
    apiMocks.getTrustedDevices.mockResolvedValue(apiResponse({ devices: [{ id: 'dev-1', name: 'Chrome no Windows', createdAt: '2026-12-01', expiresAt: '2026-12-31' }] }))
    apiMocks.revokeTrustedDevice.mockResolvedValue(apiResponse({ revoked: true }))

    const w = await mountCard()
    expect(w.text()).toContain('Dispositivos confiáveis')
    expect(w.text()).toContain('Chrome no Windows')
    await w.findAll('.pk-trusted-row .app-button')[0].trigger('click'); await flushPromises()
    expect(apiMocks.revokeTrustedDevice).toHaveBeenCalledWith('dev-1')
  })
})
