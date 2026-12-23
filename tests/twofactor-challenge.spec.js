// Desafio em duas etapas usado pelo login com senha e com Google. docs/auth/TWO_FACTOR.md
import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.hoisted(() => ({ twoFactorVerify: vi.fn(), twoFactorRecoveryStart: vi.fn(), twoFactorRecoveryConfirm: vi.fn() }))
vi.mock('@/api/twofactor', async (original) => ({ ...api, trustCredentials: (await original()).trustCredentials }))
import TwoFactorChallenge from '@/components/auth/TwoFactorChallenge.vue'
import { trustCredentials } from '@/api/twofactor'

const failure = (code) => ({ response: { status: 400, data: { error: { code, message: 'x', details: {} } } } })
const link = (wrapper, text) => wrapper.findAll('a').find((a) => a.text().includes(text))
const open = () => mount(TwoFactorChallenge, { props: { challengeToken: 'desafio' } })
beforeEach(() => { vi.resetAllMocks(); localStorage.clear() })

it('entra com código de recuperação, aceitando sem traço e em minúsculas', async () => {
  api.twoFactorVerify.mockResolvedValue({ data: { data: { access_token: 'a' } } })
  const wrapper = open()
  await link(wrapper, 'código de recuperação').trigger('click')
  const input = wrapper.find('input[name="recovery-code"]')
  await input.setValue('a1b2c')
  await wrapper.find('form').trigger('submit')
  expect(wrapper.text()).toContain('10 letras e números')
  expect(api.twoFactorVerify).not.toHaveBeenCalled()
  await input.setValue('a1b2cd3e4f')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(api.twoFactorVerify).toHaveBeenCalledWith('desafio', 'A1B2C-D3E4F', false)
  expect(wrapper.emitted('success')[0]).toEqual([{ access_token: 'a' }])
})

it('desafio vencido ou recurso desligado sempre tem saída', async () => {
  for (const [code, event] of [['challenge_invalid_or_expired', 'expired'], ['two_factor_disabled', 'unavailable']]) {
    api.twoFactorVerify.mockRejectedValueOnce(failure(code))
    const wrapper = open()
    await wrapper.find('input').setValue('123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted(event)).toHaveLength(1)
  }
  const wrapper = open()
  await link(wrapper, 'Voltar ao login').trigger('click')
  expect(wrapper.emitted('back')).toHaveLength(1)
})

it('o cookie de confiança só é pedido em navegador que já confiou', () => {
  expect(trustCredentials()).toEqual({})
  localStorage.setItem('two_factor_trusted', '1')
  expect(trustCredentials()).toEqual({ withCredentials: true })
})
