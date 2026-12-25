// Menu em duas áreas (Clínica e CRM): faixa fixa e menu que minimiza e abre por cima.
// Documentação: docs/Design System/componentes.md#menu-em-duas-areas
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { grantAllPermissions } from './helpers/grantAllPermissions'

const api = vi.hoisted(() => ({ getChatSummary: vi.fn() }))
vi.mock('@/api/chat', async original => ({ ...(await original()), ...api }))
vi.mock('@/services/firebase', () => ({ messaging: null, messagingReady: Promise.resolve(), getToken: vi.fn(), onMessage: vi.fn() }))
vi.mock('@/components/global/UserDropdown.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/global/ClinicDropdown.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/auth/SecurityAlertDot.vue', () => ({ default: { template: '<span />' } }))

const { default: AppMenu } = await import('@/components/layout/AppMenu.vue')
const { useAuthStore } = await import('@/stores/auth')
const { usePermissionsStore } = await import('@/stores/permissions')
const { useCrmStore } = await import('@/stores/crm')

let wrapper
async function build({ collapsed = false, path = '/atendimentos', mobile = false, setup } = {}) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: mobile })
  const pinia = createPinia()
  setActivePinia(pinia)
  grantAllPermissions(pinia)
  useAuthStore().user = { name: 'Ana', email: 'ana@exemplo.com', clinic: { name: 'Clínica' } }
  setup?.()
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)*', component: { template: '<div />' } }] })
  router.push(path)
  await router.isReady()
  wrapper = mount(AppMenu, { props: { collapsed }, attachTo: document.body, global: { plugins: [pinia, router], directives: { clickOutside: {} } } })
  await flushPromises()
  return router
}
const area = key => wrapper.get(`[data-area="${key}"]`)
const items = () => wrapper.findAll('.nav-text').map(node => node.text())
const peeking = () => wrapper.classes('is-peek')

beforeEach(() => {
  vi.useFakeTimers()
  api.getChatSummary.mockResolvedValue({ data: { unreadMessages: 3, permissions: ['chat.read'] } })
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers(); document.body.innerHTML = '' })

it('mostra só o menu da área da tela e troca ao navegar', async () => {
  const router = await build()
  expect(items()).toContain('Pacientes')
  expect(items()).not.toContain('Funil')
  await router.push('/workflows/execucoes')
  await flushPromises()
  expect(items()).toEqual(['Chat', 'Funil', 'Mensagens', 'Modelos', 'Workflows', 'Conexão', 'Histórico'])
  expect(area('crm').attributes('aria-current')).toBe('true')
})

it('aberto: clicar na outra área vai para a última tela dela, ou para a primeira', async () => {
  const router = await build({ path: '/pacientes' })
  await area('crm').trigger('click'); await flushPromises()
  expect(router.currentRoute.value.path).toBe('/marketing/chat')
  await router.push('/marketing/funil')
  await area('clinica').trigger('click'); await flushPromises()
  expect(router.currentRoute.value.path).toBe('/pacientes')
  await area('crm').trigger('click'); await flushPromises()
  expect(router.currentRoute.value.path).toBe('/marketing/funil')
  expect(peeking()).toBe(false)
})

it('minimizado: o mouse abre o menu daquela área sem trocar de tela e fecha ao sair', async () => {
  const router = await build({ collapsed: true })
  await area('crm').trigger('mouseenter')
  expect(peeking()).toBe(false)
  await vi.advanceTimersByTimeAsync(100)
  expect(peeking()).toBe(true)
  expect(items()).toContain('Funil')
  expect(router.currentRoute.value.path).toBe('/atendimentos')
  await wrapper.trigger('mouseleave')
  await vi.advanceTimersByTimeAsync(200)
  expect(peeking()).toBe(false)
  expect(items()).toContain('Pacientes')
})

it('passar rápido pela faixa não abre o menu', async () => {
  await build({ collapsed: true })
  await area('crm').trigger('mouseenter')
  await vi.advanceTimersByTimeAsync(50)
  await wrapper.trigger('mouseleave')
  await vi.advanceTimersByTimeAsync(500)
  expect(peeking()).toBe(false)
})

it('minimizado: clicar na área troca de tela com o menu aberto; escolher um item fecha', async () => {
  const router = await build({ collapsed: true })
  await area('crm').trigger('click'); await flushPromises()
  expect(router.currentRoute.value.path).toBe('/marketing/chat')
  expect(peeking()).toBe(true)
  await wrapper.get('a[href="/marketing/funil"]').trigger('click'); await flushPromises()
  expect(peeking()).toBe(false)
})

it('Esc e clique fora fecham, e o Esc devolve o foco para a faixa', async () => {
  await build({ collapsed: true })
  await area('clinica').trigger('click')
  wrapper.get('a[href="/pacientes"]').element.focus()
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await flushPromises()
  expect(peeking()).toBe(false)
  expect(document.activeElement).toBe(area('clinica').element)
  await area('clinica').trigger('click')
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await flushPromises()
  expect(peeking()).toBe(false)
})

it('celular: tocar na área só troca a lista', async () => {
  const router = await build({ mobile: true })
  await area('crm').trigger('click'); await flushPromises()
  expect(items()).toContain('Funil')
  expect(router.currentRoute.value.path).toBe('/atendimentos')
})

it('conta as não lidas sem ligar o chat e só com a permissão', async () => {
  await build()
  expect(wrapper.get('.app-menu__badge').text()).toBe('3')
  expect(area('crm').attributes('aria-label')).toBe('CRM, 3 mensagens não lidas')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(api.getChatSummary).toHaveBeenCalledTimes(2)
  wrapper.unmount(); api.getChatSummary.mockClear()
  await build({ setup: () => { const p = usePermissionsStore(); const can = p.can; p.can = key => key !== 'chat.read' && can(key) } })
  expect(api.getChatSummary).not.toHaveBeenCalled()
  expect(wrapper.find('.app-menu__badge').exists()).toBe(false)
})

it('sem não lidas, a bola avisa WhatsApp com problema', async () => {
  api.getChatSummary.mockResolvedValue({ data: { unreadMessages: 0, permissions: ['chat.read'] } })
  await build({ setup: () => { useCrmStore().status = 'api_error' } })
  expect(wrapper.find('.app-menu__alert').exists()).toBe(true)
  expect(area('crm').attributes('aria-label')).toBe('CRM, WhatsApp com problema')
})
