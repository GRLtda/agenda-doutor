// Barra de vidro do celular. Documentação: docs/barra-celular.md
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { activeTabIndex, buildMobileTabs } from '@/components/layout/mobileTabs'
import { buildSidebarSections } from '@/components/layout/sidebarSections'
import { bendAt, edgeDistance } from '@/utils/glassRefraction'

vi.mock('@/services/firebase', () => ({ messaging: null, messagingReady: Promise.resolve(), getToken: vi.fn(), onMessage: vi.fn() }))
const { default: MobileTabBar } = await import('@/components/layout/MobileTabBar.vue')
const { usePermissionsStore } = await import('@/stores/permissions')

const tabsFor = keys => buildMobileTabs(buildSidebarSections({ can: key => keys.includes(key), canAny: list => list.some(key => keys.includes(key)) }))
const base = ['resumo.view', 'agenda.view', 'atendimentos.view', 'pacientes.view']
let wrapper
async function build(permissions, path = '/') {
  const pinia = createPinia()
  setActivePinia(pinia)
  usePermissionsStore().applyFromServer({ isOwner: false, permissions })
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)*', component: { template: '<i />' } }] })
  await router.push(path)
  window.matchMedia = vi.fn().mockReturnValue({ matches: true })
  wrapper = mount(MobileTabBar, { attachTo: document.body, global: { plugins: [pinia, router] } })
  return router
}
const names = () => wrapper.findAll('.tab').map(tab => tab.text())
afterEach(() => { wrapper?.unmount(); wrapper = null; document.body.innerHTML = '' })

describe('abas', () => {
  it('são as três primeiras telas permitidas, sem buraco', () => {
    expect(tabsFor(base).map(tab => tab.text)).toEqual(['Resumo', 'Calendário', 'Atendimentos'])
    expect(tabsFor(['pacientes.view', 'procedimentos.view']).map(tab => tab.text)).toEqual(['Pacientes', 'Procedimentos'])
    expect(tabsFor([])).toEqual([])
  })
  it('acende a tela aberta, as páginas dentro dela e o Menu para o resto', () => {
    const tabs = tabsFor(base)
    expect(['/', '/calendario', '/atendimentos/1', '/pacientes'].map(path => activeTabIndex(tabs, path))).toEqual([0, 1, 2, 3])
  })
})

describe('barra', () => {
  it('marca a aba aberta e abre o menu', async () => {
    await build(base, '/calendario')
    expect(names()).toEqual(['Resumo', 'Calendário', 'Atendimentos', 'Menu'])
    expect(wrapper.find('[aria-current="page"]').text()).toBe('Calendário')
    await wrapper.find('button.tab').trigger('click')
    expect(wrapper.emitted('menu')).toHaveLength(1)
  })
  it('o + só tem o que a pessoa pode criar', async () => {
    await build([...base, 'atendimentos.create'])
    await wrapper.find('.plus').trigger('click')
    expect(wrapper.findAll('[role="menuitem"]').map(item => item.text())).toEqual(['Novo agendamento'])
    await wrapper.find('[role="menuitem"]').trigger('click')
    expect(wrapper.emitted('schedule')).toHaveLength(1)
    expect(wrapper.find('[role="menuitem"]').exists()).toBe(false)
  })
  it('sem nada para criar, o + não existe', async () => {
    await build(base)
    expect(wrapper.find('.plus').exists()).toBe(false)
  })
  it('sai de cena com o teclado aberto e devolve o espaço ao desmontar', async () => {
    await build(base)
    const input = document.body.appendChild(document.createElement('input'))
    input.focus()
    await flushPromises()
    expect(wrapper.find('.tab-bar').classes()).toContain('is-away')
    input.blur()
    await flushPromises()
    expect(wrapper.find('.tab-bar').classes()).not.toContain('is-away')
    expect(document.body.classList.contains('has-tab-bar')).toBe(true)
    wrapper.unmount()
    wrapper = null
    expect(document.body.className).toBe('')
  })
})

describe('vidro', () => {
  it('não mexe no meio e dobra cada vez mais até a borda', () => {
    expect(edgeDistance(50, 20, 100, 40, 20)).toBe(-20)
    expect(edgeDistance(50, 0, 100, 40, 20)).toBe(0)
    expect(bendAt(-20, 20)).toBe(0)
    expect(bendAt(-5, 20)).toBeGreaterThan(bendAt(-10, 20))
    expect(bendAt(0, 20)).toBe(1)
  })
})
