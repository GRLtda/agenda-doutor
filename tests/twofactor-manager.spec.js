// Cartão "Verificação em duas etapas": ativação em etapas (QR → código → códigos de
// recuperação), desativação/regeneração com reforço e dispositivos confiáveis.
// Rodar: npm run test:twofactor
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, DOMWrapper } from '@vue/test-utils'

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
  const wrapper = mount(TwoFactorManager, { attachTo: document.body,  })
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

describe('ativação (SecurityModal)', () => {
  const next = page => page.findAll('.sm-foot .app-button').at(-1)
  const back = page => page.findAll('.sm-foot .app-button')[0]
  const openAndConfirm = async (page) => {
    await page.find('.sc-head .app-button').trigger('click') // Configurar → modal, etapa de identidade
    await flushPromises()
    expect(page.find('.sm-modal').exists()).toBe(true)
    expect(page.find('.step-up').classes()).toContain('is-embedded')
    await page.find('.step-up input[type=password]').setValue('senha123')
    await next(page).trigger('click') // Confirmar
    await flushPromises()
  }

  it('configurar → identidade → QR + chave manual → código → códigos de recuperação → pronto', async () => {
    apiMocks.twoFactorSetupStart.mockResolvedValue(apiResponse({ qr_data_url: 'data:image/png;base64,x', secret: 'ABCD2345EFGH6789' }))
    apiMocks.twoFactorSetupConfirm.mockResolvedValue(apiResponse({ enabled: true, recovery_codes: ['AAAAA-11111', 'BBBBB-22222'] }))
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))

    await mountCard()
    const page = new DOMWrapper(document.body)
    await openAndConfirm(page)
    expect(page.find('.tfm-qr').exists()).toBe(true)
    expect(page.text()).toContain('ABCD 2345 EFGH 6789')

    await next(page).trigger('click') // Continuar → código; incompleto dá erro no campo
    await page.find('.sm-body input').setValue('12')
    await next(page).trigger('click')
    expect(page.text()).toContain('6 dígitos')
    expect(apiMocks.twoFactorSetupConfirm).not.toHaveBeenCalled()

    await page.find('.sm-body input').setValue('123456')
    await next(page).trigger('click')
    await flushPromises()
    expect(apiMocks.twoFactorSetupConfirm).toHaveBeenCalledWith('123456')
    expect(page.text()).toContain('Guarde estes códigos agora')
    expect(page.findAll('.pk-codes code')).toHaveLength(2)

    // Sem marcar que guardou: erro no campo, não avança nem fecha
    await next(page).trigger('click')
    expect(page.text()).toContain('Confirme que guardou')
    await page.find('.sm-close').trigger('click')
    expect(page.find('.sm-modal').exists()).toBe(true)

    await page.find('.pk-check input').element.closest('label').click()
    await flushPromises()
    await next(page).trigger('click') // Continuar → pronto
    expect(page.text()).toContain('Agora você está mais protegido')
    expect(page.find('.sm-orb').classes()).toContain('is-done')
    await next(page).trigger('click') // Concluir
    await flushPromises()
    expect(storeMock.fetchUser).toHaveBeenCalled()
    expect(page.find('.sm-modal').exists()).toBe(false)
    expect(page.find('.form-alert.is-success').exists()).toBe(true)
  })

  it('código errado mostra o erro no campo, sem derrubar o fluxo', async () => {
    apiMocks.twoFactorSetupStart.mockResolvedValue(apiResponse({ qr_data_url: 'data:image/png;base64,x', secret: 'ABCD2345EFGH6789' }))
    apiMocks.twoFactorSetupConfirm.mockRejectedValue(apiError(400, 'code_invalid', 'Esse código não confere. Confira o app autenticador e tente de novo.', 'use_recovery_code'))
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))

    await mountCard()
    const page = new DOMWrapper(document.body)
    await openAndConfirm(page)
    await next(page).trigger('click')
    await page.find('.sm-body input').setValue('999999')
    await next(page).trigger('click'); await flushPromises()
    expect(page.text()).toContain('não confere')
    expect(page.find('.sm-banner').exists()).toBe(false) // erro de campo não vira faixa
    expect(page.find('.tfm-qr').exists()).toBe(false) // segue na etapa do código
    await back(page).trigger('click') // Voltar → QR
    expect(page.find('.tfm-qr').exists()).toBe(true)
  })

  it('falha de conexão ao iniciar vira faixa no modal e mantém a etapa', async () => {
    apiMocks.twoFactorSetupStart.mockRejectedValue(new Error('boom'))
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))
    await mountCard()
    const page = new DOMWrapper(document.body)
    await openAndConfirm(page)
    expect(page.find('.sm-banner.is-error').text()).toContain('Confira sua conexão')
    expect(page.find('.step-up').exists()).toBe(true) // ainda na identidade, pode tentar de novo
  })

  it('limite de tentativas na confirmação da conta vira aviso, não erro', async () => {
    oauthMocks.reauthWithPassword.mockRejectedValue(apiError(429, 'rate_limited', 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.'))
    await mountCard()
    const page = new DOMWrapper(document.body)
    await page.find('.sc-head .app-button').trigger('click'); await flushPromises()
    await page.find('.step-up input[type=password]').setValue('senha123')
    await next(page).trigger('click'); await flushPromises()
    expect(page.find('.sm-banner').exists()).toBe(true)
  })

  it('cancelar fecha o modal sem chamar a API', async () => {
    await mountCard()
    const page = new DOMWrapper(document.body)
    await page.find('.sc-head .app-button').trigger('click'); await flushPromises()
    await back(page).trigger('click')
    expect(page.find('.sm-modal').exists()).toBe(false)
    expect(apiMocks.twoFactorSetupStart).not.toHaveBeenCalled()
  })
})

describe('recuperação em andamento (janela de 72 h)', () => {
  it('mostra o aviso crítico com cancelamento', async () => {
    storeMock.twoFactor = { enabled: true, recoveryPending: { active: true, ends_at: '2026-12-20T12:00:00Z' } }
    apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse(storeMock.twoFactor))
    const w = await mountCard()
    expect(w.text()).toContain('Recuperação em andamento')
    const btn = w.find('.form-alert .fa-action .app-button')
    await btn.trigger('click'); await flushPromises()
    expect(apiMocks.twoFactorRecoveryCancel).toHaveBeenCalled()
    expect(storeMock.fetchUser).toHaveBeenCalled()
  })

  it('quando ativa e sem pendência, o botão abre o gerenciamento em um modal', async () => {
    storeMock.twoFactor = { enabled: true, recoveryPending: { active: false } }
    apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse(storeMock.twoFactor))
    const w = await mountCard()
    expect(w.text()).not.toContain('Desativar verificação') // o cartão em repouso não mostra as ações
    await w.find('.sc-head .app-button').trigger('click')
    const page = new DOMWrapper(document.body)
    expect(page.find('.sm-modal').exists()).toBe(true)
    expect(page.find('.sm-head h2').text()).toContain('Gerenciar verificação em duas etapas')
    expect(page.find('.sm-body').text()).toContain('Dispositivos confiáveis')
    // rodapé: Fechar + as duas ações
    const foot = page.findAll('.sm-foot .app-button').map(b => b.text())
    expect(foot[0]).toBe('Fechar')
    expect(foot.join('|')).toContain('Gerar novos códigos')
    expect(foot.join('|')).toContain('Desativar verificação')
    await page.findAll('.sm-foot .app-button')[0].trigger('click')
    expect(page.find('.sm-modal').exists()).toBe(false)
  })

  it('Desativar abre só a tela de riscos e o Voltar retorna aos dispositivos', async () => {
    storeMock.twoFactor = { enabled: true, recoveryPending: { active: false } }
    apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse(storeMock.twoFactor))
    const w = await mountCard()
    await w.find('.sc-head .app-button').trigger('click')
    const page = new DOMWrapper(document.body)
    await page.find('.sm-foot .tfm-foot-actions .app-button.app-button--dangerous, .sm-foot .tfm-foot-actions .app-button:last-child').trigger('click')
    expect(page.find('.sm-head h2').text()).toContain('Desativar a verificação em duas etapas')
    expect(page.find('.sm-body').text()).toContain('Riscos de desativar')
    expect(page.find('.sm-body').text()).toContain('Sua conta passa a depender só da senha')
    expect(page.find('.sm-body').text()).not.toContain('Dispositivos confiáveis')
    const back = page.findAll('.sm-foot .app-button')
    expect(back).toHaveLength(1)
    expect(back[0].text()).toBe('Voltar')
    await back[0].trigger('click')
    expect(page.find('.sm-body').text()).toContain('Dispositivos confiáveis')
  })

  it('Gerar novos códigos abre só o bloco dele; gerar abre o fluxo e o Voltar retorna', async () => {
    storeMock.twoFactor = { enabled: true, recoveryPending: { active: false } }
    apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse(storeMock.twoFactor))
    const w = await mountCard()
    await w.find('.sc-head .app-button').trigger('click')
    const page = new DOMWrapper(document.body)
    await page.find('.sm-foot .tfm-foot-actions .app-button').trigger('click')
    expect(page.find('.sm-head h2').text()).toContain('Gerar novos códigos de recuperação')
    expect(page.find('.sm-body').text()).toContain('Os códigos atuais deixam de funcionar na hora.')
    await page.find('.sm-body .sa-actions .app-button').trigger('click')
    expect(page.find('.sm-head h2').text()).toContain('Confirme sua identidade')
    const back = page.findAll('.sm-foot .app-button')[0]
    expect(back.text()).toBe('Voltar')
    await back.trigger('click')
    expect(page.find('.sm-head h2').text()).toContain('Gerar novos códigos de recuperação')
  })
})

describe('dispositivos confiáveis', () => {
  it('lista e permite revogar', async () => {
    storeMock.twoFactor = { enabled: true, recoveryPending: { active: false } }
    apiMocks.getTwoFactorStatus.mockResolvedValue(apiResponse(storeMock.twoFactor))
    apiMocks.getTrustedDevices.mockResolvedValue(apiResponse({ devices: [{ id: 'dev-1', name: 'Chrome no Windows', createdAt: '2026-12-01', expiresAt: '2026-12-31' }] }))
    apiMocks.revokeTrustedDevice.mockResolvedValue(apiResponse({ revoked: true }))

    const w = await mountCard()
    await w.find('.sc-head .app-button').trigger('click')
    const page = new DOMWrapper(document.body)
    expect(page.text()).toContain('Dispositivos confiáveis')
    expect(page.text()).toContain('Chrome no Windows')
    await page.findAll('.sm-body .sec-row .app-button')[0].trigger('click'); await flushPromises()
    expect(apiMocks.revokeTrustedDevice).toHaveBeenCalledWith('dev-1')
  })
})
