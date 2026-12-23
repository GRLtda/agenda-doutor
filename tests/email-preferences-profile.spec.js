import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { getEmailPreferences } from '@/api/emailPreferences'
import ProfileView from '@/views/pages/ProfileView.vue'

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    user: { name: 'Ana', email: 'ana@example.test', role: 'owner' },
    fetchUser: async () => {},
  }),
}))
vi.mock('@/api/emailPreferences', () => ({
  getEmailPreferences: vi.fn(async () => ({
    data: { types: [], consent: { marketing: false } },
  })),
  updateEmailPreferences: vi.fn(),
}))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('vue-toastification', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}))

it('troca de Armazenamento para E-mails quando o modal seleciona a aba', async () => {
  const view = mount(ProfileView, {
    props: { activeTab: 'storage', hideTabs: true },
    global: { stubs: { StorageUsage: true } },
  })

  try {
    await flushPromises()
    expect(view.get('.storage-tab-wrapper').exists()).toBe(true)
    expect(getEmailPreferences).not.toHaveBeenCalled()

    await view.setProps({ activeTab: 'email' })
    await flushPromises()
    expect(view.find('.storage-tab-wrapper').exists()).toBe(false)
    expect(view.get('.email-prefs-tab-wrapper').text()).toContain('Novidades e ofertas por e-mail')
    expect(getEmailPreferences).toHaveBeenCalledOnce()

    await view.setProps({ activeTab: 'storage' })
    await flushPromises()
    expect(view.get('.storage-tab-wrapper').exists()).toBe(true)
    expect(view.find('.email-prefs-tab-wrapper').exists()).toBe(false)
  } finally {
    view.unmount()
  }
})
