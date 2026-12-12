import { expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ totp: vi.fn(), passkey: vi.fn() }))
vi.mock('@/api/oauth', () => ({ reauthWithPassword: vi.fn() }))
vi.mock('@/composables/usePasskeys', () => ({ passkeyReauth: mocks.passkey }))
vi.mock('@/composables/useTwoFactor', () => ({
  confirmWithTotp: mocks.totp,
  confirmWithRecoveryCode: vi.fn(),
  parseTwoFactorApiError: vi.fn(),
}))

import StepUpPanel from '@/components/profile/StepUpPanel.vue'

it('confirma a identidade com as seis casas do código', async () => {
  mocks.totp.mockResolvedValue({ ok: true })
  const panel = mount(StepUpPanel, {
    props: { level: 'strong', hasTwoFactor: true, actionLabel: 'gerenciar a segurança' },
  })
  expect(panel.findAll('.verification-code-input input')).toHaveLength(6)
  await panel.get('input[autocomplete="one-time-code"]').setValue('123456')
  await panel.get('form').trigger('submit')
  await flushPromises()
  expect(mocks.totp).toHaveBeenCalledWith('123456')
  expect(panel.emitted('confirmed')).toHaveLength(1)
})

it('mantém a alternativa de confirmar com chave de acesso', async () => {
  mocks.passkey.mockResolvedValue({ ok: true })
  const panel = mount(StepUpPanel, {
    props: { level: 'strong', hasTwoFactor: true, hasPasskeys: true, actionLabel: 'gerenciar a segurança' },
  })
  await panel.get('.step-up-alt').trigger('click')
  await flushPromises()
  expect(mocks.passkey).toHaveBeenCalled()
  expect(panel.emitted('confirmed')).toHaveLength(1)
})
