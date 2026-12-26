/** Identidade da clínica: toda a equipe vê nome, logo e CNPJ; só quem tem `configuracoes.geral` altera. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

const auth = vi.hoisted(() => ({ store: {} as Record<string, unknown> }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth.store }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ uploadLogo: vi.fn(), updateClinicDetails: vi.fn() }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ info: vi.fn(), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }) }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: { settings: '1' } }), useRouter: () => ({ replace: vi.fn() }), onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))

import GeneralSettings from '@/views/pages/configuracoes/tabs/GeneralSettings.vue'
import SettingsView from '@/views/pages/configuracoes/SettingsView.vue'
import SettingsShell from '@/components/pages/configuracoes/SettingsShell.vue'
import { usePermissionsStore } from '@/stores/permissions'

const grant = (...permissions: string[]) => usePermissionsStore().applyFromServer({ permissionsVersion: 'v', permissions, permissionScopes: {} })
const global = { mocks: { $route: { query: {} } }, stubs: { RouterLink: true } }

beforeEach(() => {
  setActivePinia(createPinia())
  auth.store = reactive({ user: { clinic: { name: 'Clínica Sol', cnpj: '12345678000190', logoUrl: 'https://cdn.test/logo.png' } }, isLoading: false })
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
})

describe('identidade da clínica', () => {
  it('sem permissão mostra nome, logo e CNPJ, e nenhum controle existe', async () => {
    grant('agenda.view')
    const w = mount(GeneralSettings, { global })
    await flushPromises()
    expect(w.text()).toContain('Clínica Sol')
    expect(w.text()).toContain('12.345.678/0001-90')
    expect(w.find('img').attributes('src')).toBe('https://cdn.test/logo.png')
    expect(w.findAll('button, input')).toHaveLength(0)
    expect(w.text()).not.toContain('Endereços de atendimento')
  })

  it('com permissão continua editável', async () => {
    grant('configuracoes.geral', 'configuracoes.unidades')
    const w = mount(GeneralSettings, { global })
    await flushPromises()
    expect(w.text()).toContain('Alterar logo')
    expect(w.text()).toContain('Salvar')
    expect(w.text()).toContain('Endereços de atendimento')
  })

  it('Configurações abre só com a Identidade para quem não tem nenhuma permissão de configuração', async () => {
    grant('agenda.view')
    const w = mount(SettingsView, { global: { ...global, stubs: { ...global.stubs, SettingsShell: true } } })
    await flushPromises()
    expect((w.findComponent(SettingsShell).props('tabs') as Array<{ value: string }>).map((t) => t.value)).toEqual(['identidade'])
  })
})
