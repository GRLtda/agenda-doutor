import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ request: vi.fn(), reset: vi.fn(), fetchUser: vi.fn(), logout: vi.fn(), push: vi.fn(), store: null }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.store }))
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
  AppTabs: true, ActiveSessionsView: true, SubscriptionView: true, StorageUsage: true, ConnectedExperiences: true,
}
const { default: Login } = await import('@/views/pages/autenticacao/LoginView.vue')
const { default: Profile } = await import('@/views/pages/ProfileView.vue')
const mounted = []
const create = (component, props = {}) => { const w = mount(component, { props, global: { stubs } }); mounted.push(w); return w }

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
  await w.find('input[name=token]').setValue('123456')
  await w.find('input[type=password]').setValue('senha-nova')
  await w.find('form').trigger('submit')
  await flushPromises()
  expect(mocks.reset).toHaveBeenCalledWith({ email: 'ana@example.com', token: '123456', newPassword: 'senha-nova' })
  expect(w.text()).toContain('Faça login para continuar')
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
it('código inválido aparece no campo e conserva a nova senha para correção', async () => {
  mocks.reset.mockResolvedValue({ success: false, status: 400, error: 'Código inválido ou expirado' })
  const w = create(Login)
  await getCode(w)
  await w.find('input[name=token]').setValue('123456')
  await w.find('input[type=password]').setValue('senha-nova')
  await w.find('form').trigger('submit'); await flushPromises()
  expect(w.find('.code-error').text()).toContain('Código inválido')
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
it.each([true, false])('perfil envia código ao e-mail e mantém o fluxo correto (já tinha senha=%s)', async hasPassword => {
  mocks.store.hasPassword = hasPassword
  const w = create(Profile, { activeTab: 'security' })
  await flushPromises()
  await w.find('.sec-send-btn').trigger('click'); await flushPromises()
  expect(mocks.request).toHaveBeenCalledWith('ana@example.com')
  expect(w.find('.password-card').text()).toContain('e-mail')
  expect(w.find('.password-card').text()).not.toContain('WhatsApp')
  const fields = w.findAll('.password-card input')
  await fields[0].setValue('123456'); await w.find('.password-card input[type=password]').setValue('nova-senha')
  await w.find('.password-card .save-btn').trigger('click'); await flushPromises()
  expect(mocks.reset).toHaveBeenCalledWith({ email: 'ana@example.com', token: '123456', newPassword: 'nova-senha' })
  if (hasPassword) expect(mocks.logout).toHaveBeenCalledOnce()
  else { expect(mocks.logout).not.toHaveBeenCalled(); expect(mocks.fetchUser).toHaveBeenCalledTimes(2) }
})
