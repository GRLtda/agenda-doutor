// Atualizar a página não perde os parâmetros, e trocar de tela não refaz a conferência da conta toda hora.
import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ auth: null, fresh: false }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.auth }))
vi.mock('@/stores/permissions', () => ({ usePermissionsStore: () => ({ ensureLoaded: async () => true, can: () => true, canAny: () => true }) }))
vi.mock('@/stores/attendanceSession', () => ({ useAttendanceSessionStore: () => ({ open: vi.fn() }) }))
vi.mock('@/layouts/DefaultLayout.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/auth/AuthShell.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/views/pages/autenticacao/LoginView.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/views/pages/ResumoView.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/views/pages/calendario.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/views/pages/pacientes/PatientsListView.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/views/pages/atendimentos/AppointmentsView.vue', () => ({ default: { template: '<div />' } }))
const { default: router } = await import('@/router/index.js')
const { internalPath } = await import('@/utils/internalPath')

beforeEach(() => {
  mocks.fresh = false
  mocks.auth = {
    isAuthenticated: true, hasClinic: true, user: { clinic: { subscriptionStatus: 'active', plan: 'basic' } },
    isUserFresh: () => mocks.fresh, fetchUser: vi.fn().mockResolvedValue(null),
  }
})
const go = async (path) => { await router.push(path); return router.currentRoute.value }

it.each(['/?settings=1&tab=cargos', '/?profile=1'])('%s abre o painel com os parâmetros', async (path) => {
  const route = await go(path)
  expect(route.name).toBe('resumo-dashboard')
  expect(route.fullPath).toBe(path)
})

it('sem sessão, guarda para onde voltar; a tela inicial pura vai direto ao login', async () => {
  mocks.auth.isAuthenticated = false
  await go('/login')
  expect((await go('/calendario?view=week')).query.redirect).toBe('/calendario?view=week')
  expect((await go('/?settings=1')).query.redirect).toBe('/?settings=1')
  expect((await go('/')).fullPath).toBe('/login')
  mocks.auth.isAuthenticated = true
  expect((await go('/login?redirect=/calendario')).name).toBe('calendario')
  expect((await go('/login?redirect=//outro.site')).name).toBe('resumo-dashboard')
})

it('confere a conta de novo só quando a última conferência venceu', async () => {
  await go('/pacientes')
  expect(mocks.auth.fetchUser).toHaveBeenCalledOnce()
  mocks.fresh = true
  await go('/calendario')
  await go('/pacientes')
  expect(mocks.auth.fetchUser).toHaveBeenCalledOnce()
  mocks.fresh = false
  await go('/calendario')
  expect(mocks.auth.fetchUser).toHaveBeenCalledTimes(2)
})

it('cada endereço público tem uma rota só', () => {
  const paths = router.getRoutes().filter((route) => route.name).map((route) => route.path)
  expect(new Set(paths).size).toBe(paths.length)
})

it('só aceita caminho do próprio app', () => {
  expect(internalPath('/pacientes?x=1')).toBe('/pacientes?x=1')
  for (const bad of ['//site.com', '/\\site.com', 'https://site.com', 'javascript:alert(1)', undefined, ['/a']]) expect(internalPath(bad)).toBe('')
})
