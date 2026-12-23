// @vitest-environment jsdom
// Tela /convite/:token: quem já tem conta aceita ou recusa.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.hoisted(() => ({ previewInvitation: vi.fn(), acceptInvitation: vi.fn(), declineInvitation: vi.fn() }))
const auth = vi.hoisted(() => ({ isAuthenticated: true, logout: vi.fn() }))
vi.mock('@/api/employees', () => api)
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { token: 'abc' }, fullPath: '/convite/abc' }), useRouter: () => ({ push: vi.fn() }) }))

import InvitationView from '@/views/pages/autenticacao/InvitationView.vue'

const invite = (extra = {}) => ({
  clinicName: 'Nova', clinicLogoUrl: 'https://f/nova.png', roleName: 'Recepção', currentClinicName: 'Antiga', currentClinicLogoUrl: 'https://f/antiga.png',
  futureAppointments: 0, expiresAt: '2026-12-30T15:00:00.000Z', canAccept: true, reason: null, ...extra,
})
const open = async (data) => {
  if (data) api.previewInvitation.mockResolvedValue(data)
  const wrapper = mount(InvitationView, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return wrapper
}
const button = (wrapper, text) => wrapper.findAll('button').find((item) => item.text().startsWith(text))
const click = async (wrapper, text) => { await button(wrapper, text).trigger('click'); await flushPromises() }

describe('convite para quem já tem conta', () => {
  beforeEach(() => { vi.useFakeTimers(); auth.isAuthenticated = true })
  afterEach(() => vi.useRealTimers())

  it('mostra a foto das duas clínicas e o prazo', async () => {
    const wrapper = await open(invite())
    expect(wrapper.find('img[alt="Foto de Antiga"]').attributes('src')).toBe('https://f/antiga.png')
    expect(wrapper.find('img[alt="Foto de Nova"]').attributes('src')).toBe('https://f/nova.png')
    expect(wrapper.text()).toContain('Você pode responder até 30/12/2026')
  })

  it('usa o artigo quando o nome começa com Clínica', async () => {
    const wrapper = await open(invite({ currentClinicName: 'Clínica Bela Vista' }))
    expect(wrapper.text()).toContain('você precisa sair da Clínica Bela Vista')
  })

  it('sem foto, ou com foto que não abre, mostra o ícone', async () => {
    const wrapper = await open(invite({ clinicLogoUrl: null }))
    expect(wrapper.find('img[alt="Foto de Nova"]').exists()).toBe(false)
    await wrapper.find('img[alt="Foto de Antiga"]').trigger('error')
    expect(wrapper.find('img[alt="Foto de Antiga"]').exists()).toBe(false)
  })

  it('só libera a troca depois de 10 segundos', async () => {
    api.acceptInvitation.mockResolvedValue({})
    const wrapper = await open(invite())
    await click(wrapper, 'Aceitar convite')
    expect(wrapper.text()).toContain('Você perde o acesso a Antiga')
    expect(button(wrapper, 'Confirmar em 10s').attributes('disabled')).toBeDefined()
    await vi.advanceTimersByTimeAsync(9000)
    expect(button(wrapper, 'Confirmar em 1s').attributes('disabled')).toBeDefined()
    expect(button(wrapper, 'Confirmar troca')).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1000)
    expect(api.acceptInvitation).not.toHaveBeenCalled()
    await click(wrapper, 'Confirmar troca')
    expect(api.acceptInvitation).toHaveBeenCalledWith('abc')
    expect(wrapper.text()).toContain('Agora você faz parte da equipe de Nova')
  })

  it('voltar reinicia a contagem', async () => {
    const wrapper = await open(invite())
    await click(wrapper, 'Aceitar convite')
    await vi.advanceTimersByTimeAsync(6000)
    await click(wrapper, 'Voltar ao convite')
    await click(wrapper, 'Aceitar convite')
    expect(button(wrapper, 'Confirmar em 10s')).toBeTruthy()
  })

  it('mostra o motivo quando a troca falha e deixa tentar de novo', async () => {
    api.acceptInvitation.mockRejectedValue({ response: { status: 409, data: { error: { code: 'INVITATION_NOT_ALLOWED', message: 'Não há mais vagas.' } } } })
    const wrapper = await open(invite())
    await click(wrapper, 'Aceitar convite')
    await vi.advanceTimersByTimeAsync(10000)
    await click(wrapper, 'Confirmar troca')
    expect(wrapper.text()).toContain('Não há mais vagas.')
    expect(button(wrapper, 'Confirmar troca').attributes('disabled')).toBeUndefined()
  })

  it('sem clínica atual, aceita direto', async () => {
    api.acceptInvitation.mockResolvedValue({})
    const wrapper = await open(invite({ currentClinicName: null, currentClinicLogoUrl: null }))
    await click(wrapper, 'Aceitar convite')
    expect(api.acceptInvitation).toHaveBeenCalledWith('abc')
    expect(wrapper.text()).not.toContain('clínica anterior')
  })

  it('avisa que sai da clínica atual e permite recusar', async () => {
    api.declineInvitation.mockResolvedValue({})
    const wrapper = await open(invite())
    expect(wrapper.text()).toContain('você precisa sair de Antiga')
    await click(wrapper, 'Recusar convite')
    expect(api.declineInvitation).toHaveBeenCalledWith('abc')
    expect(wrapper.text()).toContain('Você continua na equipe de Antiga')
  })

  it('avisa dos atendimentos que ficam na clínica atual', async () => {
    const wrapper = await open(invite({ futureAppointments: 3 }))
    await click(wrapper, 'Aceitar convite')
    expect(wrapper.text()).toContain('Você tem 3 atendimentos marcados lá')
  })

  it('mostra o motivo quando não dá para aceitar', async () => {
    const wrapper = await open(invite({ canAccept: false, reason: 'Você é dono(a) de uma clínica.' }))
    expect(wrapper.text()).toContain('Você é dono(a) de uma clínica.')
    expect(button(wrapper, 'Aceitar convite')).toBeUndefined()
  })

  it('com outra conta, oferece trocar de conta', async () => {
    api.previewInvitation.mockRejectedValue({ response: { status: 403, data: { error: { code: 'INVITATION_OTHER_ACCOUNT', message: 'Este convite foi enviado para outro e-mail.' } } } })
    const wrapper = await open()
    expect(wrapper.text()).toContain('Este convite foi enviado para outro e-mail.')
    expect(button(wrapper, 'Entrar com outra conta')).toBeTruthy()
  })

  it('sem login, pede para entrar', async () => {
    auth.isAuthenticated = false
    const wrapper = await open()
    expect(wrapper.text()).toContain('Entrar para responder')
    expect(api.previewInvitation).not.toHaveBeenCalled()
  })
})
