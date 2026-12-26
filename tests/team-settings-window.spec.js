// Janela de Configurações: menu, aviso de sair sem salvar, formulário da clínica e lista de modelos (docs/configuracoes.md).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { h, reactive } from 'vue'
import { RouterView } from 'vue-router'
import { grantAllPermissions } from './helpers/grantAllPermissions'

const mocks = vi.hoisted(() => ({ auth: null, cep: vi.fn(), update: vi.fn(), upload: vi.fn(), toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.auth }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: null, updateClinicDetails: mocks.update, uploadLogo: mocks.upload }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => mocks.toast }))
vi.mock('@/api/external', () => ({ fetchAddressByCEP: mocks.cep }))
vi.mock('@/api/units', () => ({
  listUnits: async () => ({ data: { units: [{ _id: 'u1', name: 'Centro', isDefault: true, address: { cep: '50010000', street: 'Rua do Sol, fundos', number: '8', district: 'Centro', city: 'Recife', state: 'PE' } }] } }),
  saveUnit: vi.fn(), deleteUnit: vi.fn(), formatUnitAddress: ({ street }) => street,
}))
vi.mock('@/api/permissions', () => ({ fetchRoles: async () => [], createRole: vi.fn(), updateRole: vi.fn(), updateMemberAccess: vi.fn() }))
vi.mock('@/api/employees', () => ({ getPlanLimits: async () => null }))
vi.mock('@/composables/usePlanAccess', () => ({ usePlanAccess: () => ({ currentPlan: { value: 'premium' } }) }))
for (const tab of ['AnamnesisTemplates', 'ConsentTermsTemplates', 'EmployeesSettings', 'RolesSettings', 'AuditLog']) vi.doMock(`@/views/pages/configuracoes/tabs/${tab}.vue`, () => ({ default: { template: '<p>parte</p>' } }))

const { default: SettingsView } = await import('@/views/pages/configuracoes/SettingsView.vue')
const { default: TemplatesList } = await import('@/components/pages/configuracoes/TemplatesList.vue')
const { provideSettingsWindow } = await import('@/composables/useSettingsWindow')
const { default: RoleEditorDrawer } = await import('@/components/pages/configuracoes/permissions/RoleEditorDrawer.vue')
const { default: MemberAccessDrawer } = await import('@/components/pages/configuracoes/permissions/MemberAccessDrawer.vue')
const { default: InviteEmployeeModal } = await import('@/components/pages/configuracoes/modals/InviteEmployeeModal.vue')

let wrapper, router
const find = selector => document.querySelector(selector)
const button = text => [...document.querySelectorAll('button')].find(item => item.textContent.trim() === text)
const click = async element => { element.click(); await flushPromises() }
const query = () => router.currentRoute.value.query
async function open(tab, { phone = false } = {}) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: phone, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => h(SettingsView) } }] })
  await router.push({ path: '/', query: { settings: '1', ...(tab && { tab }) } })
  wrapper = mount({ render: () => h(RouterView) }, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
}
const type = async value => { const field = find('input[aria-label="Nome da clínica"]'); field.value = value; field.dispatchEvent(new Event('input')); await flushPromises() }

beforeEach(() => {
  setActivePinia(createPinia())
  grantAllPermissions()
  mocks.auth = reactive({ user: { clinic: { name: 'Clínica Sol', cnpj: '12345678000190', workingHours: [] } } })
  mocks.update.mockReset().mockImplementation(async data => { Object.assign(mocks.auth.user.clinic, data); return { success: true } })
  mocks.upload.mockReset().mockResolvedValue({ success: true })
  Object.values(mocks.toast).forEach(fn => fn.mockReset())
  URL.createObjectURL = vi.fn(() => 'blob:logo')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => { wrapper?.unmount(); wrapper = null; document.body.innerHTML = '' })

describe('janela', () => {
  it('no computador abre na primeira parte e o menu troca o endereço', async () => {
    await open()
    expect(find('h2').textContent).toBe('Identidade da clínica')
    await click([...document.querySelectorAll('.settings-menu .item')].find(item => item.textContent.includes('Endereços')))
    expect(query()).toEqual({ settings: '1', tab: 'unidades' })
    expect(find('[aria-current="page"]').textContent).toContain('Endereços')
  })

  it('no celular mostra a lista, abre a parte e volta para a lista', async () => {
    await open(undefined, { phone: true })
    expect(document.querySelectorAll('.settings-menu .item')).toHaveLength(9)
    await click([...document.querySelectorAll('.settings-menu .item')][1])
    expect(query().tab).toBe('unidades')
    expect(find('.settings-menu')).toBeNull()
    await click(find('.back'))
    await vi.waitFor(() => expect(find('.settings-menu')).toBeTruthy())
    expect(query().tab).toBeUndefined()
  })

  it('com mudança sem salvar pergunta antes de sair; ficar mantém o que foi escrito', async () => {
    await open('identidade')
    await type('Clínica Lua')
    void router.push({ path: '/', query: { settings: '1', tab: 'auditoria' } })
    await flushPromises()
    expect(document.body.textContent).toContain('Sair sem salvar?')
    await click(button('Continuar aqui'))
    expect(query().tab).toBe('identidade')
    expect(find('input[aria-label="Nome da clínica"]').value).toBe('Clínica Lua')
    void router.push({ path: '/', query: { settings: '1', tab: 'auditoria' } })
    await flushPromises()
    await click(button('Sair sem salvar'))
    expect(query().tab).toBe('auditoria')
    expect(mocks.update).not.toHaveBeenCalled()
  })
})

describe('identidade', () => {
  it('CNPJ guardado só com números: abrir não conta como mudança', async () => {
    await open('identidade')
    await new Promise(done => setTimeout(done, 5))
    await flushPromises()
    expect(find('input[aria-label="CNPJ"]').value).toBe('12.345.678/0001-90')
    expect(document.body.textContent).not.toContain('Mudanças ainda não salvas')
    expect(button('Salvar').disabled).toBe(true)
  })

  it('salva só a identidade e a conta atualizada não apaga o que está sendo escrito', async () => {
    await open('identidade')
    expect(button('Salvar').disabled).toBe(true)
    await type('Clínica Lua')
    mocks.auth.user.clinic = { ...mocks.auth.user.clinic, name: 'Outro nome' }
    await flushPromises()
    expect(find('input[aria-label="Nome da clínica"]').value).toBe('Clínica Lua')
    await click(button('Salvar'))
    expect(mocks.update).toHaveBeenCalledTimes(1)
    expect(Object.keys(mocks.update.mock.calls[0][0]).sort()).toEqual(['cnpj', 'marketingName', 'name', 'responsibleName'])
    expect(mocks.toast.success).toHaveBeenCalled()
  })

  it('se a logo falha, nada é salvo', async () => {
    mocks.upload.mockResolvedValue({ success: false, error: null })
    await open('identidade')
    const field = find('input[type="file"]')
    Object.defineProperty(field, 'files', { value: [new File(['x'], 'logo.png', { type: 'image/png' })] })
    Object.defineProperty(field, 'value', { value: '', writable: true })
    field.dispatchEvent(new Event('change'))
    await flushPromises()
    await click(button('Salvar'))
    expect(mocks.upload).toHaveBeenCalledTimes(1)
    expect(mocks.update).not.toHaveBeenCalled()
    expect(mocks.toast.error).toHaveBeenCalled()
  })
})

it('horário: manda só os dias abertos', async () => {
  await open('horario')
  expect(document.body.textContent).toContain('5 dias, 45 h por semana')
  const [monday] = document.querySelectorAll('.hours li input')
  monday.checked = false
  monday.dispatchEvent(new Event('change'))
  await flushPromises()
  await click(button('Salvar'))
  const sent = mocks.update.mock.calls[0][0]
  expect(sent.workingHours.map(({ day }) => day)).toEqual(['Terça', 'Quarta', 'Quinta', 'Sexta'])
  expect(sent.allowAppointmentsOutsideWorkingHours).toBe(false)
})

it('regras: preserva o que já existia na configuração da clínica', async () => {
  mocks.auth.user.clinic.config = { outra: 1 }
  await open('configuracoes')
  wrapper.findAllComponents({ name: 'StyledSelect' })[0].vm.$emit('update:modelValue', 'obrigatorio')
  await flushPromises()
  await click(button('Salvar'))
  expect(mocks.update).toHaveBeenCalledWith({ config: { outra: 1, cancellationReason: 'obrigatorio', autoStatus: { timeInMinutes: 120, targetStatus: 'Não Compareceu' } } })
})

it('endereço com CEP só com números: abrir e sair do campo não muda nada nem troca a rua', async () => {
  mocks.cep.mockReset().mockResolvedValue({ street: 'Rua do Sol', neighborhood: 'Outro', city: 'Recife', state: 'PE' })
  await open('unidades')
  await click(find('button.unit'))
  const cep = document.querySelectorAll('.address input')[1]
  await new Promise(done => setTimeout(done, 5))
  cep.dispatchEvent(new Event('blur'))
  await flushPromises()
  expect(cep.value).toBe('50010-000')
  expect(mocks.cep).not.toHaveBeenCalled()
  expect(document.body.textContent).not.toContain('Mudanças ainda não salvas')
  cep.value = '50000000'
  cep.dispatchEvent(new Event('input'))
  await flushPromises()
  expect(mocks.cep).toHaveBeenCalledTimes(1)
  expect(document.querySelectorAll('.address input')[2].value).toBe('Rua do Sol')
  expect(document.body.textContent).toContain('Mudanças ainda não salvas')
})

describe('painéis avisam a janela', () => {
  let shared
  const role = { _id: 'r1', name: 'Recepção', description: '', baseRole: 'recepcionista', systemKey: null, isProtected: false, revision: 1, memberCount: 0, permissions: [{ key: 'agenda.view', scope: 'all' }] }
  const member = { _id: 'm1', name: 'Bia', email: 'b@x.test', baseRole: 'recepcionista', role: { id: 'r1' }, overrides: { grant: [], deny: [] }, unitIds: [], canManage: true }
  const Drawer = { template: '<div><slot /></div>' }
  async function panel(component, props) {
    wrapper = mount({ setup() { shared = provideSettingsWindow(); return () => h(component, props) } }, { global: { stubs: { StepDrawer: Drawer } } })
    await flushPromises()
    expect(shared.isDirty.value).toBe(false)
  }
  it('cargo', async () => {
    await panel(RoleEditorDrawer, { role, roles: [role] })
    const name = wrapper.findAllComponents({ name: 'FormInput' }).find(item => item.props('label') === 'Nome do cargo')
    name.vm.$emit('update:modelValue', 'Outro')
    await flushPromises()
    expect(shared.isDirty.value).toBe(true)
    name.vm.$emit('update:modelValue', 'Recepção')
    await flushPromises()
    expect(shared.isDirty.value).toBe(false)
  })
  it('cargo só de leitura nunca avisa', () => panel(RoleEditorDrawer, { role, roles: [role], readOnly: true }))
  it('acessos do membro', async () => {
    await panel(MemberAccessDrawer, { member, roles: [role] })
    wrapper.findAllComponents({ name: 'StyledSelect' })[0].vm.$emit('update:modelValue', 'r2')
    await flushPromises()
    expect(shared.isDirty.value).toBe(true)
  })
  it('convite', async () => {
    await panel(InviteEmployeeModal, {})
    wrapper.findAllComponents({ name: 'FormInput' })[0].vm.$emit('update:modelValue', 'novo@x.test')
    await flushPromises()
    expect(shared.isDirty.value).toBe(true)
  })
})

describe('lista de modelos', () => {
  const items = [{ _id: 'a', name: 'Avaliação' }, { _id: 'b', name: 'Botox' }, { _id: 'c', name: 'Bioestimulador' }]
  const remove = vi.fn(async ids => ({ deleted: ids.length, failed: 0 }))
  const show = props => { remove.mockClear(); wrapper = mount(TemplatesList, { attachTo: document.body, props: { items, deleteTemplates: remove, ...props } }) }

  it('seleciona vários e só exclui depois de confirmar', async () => {
    show()
    await click(button('Selecionar'))
    await wrapper.findAll('.template .open')[0].trigger('click')
    await wrapper.findAll('.template .open')[2].trigger('click')
    expect(wrapper.text()).toContain('2 de 3')
    await click(button('Excluir'))
    expect(remove).not.toHaveBeenCalled()
    await click([...document.querySelectorAll('.confirm-panel button')].at(-1))
    expect(remove).toHaveBeenCalledWith(['a', 'c'])
    expect(mocks.toast.success).toHaveBeenCalledWith('2 modelos excluídos.')
  })

  it('fora da seleção, tocar abre o modelo', async () => {
    show()
    await wrapper.findAll('.template .open')[1].trigger('click')
    expect(wrapper.emitted('edit')).toEqual([['b']])
  })

  it('vazio oferece criar e falha oferece tentar de novo', async () => {
    show({ items: [] })
    await click(button('Novo modelo'))
    expect(wrapper.emitted('create')).toHaveLength(1)
    await wrapper.setProps({ failed: true })
    await click(button('Tentar de novo'))
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
})
