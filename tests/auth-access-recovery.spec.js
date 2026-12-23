import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ request: vi.fn(), reset: vi.fn(), fetchUser: vi.fn(), logout: vi.fn(), push: vi.fn(), store: null }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.store }))
// Tela fora do escopo do RBAC: todas as permissões liberadas (docs/permissoes.md).
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push, currentRoute: { value: { query: {} } } }),
  // O cartão "Chaves de acesso" usa useRoute para voltar depois da confirmação pelo provedor.
  useRoute: () => ({ fullPath: '/perfil?tab=security' }),
}))
vi.mock('vue-toastification', () => ({ useToast: () => ({ error: vi.fn(), success: vi.fn() }) }))

const field = (password = false) => ({
  props: ['modelValue', 'label', 'error', 'name', 'autocomplete', 'inputAttrs'],
  emits: ['update:modelValue'],
  template: `<label :data-field="label"><input :type="${password ? "'password'" : "'text'"}" :name="name" :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" /><span class="field-error">{{ error }}</span><slot name="label-action" /></label>`,
})
const stubs = {
  FormInput: field(), PasswordInput: field(true), SocialLoginSection: true,
  AppButton: { props: ['disabled', 'loading'], template: '<button type="submit" :disabled="disabled || loading"><slot /></button>' },
  TwoFactorManager: true, PasskeysManager: true, AppTabs: true, ActiveSessionsView: true, SubscriptionView: true, StorageUsage: true, ConnectedExperiences: true,
}
const { default: Login } = await import('@/views/pages/autenticacao/LoginView.vue')
const { default: Profile } = await import('@/views/pages/ProfileView.vue')
const mounted = []
const create = (component, props = {}) => { const { attachTo, ...rest } = props; const w = mount(component, { props: rest, attachTo, global: { stubs } }); mounted.push(w); return w }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.request.mockResolvedValue({ success: true, message: 'Se houver uma conta, enviaremos um código. Confira o spam.' })
  mocks.reset.mockResolvedValue({ success: true })
  mocks.fetchUser.mockResolvedValue(undefined)
  mocks.logout.mockResolvedValue(undefined)
  mocks.store = reactive({ user: { name: 'Ana', email: 'ana@example.com', role: 'medico', clinic: {} }, hasPassword: true,
    securityAlerts: [], requestPasswordReset: mocks.request, performPasswordReset: mocks.reset, fetchUser: mocks.fetchUser, logout: mocks.logout })
})
afterEach(() => { mounted.splice(0).forEach(w => w.unmount()); vi.useRealTimers() })

async function forgot(w, email = 'ana@example.com') {
  await w.find('.link-accent').trigger('click')
  await w.find('input[name=recoveryEmail]').setValue(email)
}
async function getCode(w) { await forgot(w); await w.find('form').trigger('submit'); await flushPromises() }

it('recuperação pede e-mail, valida antes da API e mantém erro no campo', async () => {
  const w = create(Login)
  await forgot(w, '11999999999')
  await w.find('form').trigger('submit')
  expect(mocks.request).not.toHaveBeenCalled()
  expect(w.find('.field-error').text()).toContain('e-mail da sua conta')
  expect(w.text()).not.toContain('Email ou Telefone')
})
it('recuperação usa mensagem genérica e envia código junto da identidade correta', async () => {
  const w = create(Login)
  await getCode(w)
  expect(mocks.request).toHaveBeenCalledWith('ana@example.com')
  expect(w.text()).toContain('Se houver uma conta')
  expect(w.text()).toContain('15 minutos')
  // Etapa do código primeiro: a senha só aparece depois (fluxo progressivo).
  expect(w.find('input[type=password]').exists()).toBe(false)
  await w.find('input[name=token]').setValue('123456')
  await w.find('form').trigger('submit')
  await w.find('input[type=password]').setValue('senha-nova')
  await w.find('form').trigger('submit')
  await flushPromises()
  expect(mocks.reset).toHaveBeenCalledWith({ email: 'ana@example.com', token: '123456', newPassword: 'senha-nova' })
  expect(w.text()).toContain('Faça login para continuar')
})
it('código incompleto não avança para a nova senha', async () => {
  const w = create(Login)
  await getCode(w)
  await w.find('input[name=token]').setValue('123')
  await w.find('form').trigger('submit')
  expect(w.find('input[type=password]').exists()).toBe(false)
  expect(w.find('.code-error').text()).toContain('6 dígitos')
})
it('indisponibilidade não avança para código nem apaga e-mail', async () => {
  mocks.request.mockResolvedValue({ success: false, status: 503, error: 'A recuperação por e-mail está indisponível no momento.' })
  const w = create(Login)
  await forgot(w)
  await w.find('form').trigger('submit'); await flushPromises()
  expect(w.find('input[name=recoveryEmail]').element.value).toBe('ana@example.com')
  expect(w.find('input[name=token]').exists()).toBe(false)
  expect(w.text()).toContain('indisponível')
})
it('código inválido volta à etapa dele, no campo, e conserva a nova senha para correção', async () => {
  mocks.reset.mockResolvedValue({ success: false, status: 400, error: 'Código inválido ou expirado' })
  const w = create(Login)
  await getCode(w)
  await w.find('input[name=token]').setValue('123456')
  await w.find('form').trigger('submit')
  await w.find('input[type=password]').setValue('senha-nova')
  await w.find('form').trigger('submit'); await flushPromises()
  // Volta à etapa do código, com o erro no campo; a senha digitada continua guardada.
  expect(w.find('.code-error').text()).toContain('Código inválido')
  expect(w.find('input[type=password]').exists()).toBe(false)
  await w.find('form').trigger('submit')
  expect(w.find('input[type=password]').element.value).toBe('senha-nova')
})
it('envio em andamento bloqueia clique duplo', async () => {
  let finish
  mocks.request.mockImplementation(() => new Promise(resolve => { finish = resolve }))
  const w = create(Login)
  await forgot(w)
  await w.find('form').trigger('submit')
  await w.find('form').trigger('submit')
  expect(mocks.request).toHaveBeenCalledTimes(1)
  finish({ success: true }); await flushPromises()
})
const page = () => new DOMWrapper(document.body)
const modalNext = () => page().findAll('.sm-foot button').at(-1)
it.each([true, false])('perfil abre o modal, envia o código ao e-mail e mantém o fluxo correto (já tinha senha=%s)', async hasPassword => {
  mocks.store.hasPassword = hasPassword
  const w = create(Profile, { activeTab: 'security', attachTo: document.body })
  await flushPromises()
  // Etapa 1: o botão abre o modal; o código só sai quando a pessoa confirma.
  await w.find('.sec-send-btn').trigger('click'); await flushPromises()
  expect(page().find('.sm-modal').exists()).toBe(true)
  expect(mocks.request).not.toHaveBeenCalled()
  expect(page().find('.sm-modal').text()).toContain('ana@example.com')
  await modalNext().trigger('click'); await flushPromises() // Enviar código
  expect(mocks.request).toHaveBeenCalledWith('ana@example.com')
  expect(page().find('.sm-modal').text()).toContain('e-mail')
  expect(page().find('.sm-modal').text()).not.toContain('WhatsApp')
  // A senha só aparece depois do código (progressivo).
  expect(page().find('.sm-modal input[type=password]').exists()).toBe(false)
  await page().find('.sm-modal input').setValue('123456')
  await modalNext().trigger('click') // Continuar → etapa da senha
  expect(page().find('.sm-modal input[type=password]').exists()).toBe(true)
  await page().find('.sm-modal input[type=password]').setValue('nova-senha')
  await modalNext().trigger('click'); await flushPromises() // Salvar
  expect(mocks.reset).toHaveBeenCalledWith({ email: 'ana@example.com', token: '123456', newPassword: 'nova-senha' })
  // Etapa final: protegido. Quem redefiniu sai ao concluir; quem definiu continua logado.
  expect(page().find('.sm-modal').text()).toContain('Agora você está mais protegido')
  expect(mocks.logout).not.toHaveBeenCalled()
  await modalNext().trigger('click'); await flushPromises()
  if (hasPassword) expect(mocks.logout).toHaveBeenCalledOnce()
  else { expect(mocks.logout).not.toHaveBeenCalled(); expect(mocks.fetchUser).toHaveBeenCalledTimes(2) }
  expect(page().find('.sm-modal').exists()).toBe(false)
})
it('perfil só avança para a nova senha com o código completo e cancela o fluxo limpo', async () => {
  const w = create(Profile, { activeTab: 'security', attachTo: document.body })
  await flushPromises()
  await w.find('.sec-send-btn').trigger('click'); await flushPromises()
  await modalNext().trigger('click'); await flushPromises()
  await page().find('.sm-modal input').setValue('123')
  await modalNext().trigger('click')
  expect(page().find('.sm-modal input[type=password]').exists()).toBe(false)
  expect(page().find('.sm-modal .code-error').text()).toContain('6 dígitos')
  await page().findAll('.sm-foot button')[0].trigger('click') // Voltar
  await page().find('.sm-close').trigger('click')
  await flushPromises()
  expect(page().find('.sm-modal').exists()).toBe(false)
  expect(mocks.reset).not.toHaveBeenCalled()
})
it('falha ao enviar o código aparece na faixa do modal e não avança', async () => {
  mocks.request.mockResolvedValue({ success: false, status: 503, error: 'A recuperação por e-mail está indisponível no momento.' })
  const w = create(Profile, { activeTab: 'security', attachTo: document.body })
  await flushPromises()
  await w.find('.sec-send-btn').trigger('click'); await flushPromises()
  await modalNext().trigger('click'); await flushPromises()
  expect(page().find('.sm-banner.is-error').text()).toContain('indisponível')
  expect(page().find('.sm-modal input[type=password]').exists()).toBe(false)
})
