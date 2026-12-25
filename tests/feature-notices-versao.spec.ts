/** Versão no menu e bolinha de versão nova (docs/avisos-funcionalidades.md). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { reactive } from 'vue'
import { version as versaoDoPacote } from '../package.json'

const api = vi.hoisted(() => ({ saveVersaoVista: vi.fn() }))
const auth = reactive<{ user: unknown }>({ user: null })
vi.mock('@/api/novidades', () => api)
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))

const { NOVIDADES_URL } = await import('@/stores/novidades')
const { default: BrandVersionLink } = await import('@/components/global/BrandVersionLink.vue')

const pessoa = (novidades?: object, _id = 'ana') => ({ _id, novidades })
const nova = { versao: '1.10.0', data: '2026-12-23', nova: true }
let link: VueWrapper
const abrirTela = (props = {}) => { link = mount(BrandVersionLink, { props }) }
const bolinha = () => link.find('.version-dot')

beforeEach(() => {
  setActivePinia(createPinia())
  auth.user = pessoa(nova)
  api.saveVersaoVista.mockResolvedValue(undefined)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { link?.unmount(); vi.restoreAllMocks() })

describe('versão no menu', () => {
  it('leva às novidades em outra aba e avisa também em texto', () => {
    abrirTela()
    expect(link.attributes('href')).toBe(NOVIDADES_URL)
    expect(NOVIDADES_URL).toMatch(/\/atualizacao$/)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.text()).toContain('v1.10.0')
    expect(bolinha().exists()).toBe(true)
    expect(link.attributes('aria-label')).toContain('Nova atualização')
    expect(api.saveVersaoVista).not.toHaveBeenCalled()
  })

  it('recolhida mostra a bolinha no símbolo', () => {
    abrirTela({ collapsed: true })
    expect(link.findAll('.version-dot')).toHaveLength(1)
    expect(link.find('.on-mark').exists()).toBe(true)
  })

  it('clicar tira a bolinha na hora e guarda uma vez, mesmo se um perfil atrasado chegar depois', async () => {
    abrirTela()
    await link.trigger('click')
    expect(bolinha().exists()).toBe(false)
    auth.user = pessoa({ ...nova })
    await link.trigger('click')
    expect(bolinha().exists()).toBe(false)
    expect(api.saveVersaoVista).toHaveBeenCalledTimes(1)
    expect(api.saveVersaoVista).toHaveBeenCalledWith('1.10.0')
  })

  it('volta a avisar quando o perfil traz outra versão ou outra pessoa', async () => {
    abrirTela()
    await link.trigger('click')
    auth.user = pessoa({ ...nova, versao: '1.11.0' })
    await flushPromises()
    expect(link.text()).toContain('v1.11.0')
    expect(bolinha().exists()).toBe(true)
    await link.trigger('click')
    auth.user = pessoa({ ...nova, versao: '1.11.0' }, 'bia')
    await flushPromises()
    expect(bolinha().exists()).toBe(true)
  })

  it('versão já vista não tem bolinha nem envia nada', async () => {
    auth.user = pessoa({ ...nova, nova: false })
    abrirTela()
    expect(bolinha().exists()).toBe(false)
    await link.trigger('click')
    expect(api.saveVersaoVista).not.toHaveBeenCalled()
  })

  it('sem a informação mostra a versão do pacote, sem bolinha e com o link funcionando', () => {
    for (const user of [null, pessoa(), pessoa({ versao: null, data: null, nova: false })]) {
      auth.user = user
      abrirTela()
      expect(link.text()).toContain(`v${versaoDoPacote}`)
      expect(bolinha().exists()).toBe(false)
      expect(link.attributes('href')).toBe(NOVIDADES_URL)
    }
  })

  it('falha ao guardar não derruba a tela', async () => {
    api.saveVersaoVista.mockRejectedValue(new Error('fora do ar'))
    abrirTela()
    await link.trigger('click')
    await flushPromises()
    expect(bolinha().exists()).toBe(false)
  })
})
