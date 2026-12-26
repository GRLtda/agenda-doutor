/**
 * Tela de gestão: criar/editar cargo pela matriz, bloqueios anti-escalação
 * visíveis, erro no campo, conflito de edição e exceções por membro.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

const api = vi.hoisted(() => ({
  createRole: vi.fn(), updateRole: vi.fn(), updateMemberAccess: vi.fn(), fetchMyPermissions: vi.fn(),
}))
vi.mock('@/api/permissions', () => api)
vi.mock('@/api/employees', () => ({ getPlanLimits: async () => null }))
vi.mock('@/composables/usePlanAccess', () => ({ usePlanAccess: () => ({ currentPlan: { value: 'premium' } }) }))
vi.mock('@/api/units', () => ({ listUnits: async () => ({ data: { units: [{ _id: 'u1', name: 'Centro' }] } }) }))

// Componentes do Design System trocados por versões simples e acessíveis no teste.
const field = (tag: string) => defineComponent({
  props: ['modelValue', 'label', 'error', 'disabled', 'options'],
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('label', { class: `ds-${tag}`, 'data-label': props.label, 'data-error': props.error || '', 'data-disabled': String(Boolean(props.disabled)) }, [
      props.label,
      h('input', { value: typeof props.modelValue === 'boolean' ? String(props.modelValue) : props.modelValue ?? '', disabled: props.disabled, onInput: (e: Event) => emit('update:modelValue', tag === 'switch' ? (e.target as HTMLInputElement).value === 'true' : (e.target as HTMLInputElement).value) }),
    ])
  },
})
const stubs = {
  SideDrawer: defineComponent({ setup(_, { slots }) { const api = { close: () => {} }; return () => h('div', { class: 'drawer' }, [slots.header?.(api), slots.default?.(api), slots.footer?.(api)]) } }),
  FormInput: field('input'), StyledSelect: field('select'), StyledMultiSelect: field('multi'), Switch: field('switch'),
  AppButton: defineComponent({ props: ['loading', 'variant'], emits: ['click'], setup(p, { slots, emit }) { return () => h('button', { class: `btn-${p.variant}`, onClick: () => emit('click') }, slots.default?.()) } }),
}

import RoleEditorDrawer from '@/components/pages/configuracoes/permissions/RoleEditorDrawer.vue'
import MemberAccessDrawer from '@/components/pages/configuracoes/permissions/MemberAccessDrawer.vue'
import { usePermissionsStore } from '@/stores/permissions'

const me = (permissions: string[], isOwner = false) => ({ permissionsVersion: 'v', permissions, permissionScopes: Object.fromEntries(permissions.map((p) => [p, 'all'])), isOwner, role: { id: null, key: 'x', name: 'X', isSystem: false }, unitIds: [], catalogVersion: 1 })
const role = (over: Record<string, unknown> = {}) => ({ _id: 'r1', key: 'fin', name: 'Financeiro', description: '', baseRole: 'recepcionista', permissions: [{ key: 'financeiro.view', scope: 'all' }], isSystem: false, systemKey: null, isProtected: false, revision: 3, memberCount: 2, updatedAt: null, ...over })
const switchFor = (w: ReturnType<typeof mount>, label: string) => w.findAll('.ds-switch').find((s) => s.attributes('aria-label') === label)!
const nameField = (w: ReturnType<typeof mount>) => w.findAll('.ds-input').find((f) => f.attributes('data-label') === 'Nome do cargo')!
const goTo = async (w: ReturnType<typeof mount>, area: string) => {
  await w.findAll('.rail-item').find((b) => b.text().startsWith(area))!.trigger('click')
}

beforeEach(() => {
  setActivePinia(createPinia())
  Object.values(api).forEach((fn) => fn.mockReset())
})

describe('editor de cargo', () => {
  it('a área Resumo abre as permissões dela, e não a Visão geral', async () => {
    usePermissionsStore().applyFromServer(me([], true))
    const w = mount(RoleEditorDrawer, { props: { role: role(), roles: [] }, global: { stubs } })
    await goTo(w, 'Resumo')
    expect(switchFor(w, 'Ver o painel')).toBeTruthy()
    await goTo(w, 'Visão geral')
    expect(w.findAll('.area').length).toBeGreaterThan(5)
  })

  it('no celular a área toma a tela, um voltar mostra a lista e o erro de nome leva aos dados', async () => {
    window.matchMedia = ((query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    try {
      usePermissionsStore().applyFromServer(me([], true))
      const w = mount(RoleEditorDrawer, { props: { role: role(), roles: [] }, global: { stubs }, attachTo: document.body })
      await flushPromises()
      const shown = () => [w.get('.rail').isVisible(), w.get('.content').isVisible()]
      expect(shown()).toEqual([true, false])
      await goTo(w, 'Agenda')
      await flushPromises()
      expect(shown()).toEqual([false, true])
      expect(switchFor(w, 'Ver agenda').isVisible()).toBe(true)
      await w.findAll('.back')[0]!.trigger('click')
      expect(shown()).toEqual([true, false])
      await goTo(w, 'Dados do cargo')
      await w.get('.go').trigger('click')
      await w.findAll('.area').find((b) => b.text().startsWith('Agenda'))!.trigger('click')
      expect(switchFor(w, 'Ver agenda').isVisible()).toBe(true)
      await goTo(w, 'Dados do cargo')
      await nameField(w).find('input').setValue('')
      await w.get('.back').trigger('click')
      w.findComponent({ name: 'StepDrawer' }).vm.$emit('finish')
      await flushPromises()
      expect(shown()).toEqual([false, true])
      expect(nameField(w).attributes('data-error')).toContain('nome')
      expect(api.updateRole).not.toHaveBeenCalled()
      w.unmount()
    } finally {
      delete (window as { matchMedia?: unknown }).matchMedia
    }
  })

  it('monta o cargo pela matriz e envia permissões e alcance', async () => {
    usePermissionsStore().applyFromServer(me([], true))
    api.createRole.mockImplementation(async (input) => ({ ...role(), ...input, _id: 'novo' }))
    const w = mount(RoleEditorDrawer, { props: { role: null, roles: [] }, global: { stubs } })
    await nameField(w).find('input').setValue('Médico restrito')
    await goTo(w, 'Agenda')
    await switchFor(w, 'Ver agenda').find('input').setValue('true')
    await flushPromises()
    // O alcance aparece ao ligar a permissão e explica o que significa.
    const scope = w.find('[aria-label="Alcance de Ver agenda"]')
    await scope.findAll('button').find((b) => b.text() === 'Só os próprios')!.trigger('click')
    expect(w.text()).toContain('apenas os próprios registros')
    expect(w.text()).toContain('1 de')
    await w.findAll('button').find((b) => b.text() === 'Criar cargo')!.trigger('click')
    await flushPromises()
    expect(api.createRole).toHaveBeenCalledWith(expect.objectContaining({ name: 'Médico restrito', permissions: [{ key: 'agenda.view', scope: 'own' }] }))
    expect(w.emitted('saved')).toBeTruthy()
  })

  it('anti-escalação: o que o próprio membro não tem fica bloqueado com o motivo', async () => {
    usePermissionsStore().applyFromServer(me(['agenda.view', 'equipe.manage_permissions']))
    const w = mount(RoleEditorDrawer, { props: { role: null, roles: [] }, global: { stubs } })
    await goTo(w, 'Financeiro')
    expect(switchFor(w, 'Ver financeiro').attributes('data-disabled')).toBe('true')
    expect(w.text()).toContain('Você não tem esse acesso, então não pode concedê-lo.')
    await goTo(w, 'Agenda')
    expect(switchFor(w, 'Ver agenda').attributes('data-disabled')).toBe('false')
    expect(w.text()).toContain('Você não tem esse acesso, então não pode concedê-lo.')
  })

  it('erro de campo vai no campo; erro de escalação na matriz; nada some da tela', async () => {
    usePermissionsStore().applyFromServer(me([], true))
    api.updateRole.mockRejectedValueOnce({ response: { status: 409, data: { code: 'ROLE_NAME_TAKEN', field: 'name', message: 'Já existe um cargo com esse nome. Escolha outro nome.' } } })
    const w = mount(RoleEditorDrawer, { props: { role: role(), roles: [] }, global: { stubs } })
    await w.findAll('button').find((b) => b.text() === 'Salvar cargo')!.trigger('click')
    await flushPromises()
    const name = nameField(w)
    expect(name.attributes('data-error')).toBe('Já existe um cargo com esse nome. Escolha outro nome.')
    expect((name.find('input').element as HTMLInputElement).value).toBe('Financeiro')
  })

  it('conflito de edição: avisa e oferece carregar a versão atual', async () => {
    usePermissionsStore().applyFromServer(me([], true))
    const current = role({ name: 'Financeiro (editado por outra pessoa)', revision: 4 })
    api.updateRole.mockRejectedValueOnce({ response: { status: 409, data: { code: 'ROLE_CONFLICT', message: 'Outra pessoa alterou este cargo enquanto você editava. Recarregamos a versão mais recente; revise e salve de novo.', error: { code: 'ROLE_CONFLICT', details: { current } } } } })
    const w = mount(RoleEditorDrawer, { props: { role: role(), roles: [] }, global: { stubs } })
    await w.findAll('button').find((b) => b.text() === 'Salvar cargo')!.trigger('click')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('Outra pessoa alterou este cargo')
    await w.findAll('button').find((b) => b.text() === 'Carregar a versão atual')!.trigger('click')
    expect((nameField(w).find('input').element as HTMLInputElement).value).toBe('Financeiro (editado por outra pessoa)')
  })

  it('busca encontra a permissão em qualquer área sem sair da tela', async () => {
    usePermissionsStore().applyFromServer(me([], true))
    const w = mount(RoleEditorDrawer, { props: { role: role(), roles: [] }, global: { stubs } })
    const search = w.get('input[aria-label="Buscar permissão"]')
    await search.setValue('estornar')
    expect(switchFor(w, 'Estornar')).toBeTruthy()
    await search.setValue('zzzz')
    expect(w.text()).toContain('Nenhuma permissão encontrada')
  })

  it('"começar de outro cargo" copia as permissões do cargo escolhido', async () => {
    usePermissionsStore().applyFromServer(me([], true))
    const modelo = role({ _id: 'r2', name: 'Recepção', permissions: [{ key: 'agenda.view', scope: 'all' }, { key: 'pacientes.view', scope: 'unit' }] })
    const w = mount(RoleEditorDrawer, { props: { role: null, roles: [modelo] }, global: { stubs } })
    await w.findAll('.chip-choice button').find((b) => b.text() === 'Recepção')!.trigger('click')
    expect(w.text()).toContain('2 de')
    expect(w.text()).toContain('Copiamos as permissões de "Recepção"')
  })

  it('cargo de proprietário é somente leitura', () => {
    usePermissionsStore().applyFromServer(me([], true))
    const w = mount(RoleEditorDrawer, { props: { role: role({ isProtected: true, name: 'Proprietário', systemKey: 'owner' }), roles: [] }, global: { stubs } })
    expect(w.text()).toContain('não pode ser alterado')
    expect(w.findAll('button').some((b) => b.text() === 'Salvar cargo')).toBe(false)
  })
})

describe('acessos do membro', () => {
  const member = (over: Record<string, unknown> = {}) => ({
    _id: 'm1', name: 'Ana Souza', email: 'ana@clinica.test', isActive: true, isSelf: false, baseRole: 'recepcionista',
    role: { id: 'r1', key: 'fin', name: 'Financeiro', isSystem: false }, overrides: { grant: [], deny: [] }, unitIds: [],
    effective: me(['financeiro.view']), canManage: true, ...over,
  })

  it('bloquear uma permissão do cargo envia a exceção e atualiza o resumo', async () => {
    usePermissionsStore().applyFromServer(me([], true))
    api.updateMemberAccess.mockImplementation(async (_id, input) => member({ overrides: { grant: [], deny: input.deny } }))
    const w = mount(MemberAccessDrawer, { props: { member: member(), roles: [role()] }, global: { stubs } })
    await flushPromises()
    expect(w.text()).toContain('O que Ana vê e faz')
    const select = w.findAll('.ds-select').find((s) => s.attributes('aria-label') === 'Exceção para Ver financeiro')!
    await select.find('input').setValue('deny')
    expect(w.text()).toMatch(/não acessa o financeiro/i)
    await w.findAll('button').find((b) => b.text() === 'Salvar acessos')!.trigger('click')
    await flushPromises()
    expect(api.updateMemberAccess).toHaveBeenCalledWith('m1', expect.objectContaining({ roleId: 'r1', deny: ['financeiro.view'] }))
  })

  it('membro que o ator não pode alterar fica somente leitura com o motivo', () => {
    usePermissionsStore().applyFromServer(me(['equipe.manage_permissions']))
    const w = mount(MemberAccessDrawer, { props: { member: member({ canManage: false }), roles: [role()] }, global: { stubs } })
    expect(w.text()).toContain('só o proprietário pode alterá-lo')
    expect(w.findAll('button').some((b) => b.text() === 'Salvar acessos')).toBe(false)
  })

  it('mensagem da API (ex.: escalação) aparece clara na tela', async () => {
    usePermissionsStore().applyFromServer(me(['equipe.manage_permissions', 'financeiro.view']))
    api.updateMemberAccess.mockRejectedValueOnce({ response: { status: 403, data: { code: 'PRIVILEGE_ESCALATION', message: 'Você não pode alterar o acesso de quem tem os mesmos acessos que você ou mais. Peça ao proprietário para fazer esta alteração.' } } })
    const w = mount(MemberAccessDrawer, { props: { member: member(), roles: [role()] }, global: { stubs } })
    await w.findAll('button').find((b) => b.text() === 'Salvar acessos')!.trigger('click')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('Peça ao proprietário')
  })
})
