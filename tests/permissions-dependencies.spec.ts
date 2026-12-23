/** Permissões que só funcionam junto de outra (docs/permissoes.md#permissões-que-dependem-de-outra). */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

const kits = vi.hoisted(() => ({ getKits: vi.fn() }))
vi.mock('@/api/estoque', () => kits)
const api = vi.hoisted(() => ({ createRole: vi.fn(), updateRole: vi.fn(), updateMemberAccess: vi.fn(), fetchMyPermissions: vi.fn() }))
vi.mock('@/api/permissions', () => api)
vi.mock('@/api/employees', () => ({ getPlanLimits: async () => null }))
vi.mock('@/api/units', () => ({ listUnits: async () => ({ data: { units: [] } }) }))
vi.mock('@/composables/usePlanAccess', () => ({ usePlanAccess: () => ({ currentPlan: { value: 'premium' } }) }))

import * as apiCatalog from '../../api-clinic/src/v2/acesso/permissions/permissions.catalog'
import { ALL_PERMISSION_KEYS, isPermissionKey } from '@/permissions/catalog'
import type { PermissionKey } from '@/permissions/catalog'
import { findPermissionIssues, fixPermissionIssues, PERMISSION_REQUIREMENTS } from '@/permissions/dependencies'
import type { PermissionMap } from '@/permissions/summary'
import { ROLE_PRESETS } from '@/permissions/presets'
import RoleEditorDrawer from '@/components/pages/configuracoes/permissions/RoleEditorDrawer.vue'
import MemberAccessDrawer from '@/components/pages/configuracoes/permissions/MemberAccessDrawer.vue'
import { usePermissionsStore } from '@/stores/permissions'
import { useEstoqueStore } from '@/stores/estoque'

const everything = Object.fromEntries(ALL_PERMISSION_KEYS.map((k) => [k, 'all'])) as PermissionMap
const mapOf = (list: ReadonlyArray<{ key: string; scope: string }>) => Object.fromEntries(list.map((p) => [p.key, p.scope])) as PermissionMap
const SideDrawer = defineComponent({ setup(_, { slots }) { const a = { close: () => {} }; return () => h('div', [slots.header?.(a), slots.default?.(a), slots.footer?.(a)]) } })
const role = (permissions: unknown[] = []) => ({ _id: 'r1', key: 'x', name: 'Apoio', description: '', baseRole: 'recepcionista', permissions, isSystem: false, systemKey: null, isProtected: false, revision: 1, memberCount: 0, updatedAt: null })
const button = (w: ReturnType<typeof mount>, text: string) => w.findAll('button').find((b) => b.text() === text)!

beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createPinia())
  usePermissionsStore().applyFromServer({ permissionsVersion: 'v', permissions: [], permissionScopes: {}, isOwner: true })
})

describe('regras', () => {
  it('preencher anamnese sem ver anamnese é sinalizado, e a correção resolve', () => {
    const perms: PermissionMap = { 'pacientes.view': 'all', 'anamneses.edit': 'all' }
    expect(findPermissionIssues(perms)).toEqual([expect.objectContaining({ key: 'anamneses.edit', kind: 'missing', fix: 'anamneses.view', message: 'Não vai funcionar: a pessoa não vê as anamneses. Ligue também "Ver anamneses".' })])
    expect(fixPermissionIssues(perms, () => 'all')).toEqual({ ...perms, 'anamneses.view': 'all' })
  })

  it('cada permissão que depende de outra, sozinha, gera aviso e pode ser corrigida', () => {
    for (const key of Object.keys(PERMISSION_REQUIREMENTS) as PermissionKey[]) {
      expect(isPermissionKey(key)).toBe(true)
      const alone = { [key]: 'all' } as PermissionMap
      expect(findPermissionIssues(alone).map((i) => i.key), key).toEqual([key])
      expect(findPermissionIssues(fixPermissionIssues(alone, () => 'all')), key).toEqual([])
    }
  })

  it('cargos modelo, antigos e prontos não têm conflito', () => {
    expect(findPermissionIssues(everything)).toEqual([])
    for (const t of Object.values(apiCatalog.SYSTEM_ROLE_TEMPLATES)) expect(findPermissionIssues(mapOf(t.permissions)), t.name).toEqual([])
    for (const t of Object.values(apiCatalog.LEGACY_TEMPLATE_PERMISSIONS)) expect(findPermissionIssues(mapOf(t))).toEqual([])
    for (const p of ROLE_PRESETS) expect(findPermissionIssues(mapOf(p.keys.map((key) => ({ key, scope: 'all' })))), p.name).toEqual([])
  })

  it('alcance maior que o da visão reduz a ação, sem ampliar o que a pessoa vê; agenda e atendimentos contam pelo maior', () => {
    const perms: PermissionMap = { 'pacientes.view': 'own', 'pacientes.edit': 'all' }
    expect(findPermissionIssues(perms)).toEqual([expect.objectContaining({ kind: 'scope', fix: 'pacientes.edit', fixScope: 'own' })])
    expect(fixPermissionIssues(perms, () => 'all')).toEqual({ 'pacientes.view': 'own', 'pacientes.edit': 'own' })
    expect(findPermissionIssues({ 'atendimentos.view': 'own', 'agenda.view': 'all', 'atendimentos.cancelar': 'all' })).toEqual([])
  })

  it('não corrige com o que a pessoa que edita não pode conceder', () => {
    const perms: PermissionMap = { 'estoque.edit': 'all' }
    expect(fixPermissionIssues(perms, () => null)).toEqual(perms)
  })
})

describe('listas de outra área', () => {
  it('sem permissão nem chama a API (o 403 viraria aviso falso de acesso alterado)', async () => {
    kits.getKits.mockResolvedValue({ data: [] })
    const mine = usePermissionsStore()
    mine.applyFromServer({ permissionsVersion: 'v', permissions: ['procedimentos.view'], permissionScopes: {} })
    expect(await useEstoqueStore().fetchKits()).toEqual({ success: true })
    expect(kits.getKits).not.toHaveBeenCalled()
    mine.applyFromServer({ permissionsVersion: 'v2', permissions: ['estoque.view'], permissionScopes: {} })
    await useEstoqueStore().fetchKits()
    expect(kits.getKits).toHaveBeenCalledOnce()
  })
})

describe('telas', () => {
  it('editor avisa na hora e corrige com um clique', async () => {
    api.updateRole.mockResolvedValue(role())
    const w = mount(RoleEditorDrawer, { props: { role: role([{ key: 'pacientes.view', scope: 'all' }, { key: 'anamneses.edit', scope: 'all' }]), roles: [] } as never, global: { stubs: { SideDrawer } } })
    await flushPromises()
    expect(w.text()).toContain('1 permissão precisa de ajuste')
    await w.findAll('.rail-item').find((b) => b.text().startsWith('Anamneses'))!.trigger('click')
    await button(w, 'Ligar "Ver anamneses"').trigger('click')
    expect(w.text()).not.toContain('precisa de ajuste')
    await button(w, 'Salvar cargo').trigger('click')
    await flushPromises()
    expect(api.updateRole.mock.calls[0]![1].permissions).toContainEqual({ key: 'anamneses.view', scope: 'all' })
  })

  it('bloquear a visão de uma pessoa avisa, e corrigir desfaz o bloqueio', async () => {
    const r = role([{ key: 'pacientes.view', scope: 'all' }, { key: 'anamneses.view', scope: 'all' }, { key: 'anamneses.edit', scope: 'all' }])
    const member = { _id: 'm1', name: 'Ana', email: 'a@c.test', isActive: true, isSelf: false, baseRole: 'recepcionista', role: { id: 'r1', key: 'x', name: 'Apoio', isSystem: false }, overrides: { grant: [], deny: ['anamneses.view'] }, unitIds: [], effective: {}, canManage: true }
    api.updateMemberAccess.mockResolvedValue(member)
    const w = mount(MemberAccessDrawer, { props: { member, roles: [r] } as never, global: { stubs: { SideDrawer } } })
    await flushPromises()
    expect(w.text()).toContain('a pessoa não vê as anamneses')
    await button(w, 'Corrigir tudo').trigger('click')
    expect(w.text()).not.toContain('precisa de ajuste')
    await button(w, 'Salvar acessos').trigger('click')
    await flushPromises()
    expect(api.updateMemberAccess.mock.calls[0]![1]).toMatchObject({ grant: [], deny: [] })
  })
})
