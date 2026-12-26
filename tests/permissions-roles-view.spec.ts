/**
 * Aba "Cargos e Permissões": toda área do catálogo aparece na tela e a lista
 * mostra o detalhe do cargo escolhido com os botões de gestão junto da lista.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

const api = vi.hoisted(() => ({
  fetchRoles: vi.fn(), createRole: vi.fn(), updateRole: vi.fn(), deleteRole: vi.fn(), duplicateRole: vi.fn(),
}))
vi.mock('@/composables/usePlanAccess', () => ({ usePlanAccess: () => ({ currentPlan: { value: 'premium' } }) }))
vi.mock('@/api/employees', () => ({ getPlanLimits: async () => null }))
vi.mock('@/api/permissions', () => api)
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))

const passthrough = (cls: string) => defineComponent({ setup(_, { slots }) { return () => h('div', { class: cls }, [slots.header?.(), slots.default?.(), slots.footer?.()]) } })
const stubs = {
  SideDrawer: passthrough('drawer'), FormInput: passthrough('field'), StyledSelect: passthrough('field'), Switch: passthrough('switch'),
  Teleport: true,
  AppDropdownActions: defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.({ close: () => {} })) } }),
  AppButton: defineComponent({ emits: ['click'], setup(_, { slots, emit }) { return () => h('button', { onClick: () => emit('click') }, slots.default?.()) } }),
}

import RolesManager from '@/components/pages/configuracoes/permissions/RolesManager.vue'
import { PERMISSION_CATALOG } from '@/permissions/catalog'
import { GROUPED_MODULES, UNGROUPED_MODULES } from '@/permissions/groups'
import { usePermissionsStore } from '@/stores/permissions'

const me = (permissions: string[], isOwner = false) => ({ permissionsVersion: 'v', permissions, permissionScopes: Object.fromEntries(permissions.map((p) => [p, 'all'])), isOwner, role: { id: null, key: 'x', name: 'X', isSystem: false }, unitIds: [], catalogVersion: 1 })
const role = (over: Record<string, unknown> = {}) => ({ _id: 'r1', key: 'k', name: 'Médico restrito', description: 'Só os próprios pacientes.', baseRole: 'medico', permissions: [{ key: 'agenda.view', scope: 'own' }, { key: 'financeiro.view', scope: 'all' }], isSystem: false, systemKey: null, isProtected: false, revision: 1, memberCount: 2, updatedAt: null, ...over })

beforeEach(() => {
  setActivePinia(createPinia())
  Object.values(api).forEach((fn) => fn.mockReset())
})

describe('agrupamento das áreas', () => {
  it('nenhuma área do catálogo fica de fora da tela de cargos', () => {
    expect(UNGROUPED_MODULES).toEqual([])
    expect([...GROUPED_MODULES].sort()).toEqual(Object.keys(PERMISSION_CATALOG).sort())
  })
})

describe('lista e detalhe de cargos', () => {
  it('mostra o detalhe do cargo, o alcance e os botões (com permissão)', async () => {
    usePermissionsStore().applyFromServer(me(['equipe.view', 'equipe.manage_permissions']))
    api.fetchRoles.mockResolvedValue([role(), role({ _id: 'r2', name: 'Proprietário', isProtected: true, isSystem: true, baseRole: 'owner', memberCount: 1 })])
    const w = mount(RolesManager, { global: { stubs } })
    await flushPromises()
    expect(w.text()).toContain('Cargos da clínica')
    expect(w.text()).toContain('Novo cargo')
    expect(w.text()).toContain('Médico restrito')
    expect(w.text()).toContain('Categoria: Profissional de saúde')
    // As permissões de cada área abrem ao tocar; o alcance reduzido aparece junto.
    expect(w.text()).not.toContain('Ver agenda')
    const agenda = w.findAll('.area > button').find((b) => b.text().startsWith('Agenda'))!
    await agenda.trigger('click')
    expect(agenda.attributes('aria-expanded')).toBe('true')
    expect(w.text()).toContain('Ver agenda')
    expect(w.text()).toContain('Próprios')
    expect(w.text()).toContain('Sem acesso')
    // Os botões ficam junto do cargo aberto.
    expect(w.find('.role.is-selected').text()).toContain('Médico restrito')
    const card = w.find('.detail')
    expect(card.text()).toContain('Editar')
    expect(card.text()).toContain('Duplicar')
    expect(card.text()).toContain('Apagar')
    // O resumo em frase e o comparativo foram retirados da tela.
    expect(w.text()).not.toContain('Em resumo')
    expect(w.text()).not.toContain('Comparar cargos')
  })

  it('sem gestão: sem "Novo cargo" e o cargo abre só para leitura', async () => {
    usePermissionsStore().applyFromServer(me(['equipe.view']))
    api.fetchRoles.mockResolvedValue([role()])
    const w = mount(RolesManager, { global: { stubs } })
    await flushPromises()
    expect(w.text()).not.toContain('Novo cargo')
    const card = w.find('.detail')
    expect(card.text()).toContain('Ver como este cargo')
    expect(card.text()).not.toContain('Apagar')
  })

  it('proprietário não tem editar, duplicar nem apagar, mesmo com gestão', async () => {
    usePermissionsStore().applyFromServer(me(['equipe.view', 'equipe.manage_permissions']))
    api.fetchRoles.mockResolvedValue([role({ _id: 'r2', name: 'Proprietário', isProtected: true, isSystem: true, baseRole: 'owner', memberCount: 1 })])
    const w = mount(RolesManager, { global: { stubs } })
    await flushPromises()
    expect(w.find('.detail').text()).toContain('Ver como este cargo')
    expect(w.find('.detail').text()).not.toMatch(/Editar cargo|Duplicar|Apagar/)
  })

  it('"Como ler as cores" fica escondido até a pessoa pedir', async () => {
    usePermissionsStore().applyFromServer(me(['equipe.view']))
    api.fetchRoles.mockResolvedValue([role()])
    const w = mount(RolesManager, { global: { stubs } })
    await flushPromises()
    expect(w.text()).not.toContain('tudo da área, em toda a clínica')
    await w.find('.legend__toggle').trigger('click')
    expect(w.text()).toContain('tudo da área, em toda a clínica')
  })
})
