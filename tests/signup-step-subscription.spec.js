// Escolha do plano no onboarding (StepSubscription.vue): resumo com e sem campanha.
import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ user: null, createCheckoutSession: null, portal: null }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ createPortalSession: (...args) => mocks.portal(...args) }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: mocks.user }) }))
vi.mock('@/api/subscriptions/subscriptions.service', () => ({ createCheckoutSession: (...args) => mocks.createCheckoutSession(...args) }))
const { default: StepSubscription } = await import('@/components/pages/onboarding/steps/StepSubscription.vue')

const mountStep = (props = {}) => mount(StepSubscription, {
  props,
  global: {
    stubs: { ClinicLogo: true, UserDropdown: true },
    directives: { 'click-outside': {} },
  },
})
const summary = (wrapper) => wrapper.find('.checkout-summary').text()

beforeEach(() => {
  mocks.user = { name: 'Ana', signupCampaignOffer: null }
  mocks.createCheckoutSession = vi.fn().mockResolvedValue({ data: { url: 'https://checkout.stripe.test/1' } })
  mocks.portal = vi.fn().mockResolvedValue({ success: true, data: { url: 'https://portal.stripe.test/1' } })
})

it('com campanha: total hoje R$ 0,00, taxa sem data e primeira cobrança com data', () => {
  mocks.user.signupCampaignOffer = { label: 'Posicionamento Digital', trialDays: 30 }
  const wrapper = mountStep()
  const text = summary(wrapper)
  expect(text).toMatch(/Total hoje\s*R\$\s*0,00/)
  expect(text).toContain('Taxa de instalação')
  expect(text).not.toMatch(/Taxa de instalação \(em/)
  expect(text).toMatch(/Primeira cobrança em \d{2}\/\d{2}\/\d{4}/)
  expect(wrapper.text()).toContain('30 dias grátis · Posicionamento Digital')
  expect(wrapper.text()).toContain('Começar 30 dias grátis')
})

it('sem campanha: total hoje = mensalidade + taxa e sem primeira cobrança', () => {
  const wrapper = mountStep()
  const text = summary(wrapper)
  expect(text).toMatch(/Total hoje\s*R\$\s*199,90/)
  expect(text).not.toContain('Primeira cobrança')
  expect(wrapper.text()).toContain('Escolher plano')
})

it('taxa já paga ou isenta aparece como isenta', () => {
  const wrapper = mountStep({ installationFeeCharged: true })
  expect(summary(wrapper)).toContain('Isenta')
})

it('escolher plano abre o checkout do onboarding e trata erro da API', async () => {
  const assign = vi.fn()
  Object.defineProperty(window, 'location', { value: { set href(value) { assign(value) } }, configurable: true })
  const wrapper = mountStep()
  await wrapper.findAll('.plan-button')[0].trigger('click')
  await flushPromises()
  expect(mocks.createCheckoutSession).toHaveBeenCalledWith({ plan: 'premium', context: 'onboarding' })
  expect(assign).toHaveBeenCalledWith('https://checkout.stripe.test/1')

  mocks.createCheckoutSession.mockRejectedValue({ response: { data: { message: 'Plano inválido.' } } })
  await wrapper.findAll('.plan-button')[1].trigger('click')
  await flushPromises()
  expect(wrapper.find('.error-message').text()).toBe('Plano inválido.')
})

// Variantes de erro do checkout: cada falha explica o motivo e o próximo passo.
const clickPlan = async (wrapper) => {
  await wrapper.findAll('.plan-button')[1].trigger('click')
  await flushPromises()
}

it('sem conexão: avisa que nada foi cobrado e oferece tentar de novo', async () => {
  mocks.createCheckoutSession.mockRejectedValue({})
  const wrapper = mountStep()
  await clickPlan(wrapper)
  expect(wrapper.find('.ob-notice').text()).toContain('Sem conexão com a internet')
  expect(wrapper.find('.error-message').text()).toContain('Nada foi cobrado')
  expect(wrapper.text()).toContain('Tentar novamente')
})

it('erro do servidor oferece suporte; 429 pede para aguardar; 401 pede novo login', async () => {
  const wrapper = mountStep()
  mocks.createCheckoutSession.mockRejectedValue({ response: { status: 500, data: {} } })
  await clickPlan(wrapper)
  expect(wrapper.text()).toContain('Falar com o suporte')

  mocks.createCheckoutSession.mockRejectedValue({ response: { status: 429, data: {} } })
  await clickPlan(wrapper)
  expect(wrapper.find('.ob-notice').text()).toContain('Muitas tentativas')

  mocks.createCheckoutSession.mockRejectedValue({ response: { status: 401, data: {} } })
  await clickPlan(wrapper)
  expect(wrapper.text()).toContain('Entrar novamente')
})

it('teste ativo (409 TRIAL_ACTIVE) leva ao painel; voltar emite back', async () => {
  mocks.createCheckoutSession.mockRejectedValue({ response: { status: 409, data: { code: 'TRIAL_ACTIVE' } } })
  const wrapper = mountStep()
  await clickPlan(wrapper)
  const panel = wrapper.findAll('.ob-notice-btn').find((b) => b.text().includes('Ir para o painel'))
  await panel.trigger('click')
  expect(wrapper.emitted('dashboard')).toHaveLength(1)
  await wrapper.find('.back-button').trigger('click')
  expect(wrapper.emitted('back')).toHaveLength(1)
})

it('cabeçalho mostra clínica com CNPJ e não exibe o card da Stripe', () => {
  mocks.user.clinic = { name: 'Clínica Sorriso Vivo', cnpj: '12345678000190' }
  const wrapper = mountStep()
  expect(wrapper.find('.clinic-chip').text()).toContain('Clínica Sorriso Vivo')
  expect(wrapper.find('.clinic-chip').text()).toContain('CNPJ 12.345.678/0001-90')
  expect(wrapper.text()).not.toContain('Pagamento protegido por')
  mocks.user.clinic = { name: 'Sem CNPJ' }
  expect(mountStep().find('.clinic-chip').text()).toContain('CNPJ não informado')
})

// Erros tipados da API (envelope { error: { code, message, details } }).
it('lê o envelope da API: indisponível pede nova tentativa; configuração pede suporte', async () => {
  const wrapper = mountStep()
  mocks.createCheckoutSession.mockRejectedValue({ response: { status: 503, data: { error: { code: 'CHECKOUT_UNAVAILABLE', message: 'Stripe fora do ar. Nada foi cobrado.', details: { action: 'retry', retryable: true } } } } })
  await clickPlan(wrapper)
  expect(wrapper.find('.error-message').text()).toBe('Stripe fora do ar. Nada foi cobrado.')
  expect(wrapper.text()).toContain('Tentar novamente')

  mocks.createCheckoutSession.mockRejectedValue({ response: { status: 502, data: { error: { code: 'CHECKOUT_CONFIG_ERROR', message: 'Plano indisponível.', details: { action: 'support', retryable: false } } } } })
  await clickPlan(wrapper)
  expect(wrapper.find('.ob-notice').text()).toContain('Este plano não pôde ser aberto agora')
  expect(wrapper.text()).not.toContain('Tentar novamente')
  expect(wrapper.text()).toContain('Falar com o suporte')
})

it('limite da Stripe: botão de tentar de novo espera a contagem', async () => {
  vi.useFakeTimers()
  const wrapper = mountStep()
  mocks.createCheckoutSession.mockRejectedValue({ response: { status: 429, data: { error: { code: 'CHECKOUT_RATE_LIMITED', message: 'Aguarde.', details: { action: 'wait', retryable: true, retryAfterSeconds: 3 } } } } })
  await clickPlan(wrapper)
  const retry = () => wrapper.findAll('.ob-notice-btn').find((b) => b.text().includes('Tentar novamente'))
  expect(retry().attributes('disabled')).toBeDefined()
  expect(retry().text()).toContain('3s')
  await vi.advanceTimersByTimeAsync(3100)
  expect(retry().attributes('disabled')).toBeUndefined()
  vi.useRealTimers()
})

it('retorno cancelado e cartão recusado mostram avisos próprios', async () => {
  const canceled = mountStep({ returnState: 'canceled' })
  expect(canceled.find('.ob-notice').text()).toContain('Checkout cancelado')
  expect(canceled.find('.ob-notice').text()).toContain('nada foi cobrado')

  mocks.user.paymentIssue = { message: 'O banco não aprovou.' }
  const declined = mountStep({ returnState: 'declined' })
  expect(declined.find('.ob-notice').text()).toContain('Pagamento não aprovado')
  expect(declined.find('.ob-notice').text()).toContain('O banco não aprovou.')
  const assign = vi.fn()
  Object.defineProperty(window, 'location', { value: { set href(value) { assign(value) } }, configurable: true })
  await declined.findAll('.ob-notice-btn')[0].trigger('click')
  await flushPromises()
  expect(mocks.portal).toHaveBeenCalled()
  expect(assign).toHaveBeenCalledWith('https://portal.stripe.test/1')
})
