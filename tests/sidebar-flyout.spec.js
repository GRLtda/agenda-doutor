// Sidebar principal: submenu flutuante quando a barra está recolhida.
// Documentação: docs/Design System/componentes.md#sidebar
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { grantAllPermissions } from './helpers/grantAllPermissions'

vi.mock('@/services/firebase', () => ({ messaging: null, messagingReady: Promise.resolve(), getToken: vi.fn(), onMessage: vi.fn() }))
vi.mock('@/components/global/UserDropdown.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/global/ClinicDropdown.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/auth/SecurityAlertDot.vue', () => ({ default: { template: '<span />' } }))

const { default: Sidebar } = await import('@/components/layout/Sidebar.vue')
const { useAuthStore } = await import('@/stores/auth')

const paths = [
  '/', '/calendario', '/atendimentos', '/pacientes', '/anamneses', '/termos', '/galeria',
  '/procedimentos', '/financeiro', '/financeiro/receber', '/financeiro/pagar', '/financeiro/caixa',
  '/marketing/chat', '/marketing/funil', '/marketing/mensagens', '/marketing/modelos', '/marketing/conexao', '/marketing/logs',
  '/workflows', '/estoque', '/estoque/produtos', '/estoque/lotes', '/estoque/movimentacoes',
  '/estoque/kits', '/suporte',
]

let wrapper

async function build({ collapsed = true, path = '/' } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  grantAllPermissions(pinia)
  useAuthStore().user = { name: 'Ana', email: 'ana@exemplo.com', clinic: { name: 'Clínica', plan: 'premium' } }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: paths.map((p) => ({ path: p, name: p === '/' ? 'resumo-dashboard' : p, component: { template: '<div />' } })),
  })
  router.push(path)
  await router.isReady()
  wrapper = mount(Sidebar, {
    props: { isCollapsed: collapsed },
    attachTo: document.body,
    global: { plugins: [pinia, router], directives: { clickOutside: {} } },
  })
  return { router }
}

const parent = (text) => wrapper.findAll('.parent-link').find((node) => node.attributes('aria-label') === text || node.text().includes(text))
const flyout = () => document.body.querySelector('.sidebar-flyout')

beforeEach(() => {
  vi.useFakeTimers()
  window.matchMedia = vi.fn().mockReturnValue({ matches: false })
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('Sidebar recolhida: submenu flutuante', () => {
  it('abre o painel com o nome da categoria e os subitens ao passar o mouse', async () => {
    await build()
    expect(flyout()).toBeNull()

    await parent('Prontuário').trigger('mouseenter')
    await nextTick()

    const panel = flyout()
    expect(panel).not.toBeNull()
    expect(panel.querySelector('.flyout-title').textContent).toContain('Prontuário')
    const items = [...panel.querySelectorAll('.flyout-link')].map((node) => node.textContent.trim())
    expect(items).toEqual(['Anamneses', 'Termos', 'Galeria'])
    expect(parent('Prontuário').classes()).toContain('flyout-open')
  })

  it('fecha pouco depois de o mouse sair, e continua aberto se ele for para o painel', async () => {
    await build()
    const trigger = parent('Estoque')
    await trigger.trigger('mouseenter')
    await nextTick()

    await trigger.trigger('mouseleave')
    flyout().dispatchEvent(new MouseEvent('mouseenter'))
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(flyout()).not.toBeNull()

    flyout().dispatchEvent(new MouseEvent('mouseleave'))
    vi.advanceTimersByTime(200)
    await nextTick()
    await flushPromises()
    expect(wrapper.vm.flyout.key).toBeNull()
  })

  it('troca o conteúdo ao passar de uma categoria para outra', async () => {
    await build()
    await parent('Prontuário').trigger('mouseenter')
    await nextTick()
    await parent('Estoque').trigger('mouseenter')
    await nextTick()

    const items = [...flyout().querySelectorAll('.flyout-link')].map((node) => node.textContent.trim())
    expect(items).toEqual(['Resumo', 'Produtos', 'Lotes', 'Movimentações', 'Kits'])
  })

  it('Enter abre o painel e Escape fecha devolvendo o foco ao item', async () => {
    await build()
    const trigger = parent('Financeiro')
    trigger.element.focus()
    await trigger.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(flyout()).not.toBeNull()

    flyout().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(wrapper.vm.flyout.key).toBeNull()
    expect(document.activeElement).toBe(trigger.element)
  })

  it('fecha ao clicar fora do painel', async () => {
    await build()
    await parent('Financeiro').trigger('click')
    await nextTick()
    expect(flyout()).not.toBeNull()

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(wrapper.vm.flyout.key).toBeNull()
  })

  it('fecha ao navegar por um subitem', async () => {
    const { router } = await build()
    await parent('Prontuário').trigger('mouseenter')
    await nextTick()

    await router.push('/termos')
    await flushPromises()
    expect(wrapper.vm.flyout.key).toBeNull()
  })

  it('não abre painel para categoria sem subitens liberados', async () => {
    await build()
    // Os filhos são filtrados pela permissão; sem acesso a nenhum, não há o que mostrar.
    wrapper.vm.openFlyout({ key: 'vazio', children: [] }, { currentTarget: document.body })
    await nextTick()
    expect(flyout()).toBeNull()
  })
})

describe('Sidebar expandida', () => {
  it('não abre painel flutuante: o submenu abre na própria lista', async () => {
    await build({ collapsed: false })
    const trigger = parent('Prontuário')

    await trigger.trigger('mouseenter')
    await nextTick()
    expect(flyout()).toBeNull()

    await trigger.trigger('click')
    expect(wrapper.find('.submenu-wrapper.is-open').exists()).toBe(true)
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(flyout()).toBeNull()
  })

  it('fecha o painel quando a barra é expandida', async () => {
    await build()
    await parent('Prontuário').trigger('mouseenter')
    await nextTick()
    expect(flyout()).not.toBeNull()

    await wrapper.setProps({ isCollapsed: false })
    expect(wrapper.vm.flyout.key).toBeNull()
  })
})

describe('Celular', () => {
  it('não abre painel flutuante no layout de celular', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true })
    await build()

    await parent('Prontuário').trigger('mouseenter')
    await nextTick()
    expect(flyout()).toBeNull()
  })
})
