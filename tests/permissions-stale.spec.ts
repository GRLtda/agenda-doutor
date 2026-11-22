/**
 * "Front atrasado": a API devolve 403 PERMISSION_DENIED/PERMISSION_SCOPE_DENIED
 * com a tela aberta. O front avisa com o motivo, recarrega as permissões,
 * atualiza menu/botões e sai da tela que ficou proibida.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const mocks = vi.hoisted(() => ({
  fetchMyPermissions: vi.fn(),
  replace: vi.fn(),
  current: { value: { name: 'financeiro-resumo', meta: { requiresAuth: true, permission: 'financeiro.view' } } },
}))
vi.mock('@/api/permissions', () => ({ fetchMyPermissions: mocks.fetchMyPermissions }))
vi.mock('@/router', () => ({
  default: {
    currentRoute: mocks.current,
    replace: mocks.replace,
    getRoutes: () => [
      { name: 'resumo-dashboard', meta: { permission: 'resumo.view' } },
      { name: 'calendario', meta: { permission: 'agenda.view' } },
    ],
  },
}))

import { handleStalePermission, isStalePermissionError, resetStaleAccessForTests, staleAccessMessage } from '@/permissions/staleAccess'
import { usePermissionsStore } from '@/stores/permissions'
import { buildSidebarSections } from '@/components/layout/sidebarSections'

const deniedError = (code = 'PERMISSION_DENIED', moduleLabel: string | null = 'Financeiro') => ({
  response: { status: 403, data: { code, message: 'Você não tem permissão para ver o financeiro. Peça ao responsável pela clínica para liberar este acesso.', error: { code, details: { moduleLabel } } } },
})
const me = (permissions: string[]) => ({ permissionsVersion: permissions.join(','), permissions, permissionScopes: {}, isOwner: false, role: { id: null, key: 'x', name: 'X', isSystem: false }, unitIds: [], catalogVersion: 1 })

beforeEach(() => {
  setActivePinia(createPinia())
  resetStaleAccessForTests()
  mocks.fetchMyPermissions.mockReset()
  mocks.replace.mockReset()
})

describe('front atrasado', () => {
  it('reconhece só os códigos de permissão', () => {
    expect(isStalePermissionError(deniedError())).toBe(true)
    expect(isStalePermissionError(deniedError('PERMISSION_SCOPE_DENIED'))).toBe(true)
    expect(isStalePermissionError({ response: { status: 403, data: { code: 'SUBSCRIPTION_REQUIRED' } } })).toBe(false)
    expect(isStalePermissionError({ response: { status: 500 } })).toBe(false)
  })

  it('avisa com o motivo, recarrega e leva para a primeira tela permitida', async () => {
    const store = usePermissionsStore()
    store.applyFromServer(me(['financeiro.view', 'resumo.view']))
    expect(buildSidebarSections({ hasAccess: () => true, can: (k) => store.can(k), canAny: (k) => store.canAny(k) }).flatMap((s) => s.links.map((l) => l.text))).toContain('Financeiro')

    mocks.fetchMyPermissions.mockResolvedValue(me(['resumo.view']))
    const toast = { warning: vi.fn() }
    await handleStalePermission(deniedError(), { toast })

    expect(toast.warning).toHaveBeenCalledWith('Seu acesso a Financeiro foi alterado. Atualizamos sua tela.', expect.any(Object))
    expect(store.can('financeiro.view')).toBe(false)
    // Menu já sem Financeiro, sem relogar.
    expect(buildSidebarSections({ hasAccess: () => true, can: (k) => store.can(k), canAny: (k) => store.canAny(k) }).flatMap((s) => s.links.map((l) => l.text))).not.toContain('Financeiro')
    expect(mocks.replace).toHaveBeenCalledWith({ name: 'resumo-dashboard' })
  })

  it('se a tela atual continua permitida, só atualiza (não redireciona)', async () => {
    mocks.current.value = { name: 'calendario', meta: { requiresAuth: true, permission: 'agenda.view' } }
    const store = usePermissionsStore()
    store.applyFromServer(me(['agenda.view', 'financeiro.view']))
    mocks.fetchMyPermissions.mockResolvedValue(me(['agenda.view']))
    await handleStalePermission(deniedError('PERMISSION_SCOPE_DENIED', null), { toast: { warning: vi.fn() } })
    expect(mocks.replace).not.toHaveBeenCalled()
    mocks.current.value = { name: 'financeiro-resumo', meta: { requiresAuth: true, permission: 'financeiro.view' } }
  })

  it('vários 403 seguidos geram um aviso só', async () => {
    usePermissionsStore().applyFromServer(me(['resumo.view']))
    mocks.fetchMyPermissions.mockResolvedValue(me(['resumo.view']))
    const toast = { warning: vi.fn() }
    await Promise.all([handleStalePermission(deniedError(), { toast }), handleStalePermission(deniedError(), { toast })])
    await handleStalePermission(deniedError(), { toast })
    expect(toast.warning).toHaveBeenCalledTimes(1)
  })

  it('mensagem sem módulo continua clara e sem termo técnico', () => {
    expect(staleAccessMessage(null)).toBe('Seus acessos foram alterados. Atualizamos sua tela.')
    expect(staleAccessMessage('Estoque')).not.toMatch(/403|PERMISSION|erro/i)
  })
})
