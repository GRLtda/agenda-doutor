// Cartão "Chaves de acesso" do perfil: lista, criar, renomear, remover e confirmação de identidade.
// Rodar: npm run test:webauthn
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, DOMWrapper } from '@vue/test-utils'

const apiMocks = vi.hoisted(() => ({
  getWebAuthnStatus: vi.fn(),
  renameWebAuthnCredential: vi.fn(),
  removeWebAuthnCredential: vi.fn(),
}))
vi.mock('@/api/webauthn', () => apiMocks)

// O cartão usa reauthWithPassword; o useOAuth (importOriginal) usa as demais funções.
const oauthMocks = vi.hoisted(() => ({
  reauthWithPassword: vi.fn(),
}))
vi.mock('@/api/oauth', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, reauthWithPassword: oauthMocks.reauthWithPassword }
})

const beginOAuthLink = vi.hoisted(() => vi.fn())
vi.mock('@/composables/useOAuth', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, beginOAuthLink }
})

const passkeyMocks = vi.hoisted(() => ({
  passkeyRegister: vi.fn(),
  passkeyReauth: vi.fn(),
  browserSupportsWebAuthn: vi.fn(() => true),
}))
vi.mock('@/composables/usePasskeys', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    passkeyRegister: passkeyMocks.passkeyRegister,
    passkeyReauth: passkeyMocks.passkeyReauth,
    deviceSupportsPasskeys: passkeyMocks.browserSupportsWebAuthn,
  }
})

const storeMock = vi.hoisted(() => ({
  passkeys: [],
  hasPassword: true,
  connectedIdentities: [],
  fetchUser: vi.fn(),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get passkeys() {
      return storeMock.passkeys
    },
    get hasPassword() {
      return storeMock.hasPassword
    },
    get connectedIdentities() {
      return storeMock.connectedIdentities
    },
    fetchUser: storeMock.fetchUser,
  }),
}))

const routerMock = vi.hoisted(() => ({ fullPath: '/perfil?tab=security' }))
vi.mock('vue-router', () => ({ useRoute: () => routerMock }))

import PasskeysManager from '@/components/profile/PasskeysManager.vue'
import { loadPasskeyStatus } from '@/composables/usePasskeys'

const apiResponse = (data) => ({ data: { success: true, data } })
const apiError = (status, code, message, action, fields) => ({
  response: { status, data: { error: { code, message, details: { error_id: 'x', action, fields } } } },
})
const credential = (id, patch = {}) => ({
  id,
  name: 'Mac da Ana',
  createdAt: '2026-12-01T12:00:00Z',
  lastUsedAt: '2026-12-10T09:00:00Z',
  deviceType: 'multiDevice',
  backedUp: true,
  ...patch,
})

beforeEach(async () => {
  Object.values(apiMocks).forEach((fn) => fn.mockReset())
  oauthMocks.reauthWithPassword.mockReset()
  passkeyMocks.passkeyRegister.mockReset()
  passkeyMocks.passkeyReauth.mockReset()
  passkeyMocks.browserSupportsWebAuthn.mockImplementation(() => true)
  beginOAuthLink.mockReset()
  storeMock.fetchUser.mockReset()
  storeMock.hasPassword = true
  storeMock.connectedIdentities = []
  sessionStorage.clear()
  apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: true }))
  // Aquece o singleton de status do composable com o mock atual.
  await loadPasskeyStatus({ force: true })
})

const mounted = []
afterEach(() => mounted.splice(0).forEach((w) => w.unmount()))

const mountManager = async () => {
  const wrapper = mount(PasskeysManager, { attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('visibilidade', () => {
  it('mostra o cartão com recurso ativo no ambiente e some quando desativado', async () => {
    const wrapper = await mountManager()
    expect(wrapper.find('.sc-head').exists()).toBe(true)

    apiMocks.getWebAuthnStatus.mockResolvedValue(apiResponse({ enabled: false }))
    await loadPasskeyStatus({ force: true })
    const hidden = mount(PasskeysManager)
    await flushPromises()
    expect(hidden.find('.sc-head').exists()).toBe(false)
  })
})

describe('lista', () => {
  it('lista as chaves com nome, selo de sincronizada e datas', async () => {
    storeMock.passkeys = [credential('cred-1'), credential('cred-2', { backedUp: false, deviceType: 'singleDevice' })]
    const wrapper = await mountManager()

    const rows = wrapper.findAll('.sec-row')
    expect(rows).toHaveLength(2)
    expect(wrapper.text()).toContain('Mac da Ana')
    expect(wrapper.text()).toContain('Sincronizada')
    expect(wrapper.text()).toContain('Neste dispositivo')
    expect(wrapper.text()).toContain('Desde 01/12/2026')
  })

  it('sem chaves mostra estado vazio convidando a adicionar', async () => {
    storeMock.passkeys = []
    const wrapper = await mountManager()
    expect(wrapper.text()).toContain('Nenhuma chave de acesso')
    expect(wrapper.text()).toContain('Adicione uma')
  })

  it('navegador sem suporte mostra o cartão com aviso, sem botão de adicionar', async () => {
    passkeyMocks.browserSupportsWebAuthn.mockImplementation(() => false)
    const wrapper = await mountManager()
    expect(wrapper.text()).toContain('não suporta chaves de acesso')
    expect(wrapper.text()).not.toContain('Adicionar')
  })
})

describe('adicionar chave (SecurityModal)', () => {
  const page = () => new DOMWrapper(document.body)
  const next = () => page().findAll('.sm-foot .app-button').at(-1)
  const open = async () => {
    await page().find('.sc-head .app-button').trigger('click')
    await flushPromises()
  }

  it('usuário com senha confirma pela senha, nomeia e cria a chave', async () => {
    storeMock.passkeys = []
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))
    passkeyMocks.passkeyRegister.mockResolvedValue({ ok: true, credential: credential('cred-novo') })
    apiMocks.renameWebAuthnCredential.mockResolvedValue(apiResponse({}))
    storeMock.fetchUser.mockResolvedValue(undefined)

    await mountManager()
    await open()
    expect(page().find('.sm-modal').exists()).toBe(true)
    expect(page().find('.step-up').classes()).toContain('is-embedded')
    expect(page().text()).toContain('confirme sua identidade')
    await page().find('.step-up input').setValue('senha123')
    await next().trigger('click') // Confirmar
    await flushPromises()
    expect(oauthMocks.reauthWithPassword).toHaveBeenCalledWith('senha123')
    expect(passkeyMocks.passkeyRegister).not.toHaveBeenCalled() // só cria quando o usuário pede

    await page().find('.sm-body input').setValue('Notebook do consultório')
    await next().trigger('click') // Criar chave de acesso
    await flushPromises()
    expect(passkeyMocks.passkeyRegister).toHaveBeenCalled()
    expect(apiMocks.renameWebAuthnCredential).toHaveBeenCalledWith('cred-novo', 'Notebook do consultório')
    expect(storeMock.fetchUser).toHaveBeenCalled()
    expect(page().text()).toContain('Agora você está mais protegido')
    expect(page().find('.sm-orb').classes()).toContain('is-done')

    await next().trigger('click') // Concluir
    await flushPromises()
    expect(page().find('.sm-modal').exists()).toBe(false)
    expect(page().find('.form-alert.is-success').exists()).toBe(true)
  })

  it('nome curto demais aparece no campo e não chama o dispositivo', async () => {
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))
    await mountManager()
    await open()
    await page().find('.step-up input').setValue('senha123')
    await next().trigger('click'); await flushPromises()
    await page().find('.sm-body input').setValue('A')
    await next().trigger('click'); await flushPromises()
    expect(page().text()).toContain('Informe de 2 a 60 caracteres.')
    expect(passkeyMocks.passkeyRegister).not.toHaveBeenCalled()
  })

  it('cancelar no dispositivo vira aviso dentro do modal e permite tentar de novo', async () => {
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))
    passkeyMocks.passkeyRegister.mockResolvedValue({
      ok: false,
      error: { code: 'user_cancelled', message: 'Você cancelou no dispositivo. Toque em adicionar para tentar de novo.', action: 'retry', fields: {} },
    })
    await mountManager()
    await open()
    await page().find('.step-up input').setValue('senha123')
    await next().trigger('click'); await flushPromises()
    await next().trigger('click'); await flushPromises()
    expect(page().find('.sm-banner.is-warning').exists()).toBe(true)
    expect(page().find('.sm-modal').exists()).toBe(true)
    expect(page().text()).toContain('Pronto para criar')
  })

  it('sem chave e sem senha, confirma passando pelo Google e retoma ao voltar', async () => {
    storeMock.hasPassword = false
    storeMock.connectedIdentities = [{ provider: 'google', email: 'ana@gmail.com', linkedAt: '2026-01-01' }]
    beginOAuthLink.mockResolvedValue({ ok: true })

    await mountManager()
    await open()
    const providerButton = page().findAll('.step-up .app-button').find((b) => b.text().includes('Confirmar pelo Google'))
    expect(providerButton).toBeTruthy()
    await providerButton.trigger('click')
    await flushPromises()

    expect(beginOAuthLink).toHaveBeenCalledWith('google', { intent: 'reauth', returnTo: '/perfil?tab=security' })
    expect(JSON.parse(sessionStorage.getItem('passkey_pending_action'))).toEqual({ type: 'register' })
  })

  it('usuário sem senha, mas com chave, confirma pela própria biometria', async () => {
    storeMock.hasPassword = false
    storeMock.passkeys = [credential('cred-1')]
    passkeyMocks.passkeyReauth.mockResolvedValue({ ok: true })
    passkeyMocks.passkeyRegister.mockResolvedValue({ ok: true, credential: credential('cred-novo') })

    await mountManager()
    await open()
    const passkeyConfirm = page().findAll('.step-up .app-button').find((b) => b.text().includes('chave de acesso'))
    await passkeyConfirm.trigger('click')
    await flushPromises()
    expect(passkeyMocks.passkeyReauth).toHaveBeenCalled()
    await next().trigger('click'); await flushPromises() // Criar
    expect(passkeyMocks.passkeyRegister).toHaveBeenCalled()
  })

  it('limite de chaves da conta vira faixa amigável no modal, sem texto técnico', async () => {
    storeMock.passkeys = []
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))
    passkeyMocks.passkeyRegister.mockResolvedValue({
      ok: false,
      error: { code: 'credential_limit_reached', message: 'Sua conta já alcançou o limite de chaves de acesso. Remova uma antes de adicionar outra.', action: 'none', fields: {} },
    })
    await mountManager()
    await open()
    await page().find('.step-up input').setValue('senha123')
    await next().trigger('click'); await flushPromises()
    await next().trigger('click'); await flushPromises()
    expect(page().find('.sm-banner.is-error').text()).toContain('limite')
    expect(page().text()).not.toMatch(/429|409|limite_reached/i)
  })

  it('cancelar fecha o modal sem criar nada', async () => {
    await mountManager()
    await open()
    await page().findAll('.sm-foot .app-button')[0].trigger('click')
    expect(page().find('.sm-modal').exists()).toBe(false)
    expect(passkeyMocks.passkeyRegister).not.toHaveBeenCalled()
  })
})

describe('renomear', () => {
  it('valida o nome curto no próprio campo antes de chamar a API', async () => {
    storeMock.passkeys = [credential('cred-1')]
    const wrapper = await mountManager()

    await wrapper.findAll('.sec-row .app-button')[0].trigger('click') // Renomear
    const input = wrapper.find('.pk-rename input')
    await input.setValue('A')
    await wrapper.find('.pk-rename .app-button').trigger('click')
    await flushPromises()

    expect(wrapper.find('.pk-rename').text()).toContain('Informe de 2 a 60 caracteres.')
    expect(apiMocks.renameWebAuthnCredential).not.toHaveBeenCalled()
  })

  it('salva o novo nome e recarrega o perfil', async () => {
    storeMock.passkeys = [credential('cred-1')]
    apiMocks.renameWebAuthnCredential.mockResolvedValue(apiResponse({ credential: credential('cred-1', { name: 'Chave do notebook' }) }))

    const wrapper = await mountManager()
    await wrapper.findAll('.sec-row .app-button')[0].trigger('click')
    await wrapper.find('.pk-rename input').setValue('Chave do notebook')
    await wrapper.find('.pk-rename .app-button').trigger('click')
    await flushPromises()

    expect(apiMocks.renameWebAuthnCredential).toHaveBeenCalledWith('cred-1', 'Chave do notebook')
    expect(storeMock.fetchUser).toHaveBeenCalled()
    expect(wrapper.find('.pk-rename').exists()).toBe(false)
  })
})

describe('remover', () => {
  it('confirma pela senha e remove, com aviso de sucesso', async () => {
    storeMock.passkeys = [credential('cred-1')]
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))
    apiMocks.removeWebAuthnCredential.mockResolvedValue(apiResponse({ removed: true }))

    const wrapper = await mountManager()
    await wrapper.findAll('.sec-row .app-button')[1].trigger('click') // Remover
    await flushPromises()
    await wrapper.find('.step-up input').setValue('senha123')
    await wrapper.find('.step-up form').trigger('submit')
    await flushPromises()

    expect(apiMocks.removeWebAuthnCredential).toHaveBeenCalledWith('cred-1')
    expect(storeMock.fetchUser).toHaveBeenCalled()
    expect(wrapper.find('.form-alert.is-success').text()).toContain('removida')
  })

  it('API pedindo confirmação recente reabre o painel de identidade em vez de falhar', async () => {
    storeMock.passkeys = [credential('cred-1')]
    apiMocks.removeWebAuthnCredential.mockRejectedValue(
      apiError(403, 'reauth_required', 'Por segurança, confirme sua identidade antes de continuar.', 'reauthenticate')
    )

    const wrapper = await mountManager()
    await wrapper.findAll('.sec-row .app-button')[1].trigger('click')
    await flushPromises()

    expect(wrapper.find('.step-up').exists()).toBe(true)
  })

  it('não pode remover a única forma de acesso: mensagem orienta a definir senha', async () => {
    storeMock.passkeys = [credential('cred-1')]
    oauthMocks.reauthWithPassword.mockResolvedValue(apiResponse({ reauthenticated: true }))
    apiMocks.removeWebAuthnCredential.mockRejectedValue(
      apiError(409, 'last_login_method', 'Você não pode remover sua única forma de acesso. Defina uma senha ou conecte uma conta antes.', 'set_password')
    )

    const wrapper = await mountManager()
    await wrapper.findAll('.sec-row .app-button')[1].trigger('click')
    await wrapper.find('.step-up input').setValue('senha123')
    await wrapper.find('.step-up form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.form-alert.is-error').text()).toContain('Defina uma senha')
  })
})

describe('retorno da confirmação pelo provedor', () => {
  it('retoma a ação pendente quando a confirmação voltou válida', async () => {
    storeMock.passkeys = []
    sessionStorage.setItem('passkey_pending_action', JSON.stringify({ type: 'register' }))
    sessionStorage.setItem('oauth_result', JSON.stringify({ kind: 'reauth', at: Date.now() }))
    passkeyMocks.passkeyRegister.mockResolvedValue({ ok: true, credential: credential('cred-novo') })

    await mountManager()
    await flushPromises()

    expect(passkeyMocks.passkeyRegister).toHaveBeenCalled()
    expect(sessionStorage.getItem('passkey_pending_action')).toBe(null)
  })

  it('resultado antigo (mais de 5 minutos) é descartado', async () => {
    sessionStorage.setItem('passkey_pending_action', JSON.stringify({ type: 'register' }))
    sessionStorage.setItem('oauth_result', JSON.stringify({ kind: 'reauth', at: Date.now() - 6 * 60 * 1000 }))

    await mountManager()
    await flushPromises()

    expect(passkeyMocks.passkeyRegister).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('passkey_pending_action')).toBe(null)
  })
})
