// Tela Histórico de Atividades: agrupamento por dia, chip de tipo de ação,
// expansão das mudanças e estados vazios.
// Rodar: npm run test:audit
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMocks = vi.hoisted(() => ({ getAuditLogs: vi.fn() }))
vi.mock('@/api/audit', () => apiMocks)

const storeState = vi.hoisted(() => ({ logs: [], pagination: null, displayOptions: { entities: [] }, isLoading: false, error: null, fetchLogs: null, members: [], fetchMembers: vi.fn() }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: null }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('@/stores/audit', () => ({
  useAuditStore: () => ({
    get logs() { return storeState.logs },
    get pagination() { return storeState.pagination || { page: 1, pages: 1, total: 0, limit: 20 } },
    get displayOptions() { return storeState.displayOptions },
    get isLoading() { return storeState.isLoading },
    get error() { return storeState.error },
    fetchLogs: (...args) => storeState.fetchLogs(...args),
    get members() { return storeState.members },
    isLoadingMembers: false,
    fetchMembers: storeState.fetchMembers,
  }),
}))

const toastError = vi.hoisted(() => vi.fn())
vi.mock('@/lib/toast', () => ({ useToast: () => ({ error: toastError }) }))

const AuditLog = (await import('@/views/pages/configuracoes/tabs/AuditLog.vue')).default

const apiResponse = (data) => ({ data })

const day = (offset) => {
  const date = new Date()
  date.setDate(date.getDate() - offset)
  date.setHours(14, 32, 0, 0)
  return date.toISOString()
}

const log = (id, patch = {}) => ({
  _id: id,
  action: 'APPOINTMENT_UPDATE',
  title: 'Agendamento atualizado',
  description: 'Ana Souza atualizou um agendamento "Retorno".',
  entity: 'Appointment',
  displayEntity: 'Agendamento',
  user: { name: 'Ana Souza' },
  createdAt: day(0),
  displayChanges: [
    { field: 'Status', oldValue: 'Agendado', newValue: 'Confirmado' },
    { field: 'Observações', oldValue: null, newValue: 'Paciente pediu troca de horário.' },
  ],
  ...patch,
})

beforeEach(() => {
  apiMocks.getAuditLogs.mockReset()
  toastError.mockReset()
  storeState.members = []
  storeState.fetchMembers.mockReset().mockResolvedValue({ success: true })
  apiMocks.getAuditLogs.mockImplementation((params) => {
    storeState.pagination = { page: params.page || 1, pages: 2, total: 30, limit: 20 }
    return Promise.resolve(apiResponse({ total: 30, page: params.page || 1, pages: 2, limit: 20, data: storeState.logs, displayOptions: storeState.displayOptions }))
  })
  storeState.fetchLogs = (...args) => apiMocks.getAuditLogs(...args).then(() => { storeState.logs = [...storeState.logs] })
})

const mountTab = async () => {
  document.body.innerHTML = '<div id="tab-actions"></div>'
  const wrapper = mount(AuditLog)
  await flushPromises()
  return wrapper
}

describe('agrupamento por dia', () => {
  it('agrupa os registros em Hoje e Ontem com um bloco por dia', async () => {
    storeState.logs = [log('1', { createdAt: day(0) }), log('2', { createdAt: day(1), action: 'PATIENT_CREATE', title: 'Paciente criado', description: 'Ana Souza criou o paciente "Bruno".', entity: 'Patient', displayEntity: 'Paciente', displayChanges: [] })]
    const w = await mountTab()

    const groups = w.findAll('.day')
    expect(groups.length).toBe(2)
    expect(groups[0].text()).toContain('Hoje')
    expect(groups[1].text()).toContain('Ontem')
    // Cada item do grupo com título, tipo e descrição visíveis
    expect(groups[0].text()).toContain('Agendamento atualizado')
    expect(groups[0].find('.kind.updated').exists()).toBe(true)
    expect(groups[0].text()).toContain('Ana Souza atualizou um agendamento')
    // Sem rótulo de entidade depois do chip: título e descrição já nomeiam
    // o que foi alterado ("Agendamento atualizado" / "um agendamento").
    expect(groups[0].find('.log-entity').exists()).toBe(false)
  })

  it('marca criado/excluído pelo action do registro', async () => {
    storeState.logs = [
      log('1', { action: 'APPOINTMENT_CREATE', title: 'Agendamento criado' }),
      log('2', { action: 'APPOINTMENT_DELETE', title: 'Agendamento excluído', displayChanges: [] }),
    ]
    const w = await mountTab()
    expect(w.find('.kind.created').attributes('aria-label')).toBe('Criado')
    expect(w.find('.kind.deleted').attributes('aria-label')).toBe('Excluído')
  })
})

describe('expansão das mudanças', () => {
  it('mostra o antigo e o novo ao abrir o registro', async () => {
    storeState.logs = [log('1')]
    const w = await mountTab()
    expect(w.find('.changes').exists()).toBe(false)

    await w.find('button.audit-item').trigger('click')
    expect(w.find('.changes').exists()).toBe(true)
    expect(w.find('.old').text()).toBe('Antes: Agendado')
    expect(w.find('.new').text()).toBe('Depois: Confirmado')
    expect(w.findAll('.changes .new')[1].text()).toBe('Depois: Paciente pediu troca de horário.')
    expect(w.findAll('.changes .old')).toHaveLength(1) // sem valor antigo, só o novo

    await w.find('button.audit-item').trigger('click')
    expect(w.find('.changes').exists()).toBe(false)
  })

  it('item sem mudanças não é expansível', async () => {
    storeState.logs = [log('1', { displayChanges: [] })]
    const w = await mountTab()
    expect(w.find('button.audit-item').exists()).toBe(false)
    expect(w.find('.audit-item svg.arrow').exists()).toBe(false)
  })
})

describe('filtros e estado', () => {
  it('aplica os filtros ao trocar usuário e tipo', async () => {
    storeState.logs = [log('1')]
    storeState.members = [{ _id: 'u1', name: 'Bruno Lima', photoUrl: null, isFormer: false }]
    const w = await mountTab()

    const filter = w.findComponent({ name: 'GalleryFilter' })
    filter.vm.$emit('update:category', 'u1')
    await flushPromises()
    expect(apiMocks.getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, userId: 'u1' }))
    filter.vm.$emit('update:type', 'Appointment')
    await flushPromises()
    expect(apiMocks.getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ entity: 'Appointment' }))
    expect(filter.props('count')).toBe(2)
    filter.vm.$emit('clear')
    await flushPromises()
    expect(apiMocks.getAuditLogs).toHaveBeenLastCalledWith({ page: 1, limit: 20, userId: undefined, entity: undefined })
  })

  it('quem saiu continua no filtro e na linha, com o ícone no lugar da foto; foto quebrada vira inicial', async () => {
    storeState.members = [
      { _id: 'u1', name: 'Bruno Lima', photoUrl: 'https://fotos.test/bruno.jpg', isFormer: false },
      { _id: 'u2', name: 'Carla Dias', photoUrl: null, isFormer: true },
    ]
    storeState.logs = [
      log('1', { action: 'EMPLOYEE_LEAVE', title: 'Saiu da equipe', user: { name: 'Carla Dias', photoUrl: null, isFormer: true } }),
      log('2', { user: { name: 'Bruno Lima', photoUrl: 'https://fotos.test/bruno.jpg', isFormer: false } }),
    ]
    const w = await mountTab()
    const options = w.findComponent({ name: 'GalleryFilter' }).props('categoryOptions')
    expect(options[2]).toEqual({ value: 'u2', label: 'Carla Dias (saiu)' })

    const [left, current] = w.findAll('.audit-item')
    expect(left.find('.kind').exists()).toBe(false)
    expect(left.find('.team-avatar.is-former').attributes('aria-label')).toBe('Não faz mais parte da equipe')
    expect(left.find('img').exists()).toBe(false)
    expect(current.find('.is-former').exists()).toBe(false)
    await current.find('.team-avatar img').trigger('error')
    expect(current.find('.team-avatar').text()).toBe('B')
  })

  it('falha ao carregar as pessoas avisa e mantém o histórico', async () => {
    storeState.fetchMembers.mockResolvedValue({ success: false, error: 'Não foi possível carregar as pessoas do filtro.' })
    storeState.logs = [log('1')]
    const w = await mountTab()
    expect(toastError).toHaveBeenCalledWith('Não foi possível carregar as pessoas do filtro.')
    expect(w.findAll('.audit-item').length).toBe(1)
  })

  it('paginação repassa a página nova', async () => {
    storeState.logs = [log('1')]
    const w = await mountTab()
    w.findComponent({ name: 'AppPagination' }).vm.$emit('page-change', 2)
    await flushPromises()
    expect(apiMocks.getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
  })

  it('vazio tem título e mensagem próprios', async () => {
    storeState.logs = []
    storeState.pagination = { page: 1, pages: 1, total: 0, limit: 20 }
    const w = await mountTab()
    expect(w.text()).toContain('Nenhuma atividade registrada')
    expect(w.text()).toContain('o registro aparece aqui')
  })

  it('erro na primeira carga oferece tentar de novo', async () => {
    storeState.logs = []
    storeState.error = 'Sem conexão'
    const w = await mountTab()
    expect(w.find('[role="alert"]').text()).toContain('O histórico não carregou')
    await w.findAll('button').find((b) => b.text() === 'Tentar de novo').trigger('click')
    expect(apiMocks.getAuditLogs).toHaveBeenCalledTimes(2)
    storeState.error = null
  })
})
