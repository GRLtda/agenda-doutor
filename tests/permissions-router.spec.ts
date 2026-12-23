/**
 * Router: toda rota autenticada declara permissão (deny-by-default) e o guard
 * redireciona sem "flash" para a primeira tela permitida, valida a aba do
 * paciente e cobre o caso de referência (cargo sem prontuários).
 */
import { describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized, RouteRecordRaw } from 'vue-router'
import { permissionGuard, NO_ACCESS_ROUTE } from '@/permissions/guard'
import { FALLBACK_ROUTE_ORDER, routeAllows, routeDeclaresAccess } from '@/permissions/routeAccess'
import type { PermissionKey } from '@/permissions/catalog'
import { SYSTEM_ROLE_TEMPLATES } from '../../api-clinic/src/v2/acesso/permissions/permissions.catalog'

// Views são pesadas; para o teste basta a tabela de rotas.
vi.mock('../src/layouts/DefaultLayout.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/calendario.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/ResumoView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/pacientes/PatientsListView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/pacientes/CreatePatientView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/pacientes/PatientDetailView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/atendimentos/AppointmentsView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/atendimentos/InProgressAppointmentView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/ajuda/AjudaView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/anamneses/AnamnesesListView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/resumo/BirthdayPatientsView.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/marketing/pages/MessagesTab.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/marketing/pages/TemplatesTab.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/marketing/pages/ConnectionTab.vue', () => ({ default: {} }))
vi.mock('../src/views/pages/marketing/pages/LogsTab.vue', () => ({ default: {} }))

const { default: dashboardRoutes } = await import('@/router/dashboard')

const children = (dashboardRoutes[0]?.children ?? []) as RouteRecordRaw[]
const parentMeta = dashboardRoutes[0]?.meta ?? {}
const records = children.filter((r) => r.name).map((r) => ({ name: r.name as string, meta: { ...parentMeta, ...(r.meta ?? {}) }, redirect: (r as { redirect?: unknown }).redirect }))
const router = { getRoutes: () => records as unknown as ReturnType<typeof import('vue-router').createRouter>['getRoutes'] extends () => infer R ? R : never }

const checker = (keys: readonly string[], ready = true) => ({
  can: (k: PermissionKey) => ready && keys.includes(k),
  canAny: (ks: readonly PermissionKey[]) => ready && ks.some((k) => keys.includes(k)),
  ensureLoaded: async () => ready,
})
const keysOf = (role: keyof typeof SYSTEM_ROLE_TEMPLATES) => SYSTEM_ROLE_TEMPLATES[role].permissions.map((p) => p.key)
const route = (name: string, extra: Partial<RouteLocationNormalized> = {}) => {
  const record = records.find((r) => r.name === name)
  if (!record) throw new Error(`rota ${name}`)
  return { name, path: `/${name}`, fullPath: `/${name}`, params: {}, query: {}, hash: '', meta: record.meta, matched: [], redirectedFrom: undefined, ...extra } as unknown as RouteLocationNormalized
}

describe('cobertura: toda rota autenticada declara acesso', () => {
  it('nenhuma rota do dashboard fica sem `permission`/`permissionsAny`/`anyMember`', () => {
    const missing = records.filter((r) => !r.redirect && !routeDeclaresAccess(r.meta)).map((r) => r.name)
    expect(missing).toEqual([])
  })
  it('rota sem declaração é negada (deny-by-default)', () => {
    expect(routeAllows({ meta: { requiresAuth: true } }, checker(keysOf('owner')))).toBe(false)
  })
  it('as rotas de fallback existem', () => {
    for (const name of FALLBACK_ROUTE_ORDER) expect(records.some((r) => r.name === name), name).toBe(true)
  })
})

describe('guard', () => {
  it('libera quem tem a permissão', async () => {
    expect(await permissionGuard(route('financeiro-resumo'), router, checker(['financeiro.view']))).toBe(true)
  })
  it('sem permissão leva à primeira tela permitida, sem revelar a pedida', async () => {
    expect(await permissionGuard(route('financeiro-resumo'), router, checker(['resumo.view']))).toEqual({ name: 'resumo-dashboard' })
    expect(await permissionGuard(route('financeiro-resumo'), router, checker(['pacientes.view']))).toEqual({ name: 'pacientes' })
  })
  it('sem nenhuma tela permitida mostra "Sem acesso" (que não passa pelo guard)', async () => {
    expect(await permissionGuard(route('estoque-dashboard'), router, checker([]))).toEqual({ name: NO_ACCESS_ROUTE })
    expect(await permissionGuard(route(NO_ACCESS_ROUTE), router, checker([]))).toBe(true)
  })
  it('F5/deep link: espera carregar; se falhar mantém a URL e o App mostra a recuperação', async () => {
    let release: (v: boolean) => void = () => undefined
    const slow = { ...checker(['agenda.view']), ensureLoaded: () => new Promise<boolean>((r) => { release = r }) }
    const pending = permissionGuard(route('calendario'), router, slow)
    let settled = false
    void pending.then(() => { settled = true })
    await Promise.resolve()
    expect(settled).toBe(false) // nada é montado antes de saber as permissões
    release(true)
    expect(await pending).toBe(true)
    expect(await permissionGuard(route('calendario'), router, checker(['agenda.view'], false))).toBe(true)
  })
  it('caso de referência: sem prontuários, /atendimentos/:id/patient/:id redireciona', async () => {
    const semProntuario = keysOf('recepcionista').filter((k) => !k.startsWith('prontuarios.') && k !== 'atendimentos.iniciar')
    const decision = await permissionGuard(route('atendimento-em-andamento', { params: { appointmentId: 'a', patientId: 'p' } }), router, checker(semProntuario))
    expect(decision).toEqual({ name: 'resumo-dashboard' })
  })
  it('aba do paciente sem permissão cai na primeira aba permitida', async () => {
    const keys = ['pacientes.view', 'resumo.view']
    const decision = await permissionGuard(route('detalhes-paciente', { params: { id: 'p1', tab: 'historico' } }), router, checker(keys))
    expect(decision).toMatchObject({ name: 'detalhes-paciente', params: { id: 'p1', tab: '' } })
    expect(await permissionGuard(route('detalhes-paciente', { params: { id: 'p1', tab: 'historico' } }), router, checker([...keys, 'prontuarios.view']))).toBe(true)
  })
  it('cada cargo modelo entra nas telas que o cargo libera e é barrado nas outras', async () => {
    for (const role of ['owner', 'gerente', 'medico', 'recepcionista'] as const) {
      const keys = keysOf(role)
      for (const record of records.filter((r) => !r.redirect && r.meta.permission)) {
        const allowed = keys.includes(record.meta.permission as PermissionKey)
        const decision = await permissionGuard(route(record.name), router, checker(keys))
        expect(decision === true, `${role} → ${record.name}`).toBe(allowed)
      }
    }
  })
})
