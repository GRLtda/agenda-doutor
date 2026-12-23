// @vitest-environment jsdom
// Tela /convite/:token: quem já tem conta aceita ou recusa.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.hoisted(() => ({ previewInvitation: vi.fn(), acceptInvitation: vi.fn(), declineInvitation: vi.fn() }))
const auth = vi.hoisted(() => ({ isAuthenticated: true, logout: vi.fn() }))
vi.mock('@/api/employees', () => api)
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { token: 'abc' }, fullPath: '/convite/abc' }), useRouter: () => ({ push: vi.fn() }) }))

import InvitationView from '@/views/pages/autenticacao/InvitationView.vue'

const open = async () => {
  const wrapper = mount(InvitationView, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return wrapper
}

describe('convite para quem já tem conta', () => {
  it('avisa que sai da clínica atual e permite recusar', async () => {
    api.previewInvitation.mockResolvedValue({ clinicName: 'Nova', roleName: 'Recepção', currentClinicName: 'Antiga', canAccept: true, reason: null })
    api.declineInvitation.mockResolvedValue({})
    const wrapper = await open()
    expect(wrapper.text()).toContain('você sai de Antiga')
    await wrapper.findAll('button').find((button) => button.text() === 'Recusar convite').trigger('click')
    await flushPromises()
    expect(api.declineInvitation).toHaveBeenCalledWith('abc')
    expect(wrapper.text()).toContain('Convite recusado')
  })

  it('avisa dos atendimentos que ficam na clínica atual', async () => {
    api.previewInvitation.mockResolvedValue({ clinicName: 'Nova', roleName: 'Recepção', currentClinicName: 'Antiga', futureAppointments: 3, canAccept: true, reason: null })
    const wrapper = await open()
    expect(wrapper.text()).toContain('Você tem 3 atendimentos marcados lá')
  })

  it('mostra o motivo quando não dá para aceitar', async () => {
    api.previewInvitation.mockResolvedValue({ clinicName: 'Nova', roleName: 'Gerente', currentClinicName: 'Minha', canAccept: false, reason: 'Você é dono(a) de uma clínica.' })
    const wrapper = await open()
    expect(wrapper.text()).toContain('Você é dono(a) de uma clínica.')
    expect(wrapper.text()).not.toContain('aceitar')
  })

  it('sem login, pede para entrar', async () => {
    auth.isAuthenticated = false
    const wrapper = await open()
    expect(wrapper.text()).toContain('Entrar para responder')
    expect(api.previewInvitation).not.toHaveBeenCalled()
  })
})
