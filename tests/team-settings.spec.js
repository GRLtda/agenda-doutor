import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import EmployeesSettings from '@/views/pages/configuracoes/tabs/EmployeesSettings.vue'
import { grantAllPermissions } from './helpers/grantAllPermissions'
import { createPinia, setActivePinia } from 'pinia'
import { usePermissionsStore } from '@/stores/permissions'

const mocks = vi.hoisted(() => ({
  store: null,
  auth: null,
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

vi.mock('@/stores/employees', () => ({ useEmployeesStore: () => mocks.store }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: null }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.auth }))
vi.mock('@/composables/usePlanAccess', () => ({ usePlanAccess: () => ({ currentPlan: { value: 'premium' } }) }))
vi.mock('@/api/permissions', () => ({ fetchMembers: vi.fn().mockResolvedValue([]), fetchRoles: vi.fn().mockResolvedValue([]), changeMemberRole: vi.fn() }))
vi.mock('@/api/employees', () => ({ getPlanLimits: vi.fn().mockResolvedValue({ includedDoctors: 3, currentDoctors: 0, pendingInvites: 1, availableSlots: 1 }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => mocks.toast }))

const day = 24 * 60 * 60 * 1000
const ownerPhoto = 'https://cdn.exemplo.test/foto-owner.jpg'

function buildStore(overrides = {}) {
  return reactive({
    isLoading: false,
    error: null,
    activeEmployees: [
      { _id: 'u1', name: 'Dra. Ana Lima', email: 'ana@clinica.test', phone: '11999990000', role: 'owner', profilePhotoUrl: ownerPhoto },
      { _id: 'u2', name: 'Bruno Costa', email: 'bruno@clinica.test', phone: '', role: 'recepcionista', profilePhotoUrl: null },
    ],
    pendingInvitations: [
      { _id: 'i1', email: 'novo@clinica.test', role: 'medico', createdAt: new Date(Date.now() - 2 * day).toISOString(), tokenExpires: new Date(Date.now() + 5 * day).toISOString(), token: 'tok-1' },
      { _id: 'i2', email: 'velho@clinica.test', role: 'gerente', createdAt: new Date(Date.now() - 10 * day).toISOString(), tokenExpires: new Date(Date.now() - 3 * day).toISOString(), token: 'tok-2' },
    ],
    declinedInvitations: [],
    renewInvitation: vi.fn().mockResolvedValue({ success: true, token: 'novo' }),
    fetchEmployees: vi.fn().mockResolvedValue({ success: true }),
    cancelPendingInvitation: vi.fn().mockResolvedValue({ success: true }),
    deactivateEmployee: vi.fn().mockResolvedValue({ success: true }),
    updateEmployeeRole: vi.fn().mockResolvedValue({ success: true }),
    ...overrides,
  })
}

const stubs = {
  InviteEmployeeModal: true,
  AppDropdownActions: { template: '<div class="actions-stub"><slot :close="() => {}" /></div>' },
}

let wrapper
// `grant: false` simula quem não tem nenhuma permissão da equipe.
async function open({ grant = true } = {}) {
  if (grant) grantAllPermissions()
  else {
    setActivePinia(createPinia())
    usePermissionsStore().applyFromServer({ permissionsVersion: 'teste', permissions: [], permissionScopes: {}, isOwner: false })
  }
  wrapper = mount(EmployeesSettings, { attachTo: document.body, global: { stubs } })
  await flushPromises()
  return wrapper
}
const people = () => wrapper.findAll('ul[aria-label="Equipe"] > li')
const invites = () => wrapper.findAll('ul[aria-label="Convites"] > li')
const dialogButton = (label) => [...document.body.querySelectorAll('.confirm-panel button')].find((b) => b.textContent.includes(label))

beforeEach(() => {
  document.body.innerHTML = '<div id="tab-actions"></div>'
  mocks.store = buildStore()
  mocks.auth = { user: { role: 'owner' } }
})
afterEach(() => wrapper?.unmount())

describe('equipe', () => {
  it('mostra as vagas de médico do plano e quem conta como médico', async () => {
    await open()
    expect(wrapper.text()).toContain('2 de 3 médicos do plano em uso')
    const rows = people()
    expect(rows[0].text()).toContain('Conta como médico')
    expect(rows[0].text()).toContain('(11) 99999-0000')
    expect(rows[1].text()).not.toContain('Conta como médico')
  })

  it('mostra a foto de quem tem e a inicial de quem não tem', async () => {
    await open()
    const rows = people()
    expect(rows).toHaveLength(2)
    expect(rows[0].find('img').attributes('src')).toBe(ownerPhoto)
    expect(rows[0].text()).toContain('Dra. Ana Lima')
    expect(rows[0].text()).toContain('ana@clinica.test')
    expect(rows[0].text()).toContain('Proprietário')
    expect(rows[1].find('img').exists()).toBe(false)
    expect(rows[1].find('.team-avatar').text()).toBe('B')
    // Sem telefone, nada no lugar.
    expect(rows[1].text()).not.toContain('Não informado')
  })

  it('volta para a inicial quando a foto não carrega', async () => {
    await open()
    await people()[0].find('img').trigger('error')
    expect(people()[0].find('img').exists()).toBe(false)
    expect(people()[0].find('.team-avatar').text()).toBe('D')
  })

  it('não oferece ações para o proprietário e as oferece para os demais', async () => {
    await open()
    const rows = people()
    expect(rows[0].find('.actions-stub').exists()).toBe(false)
    expect(rows[1].find('.actions-stub').exists()).toBe(true)
  })

  it('esconde convidar e ações de quem não gerencia a equipe', async () => {
    await open({ grant: false })
    expect(document.body.querySelector('#tab-actions').textContent).not.toContain('Convidar')
    expect(wrapper.find('.actions-stub').exists()).toBe(false)
  })

  it('mostra esqueleto no primeiro carregamento', async () => {
    mocks.store = buildStore({ isLoading: true, activeEmployees: [], pendingInvitations: [] })
    await open()
    expect(wrapper.findAll('.waiting')).toHaveLength(4)
    expect(wrapper.text()).not.toContain('Sua equipe começa aqui')
  })

  it('mostra o motivo e permite tentar de novo quando a consulta falha', async () => {
    mocks.store = buildStore({ error: 'Não foi possível carregar a equipe agora.', activeEmployees: [], pendingInvitations: [] })
    await open()
    expect(wrapper.find('[role="alert"]').text()).toContain('Não foi possível carregar a equipe agora.')
    const retry = wrapper.findAll('button').find((b) => b.text() === 'Tentar de novo')
    await retry.trigger('click')
    expect(mocks.store.fetchEmployees).toHaveBeenCalledTimes(2)
  })

  it('mostra estado vazio com convite quando só existe o dono logado', async () => {
    mocks.store = buildStore({ activeEmployees: [], pendingInvitations: [] })
    await open()
    expect(wrapper.text()).toContain('Sua equipe começa aqui')
    const everywhere = [...document.body.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Convidar')
    expect(everywhere).toHaveLength(1)
  })
})

describe('convites', () => {
  it('os convites aparecem junto da equipe, com a situação de cada um', async () => {
    await open()
    expect(people()).toHaveLength(2)
    const rows = invites()
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('novo@clinica.test')
    expect(rows[0].text()).toContain('Profissional de saúde')
    expect(rows[0].text()).toContain('Aguardando aceite')
    expect(rows[1].text()).toContain('Expirado')
  })

  it('copia o link só de convites que ainda valem', async () => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    await open()
    const rows = invites()
    const copyIn = (row) => row.findAll('button').find((b) => b.text().includes('Copiar link'))
    expect(copyIn(rows[1])).toBeUndefined()
    await copyIn(rows[0]).trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/e/tok-1`)
    expect(mocks.toast.info).toHaveBeenCalled()
  })

  it('não mostra copiar link quando a API não devolve o token', async () => {
    mocks.store = buildStore({ pendingInvitations: [{ _id: 'i9', email: 'sem@clinica.test', role: 'gerente', createdAt: new Date().toISOString(), tokenExpires: new Date(Date.now() + day).toISOString() }] })
    await open()
    expect(wrapper.findAll('button').some((b) => b.text().includes('Copiar link'))).toBe(false)
  })

  it('cancela o convite depois da confirmação', async () => {
    await open()
    const cancel = invites()[0].findAll('button').find((b) => b.text().includes('Cancelar convite'))
    await cancel.trigger('click')
    expect(document.body.querySelector('.confirm-panel').textContent).toContain('novo@clinica.test')
    expect(mocks.store.cancelPendingInvitation).not.toHaveBeenCalled()
    dialogButton('Cancelar convite').click()
    await flushPromises()
    expect(mocks.store.cancelPendingInvitation).toHaveBeenCalledWith('i1')
    expect(mocks.toast.success).toHaveBeenCalledWith('Convite para novo@clinica.test cancelado.')
    expect(document.body.querySelector('.confirm-panel')).toBeNull()
  })

  it('manter o convite fecha o diálogo sem cancelar', async () => {
    await open()
    await invites()[0].findAll('button').find((b) => b.text().includes('Cancelar convite')).trigger('click')
    dialogButton('Manter convite').click()
    await flushPromises()
    expect(mocks.store.cancelPendingInvitation).not.toHaveBeenCalled()
    expect(document.body.querySelector('.confirm-panel')).toBeNull()
  })

  it('mostra o motivo quando o cancelamento falha', async () => {
    mocks.store.cancelPendingInvitation.mockResolvedValue({ success: false, error: 'Este convite já foi aceito ou cancelado.' })
    await open()
    await invites()[0].findAll('button').find((b) => b.text().includes('Cancelar convite')).trigger('click')
    dialogButton('Cancelar convite').click()
    await flushPromises()
    expect(mocks.toast.error).toHaveBeenCalledWith('Este convite já foi aceito ou cancelado.')
    expect(mocks.toast.success).not.toHaveBeenCalled()
  })

  it('sem convite, a parte de convites não aparece', async () => {
    mocks.store = buildStore({ pendingInvitations: [] })
    await open()
    expect(people()).toHaveLength(2)
    expect(wrapper.text()).not.toContain('Convites')
  })

  it('esconde as ações de convite de quem não gerencia a equipe', async () => {
    await open({ grant: false })
    expect(wrapper.find('.actions-stub').exists()).toBe(false)
  })
})

describe('demitir e alterar cargo', () => {
  it('demite só depois da confirmação', async () => {
    await open()
    const demitir = people()[1].findAll('button').find((b) => b.text().includes('Demitir'))
    await demitir.trigger('click')
    expect(mocks.store.deactivateEmployee).not.toHaveBeenCalled()
    dialogButton('Demitir').click()
    await flushPromises()
    expect(mocks.store.deactivateEmployee).toHaveBeenCalledWith('u2')
    expect(mocks.toast.success).toHaveBeenCalledWith('Bruno Costa foi removido(a) da equipe.')
  })

  it('mostra o motivo devolvido pela API quando o cargo não pode ser alterado', async () => {
    mocks.store.updateEmployeeRole.mockResolvedValue({ success: false, error: 'Limite de médicos atingido para o plano Básico.' })
    await open()
    await people()[1].findAll('button').find((b) => b.text().includes('Alterar cargo')).trigger('click')
    const select = wrapper.findComponent({ name: 'StyledSelect' })
    expect(select.exists()).toBe(true)
    select.vm.$emit('update:modelValue', 'medico')
    await flushPromises()
    expect(mocks.store.updateEmployeeRole).toHaveBeenCalledWith('u2', 'medico')
    expect(mocks.toast.error).toHaveBeenCalledWith('Limite de médicos atingido para o plano Básico.')
    expect(wrapper.findComponent({ name: 'StyledSelect' }).exists()).toBe(false)
  })

  it('Escape cancela a edição do cargo sem chamar a API', async () => {
    await open()
    await people()[1].findAll('button').find((b) => b.text().includes('Alterar cargo')).trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(wrapper.findComponent({ name: 'StyledSelect' }).exists()).toBe(false)
    expect(mocks.store.updateEmployeeRole).not.toHaveBeenCalled()
  })
})

describe('convite recusado e renovação', () => {
  const declined = { _id: 'i3', email: 'nao@clinica.test', role: 'gerente', status: 'declined', createdAt: new Date().toISOString() }

  it('mostra a recusa e permite convidar de novo', async () => {
    mocks.store = buildStore({ declinedInvitations: [declined] })
    await open()
    const row = invites().find((r) => r.text().includes('nao@clinica.test'))
    expect(row.text()).toContain('Recusado')
    expect(row.text()).not.toContain('Cancelar convite')
    await row.findAll('button').find((b) => b.text() === 'Convidar de novo').trigger('click')
    await flushPromises()
    expect(mocks.store.renewInvitation).toHaveBeenCalledWith('i3')
  })

  it('sem permissão, não há ação de renovar', async () => {
    mocks.store = buildStore({ declinedInvitations: [declined] })
    await open({ grant: false })
    expect(wrapper.text()).not.toContain('Convidar de novo')
    expect(wrapper.text()).not.toContain('Gerar novo link')
  })
})
