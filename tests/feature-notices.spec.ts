/** Avisos de novidades: público, balão, tag "Novo" e catálogo (docs/avisos-funcionalidades.md). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { SYSTEM_ROLE_TEMPLATES, existingClinicTemplate } from '../../api-clinic/src/v2/acesso/permissions/permissions.catalog'

const api = vi.hoisted(() => ({ fetchFeatureNotices: vi.fn(), saveFeatureNotice: vi.fn() }))
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), route: { query: {} as Record<string, string> } }))
vi.mock('@/api/featureNotices', () => api)
// A parte aberta em Configurações vem do endereço: navegar aqui troca a query de verdade.
vi.mock('vue-router', async () => {
  nav.route = (await import('vue')).reactive(nav.route)
  for (const go of [nav.push, nav.replace]) go.mockImplementation(({ query }: { query: Record<string, string> }) => { nav.route.query = query })
  return { useRoute: () => nav.route, useRouter: () => nav, onBeforeRouteUpdate: vi.fn(), onBeforeRouteLeave: vi.fn() }
})
for (const tab of ['UnitsSettings', 'GeneralSettings', 'WorkingHoursSettings', 'AnamnesisTemplates', 'ConsentTermsTemplates', 'EmployeesSettings', 'RolesSettings', 'AuditLog', 'ClinicConfigSettings']) {
  vi.doMock(`@/views/pages/configuracoes/tabs/${tab}.vue`, () => ({ default: { template: '<div />' } }))
}

const { FEATURE_NOTICES } = await import('@/features/feature-notices/catalog')
const { useFeatureNoticesStore } = await import('@/stores/featureNotices')
const { usePermissionsStore } = await import('@/stores/permissions')
const { default: FeatureNoticeHost } = await import('@/features/feature-notices/FeatureNoticeHost.vue')
const { default: SettingsView } = await import('@/views/pages/configuracoes/SettingsView.vue')

const KEY = 'cargos-permissoes'
const grant = (...permissions: string[]) => usePermissionsStore().applyFromServer({ permissionsVersion: 'v', permissions, permissionScopes: {} })
const manager = () => grant('equipe.view', 'equipe.change_role')
const balloon = () => document.querySelector('.feature-balloon')
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('.feature-balloon button')].find((b) => b.textContent?.trim() === text || b.getAttribute('aria-label') === text)!
let mounted: VueWrapper[] = []
const show = async (component: unknown, props = {}) => {
  const w = mount(component as never, { props, attachTo: document.body } as never) as VueWrapper
  mounted.push(w)
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00'), toFake: ['Date'] })
  setActivePinia(createPinia())
  nav.route.query = {}
  api.fetchFeatureNotices.mockResolvedValue({})
  api.saveFeatureNotice.mockResolvedValue(undefined)
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  document.body.innerHTML = '<div data-notice-anchor="clinic-menu"></div>'
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 10, right: 220, top: 10, bottom: 58, width: 210, height: 48 } as DOMRect)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { mounted.forEach((w) => w.unmount()); mounted = []; vi.useRealTimers(); vi.restoreAllMocks() })

describe('catálogo', () => {
  const src = join(__dirname, '..', 'src')
  const vueFiles = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const f = join(dir, n); return statSync(f).isDirectory() ? vueFiles(f) : f.endsWith('.vue') ? [f] : [] })
  it('chaves únicas e aceitas pela API, prazo válido e alvos que existem nas telas', () => {
    expect(new Set(FEATURE_NOTICES.map((n) => n.key)).size).toBe(FEATURE_NOTICES.length)
    const code = vueFiles(src).map((f) => readFileSync(f, 'utf8')).join('\n')
    for (const n of FEATURE_NOTICES) {
      expect(n.key).toMatch(/^(?=.{3,60}$)[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(n.until).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      for (const anchor of Object.values(n.anchor)) expect(code).toContain(`data-notice-anchor="${anchor}"`)
    }
  })
  it('cargos e permissões: nos cargos modelo, só dono e gerente recebem', () => {
    const { permission } = FEATURE_NOTICES.find((n) => n.key === KEY)!
    const has = (role: { permissions: ReadonlyArray<{ key: string }> }) => role.permissions.some((p) => p.key === permission)
    for (const key of ['owner', 'gerente', 'medico', 'recepcionista'] as const) {
      const expected = key === 'owner' || key === 'gerente'
      expect(has(SYSTEM_ROLE_TEMPLATES[key])).toBe(expected)
      expect(has(existingClinicTemplate(key))).toBe(expected)
    }
  })
})

describe('balão', () => {
  it('aparece para quem pode, com o ícone e o texto', async () => {
    manager()
    await show(FeatureNoticeHost)
    expect(balloon()?.textContent).toContain('Agora existem cargos e permissões')
    expect(balloon()?.querySelector('.fb-icon svg')).toBeTruthy()
  })
  it('sem permissão não aparece nem consulta a API', async () => {
    grant('equipe.view')
    await show(FeatureNoticeHost)
    expect(balloon()).toBeNull()
    expect(api.fetchFeatureNotices).not.toHaveBeenCalled()
  })
  it.each(['Entendi', 'Fechar aviso'])('"%s" fecha e guarda, mas a tag continua', async (label) => {
    manager()
    await show(FeatureNoticeHost)
    button(label).click()
    await flushPromises()
    expect(useFeatureNoticesStore().balloon).toBeNull()
    expect(api.saveFeatureNotice).toHaveBeenCalledWith(KEY, 'dismissed')
    expect(useFeatureNoticesStore().isNew(KEY)).toBe(true)
  })
  it('o botão principal abre a aba e tira a tag, sem perder os filtros da tela', async () => {
    nav.route.query = { status: 'Agendado' }
    manager()
    await show(FeatureNoticeHost)
    button('Ver cargos e permissões').click()
    expect(nav.push).toHaveBeenCalledWith({ query: { status: 'Agendado', settings: '1', tab: 'cargos' } })
    expect(api.saveFeatureNotice).toHaveBeenCalledWith(KEY, 'opened')
    expect(useFeatureNoticesStore().isNew(KEY)).toBe(false)
  })
  it('já fechado, vencido, pausado, sem alvo ou com a API fora: não aparece', async () => {
    manager()
    await show(FeatureNoticeHost, { paused: true })
    expect(balloon()).toBeNull()
    document.querySelector('[data-notice-anchor]')!.remove()
    await show(FeatureNoticeHost)
    expect(balloon()).toBeNull()

    const fresh = async () => { setActivePinia(createPinia()); manager(); const s = useFeatureNoticesStore(); await s.load(); return s }
    api.fetchFeatureNotices.mockResolvedValue({ [KEY]: { dismissedAt: '2026-12-22T10:00:00Z', openedAt: null } })
    expect((await fresh()).balloon).toBeNull()
    api.fetchFeatureNotices.mockRejectedValue(new Error('fora'))
    const offline = await fresh()
    expect([offline.balloon, offline.isNew(KEY)]).toEqual([null, false])
    api.fetchFeatureNotices.mockResolvedValue({})
    vi.setSystemTime(new Date('2027-01-23T00:00:01'))
    expect((await fresh()).balloon).toBeNull()
  })
  it('falha ao guardar não traz o balão de volta nesta sessão; sair da conta zera tudo', async () => {
    api.saveFeatureNotice.mockRejectedValue(new Error('fora'))
    manager()
    const store = useFeatureNoticesStore()
    await store.load()
    await store.dismiss(KEY)
    expect(store.balloon).toBeNull()
    store.reset()
    expect([store.isLoaded, store.seen]).toEqual([false, {}])
  })
})

describe('tag "Novo" em Configurações', () => {
  const tags = () => [...document.querySelectorAll('.settings-menu .item')].filter((i) => i.querySelector('.new-tag')).map((i) => i.textContent)
  const item = () => [...document.querySelectorAll<HTMLElement>('.settings-menu .item')].find((i) => i.textContent?.includes('Cargos e permissões'))!
  it.each([['computador', false], ['celular', true]])('no %s aparece só na aba e some ao abrir', async (_name, matches) => {
    window.matchMedia = vi.fn().mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    manager()
    await useFeatureNoticesStore().load()
    await show(SettingsView)
    expect(tags()).toHaveLength(1)
    expect(item().querySelector('.new-tag')?.textContent).toBe('Novo')
    item().click()
    await flushPromises()
    expect(api.saveFeatureNotice).toHaveBeenCalledWith(KEY, 'opened')
    expect(tags()).toHaveLength(0)
    expect(nav.route.query.tab).toBe('cargos')
  })
  it('quem vê a aba sem ser do público do aviso não vê a tag', async () => {
    grant('equipe.view')
    await show(SettingsView)
    expect(item()).toBeTruthy()
    expect(tags()).toHaveLength(0)
  })
})
