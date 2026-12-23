import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'

const state = vi.hoisted(() => ({}))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => state.clinic }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => state.auth }))

const show = (person) => mount(TeamAvatar, { props: { person } })

describe('avatar da equipe', () => {
  beforeEach(() => {
    state.clinic = reactive({ currentClinic: { staff: [{ _id: 'ana', name: 'Ana', profilePhotoUrl: 'https://fotos.test/ana.jpg' }, { _id: 'bia', name: 'Bia', profilePhotoUrl: null }] } })
    state.auth = reactive({ user: { _id: 'eu', name: 'Eu', profilePhotoUrl: 'https://fotos.test/eu.jpg' } })
  })

  it('usa a foto da equipe atual só com o _id e volta para a inicial se a foto falhar', async () => {
    const avatar = show({ _id: 'ana', name: 'Ana' })
    expect(avatar.get('img').attributes('src')).toBe('https://fotos.test/ana.jpg')
    await avatar.get('img').trigger('error')
    expect(avatar.find('img').exists()).toBe(false)
    expect(avatar.text()).toBe('A')
    expect(show({ _id: 'bia', name: 'Bia' }).text()).toBe('B')
    expect(show({ _id: 'eu', name: 'Eu' }).get('img').attributes('src')).toBe('https://fotos.test/eu.jpg')
  })

  it('quem saiu mostra o ícone, nunca a foto, mesmo que a resposta traga uma', () => {
    for (const person of [{ _id: 'carla', name: 'Carla' }, { _id: 'ana', name: 'Ana', photoUrl: 'https://fotos.test/ana.jpg', isFormer: true }]) {
      const avatar = show(person)
      expect(avatar.find('img').exists()).toBe(false)
      expect(avatar.classes()).toContain('is-former')
      expect(avatar.attributes('aria-label')).toBe('Não faz mais parte da equipe')
    }
  })

  it('sem a equipe carregada, ou sem identificação, não afirma que a pessoa saiu', () => {
    expect(show({ name: 'Registro antigo' }).classes()).not.toContain('is-former')
    state.clinic.currentClinic = null
    expect(show({ _id: 'carla', name: 'Carla' }).text()).toBe('C')
  })
})
