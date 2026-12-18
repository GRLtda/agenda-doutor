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

it('modelo inline: cabeçalho, código e alternativas lado a lado; embutido não repete o cabeçalho', async () => {
  const props = { level: 'strong', hasTwoFactor: true, hasPasskeys: true, actionLabel: 'desativar a verificação em duas etapas' }
  const inline = mount(StepUpPanel, { props })
  expect(inline.find('.su-title').text()).toBe('Confirme que é você')
  expect(inline.find('.su-text').text()).toContain('desativar a verificação em duas etapas')
  expect(inline.findAll('.step-up-actions .app-button')).toHaveLength(2)
  expect(inline.findAll('.su-alt button').map(b => b.text())).toEqual(['Código de recuperação', 'Chave de acesso'])
  const embedded = mount(StepUpPanel, { props: { ...props, embedded: true } })
  expect(embedded.find('.su-head').exists()).toBe(false)
  expect(embedded.find('.step-up-actions').exists()).toBe(false)
})

it('falha geral no formulário inline é repassada em "failed" sem exceção solta', async () => {
  const { parseTwoFactorApiError } = await import('@/composables/useTwoFactor')
  parseTwoFactorApiError.mockReturnValue({ code: 'network', message: 'Sem conexão.', fields: {} })
  mocks.totp.mockResolvedValue({ ok: false, error: { code: 'network', message: 'Sem conexão.' } })
  const panel = mount(StepUpPanel, { props: { level: 'strong', hasTwoFactor: true, actionLabel: 'x' } })
  await panel.get('input[autocomplete="one-time-code"]').setValue('123456')
  await panel.get('form').trigger('submit')
  await flushPromises()
  expect(panel.emitted('failed')).toHaveLength(1)
  expect(panel.emitted('cancelled')).toHaveLength(1)
})
