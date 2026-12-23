/** Cargo de médico no editor, vagas do plano e modelos prontos (docs/permissoes.md). */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

const mocks = vi.hoisted(() => ({
  plan: { value: 'premium' },
  api: { createRole: vi.fn(), updateRole: vi.fn(), updateMemberAccess: vi.fn(), fetchMyPermissions: vi.fn() },
  employees: { getPlanLimits: vi.fn() },
}))
vi.mock('@/api/permissions', () => mocks.api)
vi.mock('@/api/employees', () => mocks.employees)
vi.mock('@/api/units', () => ({ listUnits: async () => ({ data: { units: [] } }) }))
vi.mock('@/composables/usePlanAccess', () => ({ usePlanAccess: () => ({ currentPlan: mocks.plan }) }))

import * as apiCatalog from '../../api-clinic/src/v2/acesso/permissions/permissions.catalog'
import { DOCTOR_ONLY_KEYS } from '@/permissions/catalog'
import { ROLE_PRESETS } from '@/permissions/presets'
import RoleEditorDrawer from '@/components/pages/configuracoes/permissions/RoleEditorDrawer.vue'
import MemberAccessDrawer from '@/components/pages/configuracoes/permissions/MemberAccessDrawer.vue'
import DoctorSeats from '@/components/pages/configuracoes/permissions/DoctorSeats.vue'
import { usePermissionsStore } from '@/stores/permissions'

const SideDrawer = defineComponent({ setup(_, { slots }) { const api = { close: () => {} }; return () => h('div', [slots.header?.(api), slots.default?.(api), slots.footer?.(api)]) } })
const LABEL = 'Este cargo atende como médico'
const role = (over = {}) => ({ _id: 'r1', key: 'rec', name: 'Recepção', description: '', baseRole: 'recepcionista', permissions: [], isSystem: false, systemKey: null, isProtected: false, revision: 1, memberCount: 0, updatedAt: null, ...over })
const open = async (props: Record<string, unknown>) => {
  const w = mount(RoleEditorDrawer, { props: { role: null, roles: [], ...props } as never, global: { stubs: { SideDrawer } } })
  await flushPromises()
  return w
}
type W = Awaited<ReturnType<typeof open>>
const switchOf = (w: W, label: string) => w.findAll('label').find((l) => l.text() === label)?.find('input[type="checkbox"]')
const button = (w: W, text: string) => w.findAll('button').find((b) => b.text() === text)!
const area = (w: W, name: string) => w.findAll('.rail-item').find((b) => b.text().startsWith(name))!.trigger('click')
const checked = (el: ReturnType<typeof switchOf>) => (el?.element as HTMLInputElement).checked

beforeEach(() => {
  setActivePinia(createPinia())
  usePermissionsStore().applyFromServer({ permissionsVersion: 'v', permissions: [], permissionScopes: {}, isOwner: true })
  mocks.plan.value = 'premium'
  mocks.employees.getPlanLimits.mockResolvedValue({ includedDoctors: 3, currentDoctors: 1, pendingInvites: 0, availableSlots: 1 })
  mocks.api.createRole.mockImplementation(async (input) => ({ ...role(), ...input }))
})

describe('cargo de médico no editor', () => {
  it('a opção vem logo depois da descrição, mostra as vagas e libera os atos de médico', async () => {
    const w = await open({})
    expect(w.find('.doctor-option').element.previousElementSibling?.textContent).toContain('Descrição (opcional)')
    expect(w.text()).toContain('Resta 1 vaga de médico, de 3 do seu plano.')
    await area(w, 'Atendimentos')
    expect(switchOf(w, 'Iniciar atendimento')!.attributes('disabled')).toBeDefined()
    expect(w.text()).toContain('Só para médico.')

    await area(w, '1 · Dados do cargo')
    await switchOf(w, LABEL)!.setValue(true)
    expect(w.text()).not.toContain('Tipo do cargo')
    await w.find('input[type="text"], input:not([type])').exists()
    await area(w, 'Atendimentos')
    await switchOf(w, 'Iniciar atendimento')!.setValue(true)
    // Desligar a opção tira junto o que só vale para médico.
    await area(w, '1 · Dados do cargo')
    await switchOf(w, LABEL)!.setValue(false)
    await area(w, 'Atendimentos')
    expect(checked(switchOf(w, 'Iniciar atendimento'))).toBe(false)
  })

  it('plano de um médico só: a opção não existe', async () => {
    mocks.plan.value = 'basic'
    const w = await open({})
    expect(w.text()).not.toContain(LABEL)
    expect(mocks.employees.getPlanLimits).not.toHaveBeenCalled()
    await area(w, 'Prontuários')
    expect(w.text()).toContain('No seu plano, quem atende é o proprietário.')
  })

  it('sem vaga: o motivo da API aparece na própria opção', async () => {
    const message = 'Não há mais vagas de médico para este cargo. Fale com o suporte para aumentar.'
    mocks.api.updateRole.mockRejectedValue({ response: { status: 403, data: { code: 'PLAN_DOCTOR_LIMIT', message, field: 'baseRole' } } })
    const w = await open({ role: role() })
    await switchOf(w, LABEL)!.setValue(true)
    await button(w, 'Salvar cargo').trigger('click')
    await flushPromises()
    expect(mocks.api.updateRole).toHaveBeenCalledWith('r1', expect.objectContaining({ baseRole: 'medico' }))
    expect(w.find('.doctor-option [role="alert"]').text()).toBe(message)
  })

  it('cargo antigo mantém o ato de médico que já tinha e avisa', async () => {
    const w = await open({ role: role({ permissions: [{ key: 'atendimentos.iniciar', scope: 'all' }] }) })
    await area(w, 'Atendimentos')
    expect(checked(switchOf(w, 'Iniciar atendimento'))).toBe(true)
    expect(w.text()).toContain('Acesso de médico que este cargo já tinha.')
  })

  it('modelo Médico fica sempre ligado', async () => {
    const w = await open({ role: role({ baseRole: 'medico', systemKey: 'medico', isSystem: true }) })
    expect(checked(switchOf(w, LABEL))).toBe(true)
    expect(switchOf(w, LABEL)!.attributes('disabled')).toBeDefined()
  })
})

describe('modelos prontos', () => {
  it('"Recepção enxuta" é igual ao modelo da API e nenhum tem ato de médico', () => {
    expect([...ROLE_PRESETS[0]!.keys].sort()).toEqual(apiCatalog.SYSTEM_ROLE_TEMPLATES.recepcionista.permissions.map((p) => p.key).sort())
    expect(DOCTOR_ONLY_KEYS).toEqual(apiCatalog.DOCTOR_ONLY_KEYS)
    for (const preset of ROLE_PRESETS) expect(preset.keys.filter((k) => DOCTOR_ONLY_KEYS.includes(k))).toEqual([])
  })

  it('um clique aplica no cargo que já existe', async () => {
    mocks.api.updateRole.mockResolvedValue(role())
    const w = await open({ role: role({ permissions: [{ key: 'financeiro.estornar', scope: 'all' }] }) })
    await button(w, 'Recepção e caixa').trigger('click')
    await button(w, 'Salvar cargo').trigger('click')
    await flushPromises()
    const sent = mocks.api.updateRole.mock.calls[0]![1].permissions.map((p: { key: string }) => p.key)
    expect(sent.sort()).toEqual([...ROLE_PRESETS[1]!.keys].sort())
  })
})

describe('exceção por pessoa e contador', () => {
  it('ato de médico não pode ser liberado para quem não tem cargo de médico', async () => {
    const member = { _id: 'm1', name: 'Ana Souza', email: 'a@c.test', isActive: true, isSelf: false, baseRole: 'recepcionista', role: { id: 'r1', key: 'rec', name: 'Recepção', isSystem: false }, overrides: { grant: [], deny: [] }, unitIds: [], effective: {}, canManage: true }
    const w = mount(MemberAccessDrawer, { props: { member, roles: [role()] } as never, global: { stubs: { SideDrawer } } })
    await flushPromises()
    expect(w.text().split('Só pode ser liberado para quem tem cargo de médico.').length - 1).toBe(DOCTOR_ONLY_KEYS.length)
  })

  it('conta o proprietário e os convites; sem vaga oferece o suporte', () => {
    const free = mount(DoctorSeats, { props: { limits: { includedDoctors: 3, currentDoctors: 1, pendingInvites: 0, availableSlots: 1 } } })
    expect(free.text()).toContain('2 de 3 médicos do plano em uso')
    expect(free.find('[role="progressbar"]').attributes()).toMatchObject({ 'aria-valuenow': '2', 'aria-valuemax': '3' })
    expect(free.text()).toContain('1 vaga disponível')
    expect(free.text()).not.toContain('Falar com o suporte')
    const full = mount(DoctorSeats, { props: { limits: { includedDoctors: 3, currentDoctors: 1, pendingInvites: 1, availableSlots: 0 } } })
    expect(full.text()).toContain('3 de 3 médicos do plano em uso')
    expect(full.text()).toContain('1 convite pendente')
    expect(full.text()).toContain('Falar com o suporte')
  })
})
