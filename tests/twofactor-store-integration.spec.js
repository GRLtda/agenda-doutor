import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const mocks = vi.hoisted(() => ({
  status: vi.fn(), trusted: vi.fn(), me: vi.fn(), refresh: vi.fn(), logout: vi.fn(), login: vi.fn(),
  replace: vi.fn(), setClinic: vi.fn(), client: { defaults: { headers: { common: {} } } },
}))
vi.mock('@/api/twofactor', () => ({
  getTwoFactorStatus: mocks.status, getTrustedDevices: mocks.trusted,
  twoFactorSetupStart: vi.fn(), twoFactorSetupConfirm: vi.fn(), twoFactorDisable: vi.fn(),
  twoFactorRegenerateRecoveryCodes: vi.fn(), twoFactorRecoveryCancel: vi.fn(),
  revokeTrustedDevice: vi.fn(),
}))
vi.mock('@/api/auth-v2', () => ({ getMeV2: mocks.me, refreshV2: mocks.refresh, logoutV2: mocks.logout, loginV2: mocks.login }))
vi.mock('@/api/index', () => ({ default: mocks.client }))
vi.mock('@/router', () => ({ default: { replace: mocks.replace } }))
vi.mock('vue-router', () => ({ useRoute: () => ({ fullPath: '/perfil?tab=security' }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ setClinic: mocks.setClinic }) }))
vi.mock('@/services/firebase', () => ({ messaging: null, messagingReady: Promise.resolve(), getToken: vi.fn(), onMessage: vi.fn() }))
vi.mock('@/services/clarity', () => ({ trackClarityEvent: vi.fn() }))
vi.mock('@sentry/vue', () => ({ setUser: vi.fn() }))

import { useAuthStore } from '@/stores/auth'
import TwoFactorManager from '@/components/profile/TwoFactorManager.vue'

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  setActivePinia(createPinia())
  mocks.trusted.mockResolvedValue({ data: { data: { devices: [] } } })
})

describe('2FA no cartão com a store real', () => {
  it('mostra ativa e permite gerenciar quando /status informa que já está ativa', async () => {
    const auth = useAuthStore()
    auth.user = { name: 'Usuária', twoFactor: { enabled: false, recoveryPending: { active: false } } }
    mocks.status.mockResolvedValue({ data: { data: { enabled: true, recoveryPending: { active: false } } } })
    const card = mount(TwoFactorManager, { attachTo: document.body, global: { stubs: { StepUpPanel: true } } })
    await flushPromises()
    expect(auth.twoFactor.enabled).toBe(true)
    expect(card.find('.status-pill').text()).toContain('Ativa')
    expect(card.find('.sc-head .app-button').text()).toContain('Gerenciar')
    await card.find('.sc-head .app-button').trigger('click')
    expect(document.body.textContent).toContain('Gerar novos códigos')
    expect(mocks.trusted).toHaveBeenCalled()
  })

  it('reflete mudanças no estado da conta e oferece reforço forte', async () => {
    const auth = useAuthStore()
    auth.user = { name: 'Usuária', twoFactor: { enabled: false, recoveryPending: { active: false } } }
    mocks.status.mockResolvedValue({ data: { data: { enabled: false, recoveryPending: { active: false } } } })
    const card = mount(TwoFactorManager, { attachTo: document.body, global: { stubs: { StepUpPanel: true } } })
    await flushPromises()
    expect(card.find('.sc-head .app-button').text()).toContain('Configurar')
    auth.user.twoFactor = { enabled: true, recoveryPending: { active: false } }
    await flushPromises()
    await card.find('.sc-head .app-button').trigger('click')
    await document.querySelector('.sm-foot .tfm-foot-actions .app-button:last-child').click()
    await flushPromises()
    await document.querySelector('.security-action.is-danger .sa-actions .app-button').click()
    await flushPromises()
    expect(document.querySelector('step-up-panel-stub')?.getAttribute('level')).toBe('strong')
  })
})
