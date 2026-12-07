import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEmployeesStore } from '@/stores/employees'
import * as api from '@/api/employees'

vi.mock('@/api/employees', () => ({
  getEmployeesAndInvites: vi.fn(),
  inviteEmployee: vi.fn(),
  deactivateEmployee: vi.fn(),
  updateEmployeeRole: vi.fn(),
  cancelInvitation: vi.fn(),
}))

const list = { data: { activeEmployees: [{ _id: 'u1' }], pendingInvitations: [{ _id: 'i1' }] } }
const apiError = (message) => ({ response: { data: { message } } })

beforeEach(() => setActivePinia(createPinia()))

describe('store da equipe', () => {
  it('carrega equipe e convites', async () => {
    api.getEmployeesAndInvites.mockResolvedValue(list)
    const store = useEmployeesStore()
    expect(await store.fetchEmployees()).toEqual({ success: true })
    expect(store.activeEmployees).toHaveLength(1)
    expect(store.pendingInvitations).toHaveLength(1)
  })

  it('explica a falha de carregamento sem termos técnicos', async () => {
    api.getEmployeesAndInvites.mockRejectedValue(new Error('Network Error'))
    const store = useEmployeesStore()
    const result = await store.fetchEmployees()
    expect(result.success).toBe(false)
    expect(store.error).toMatch(/Não foi possível carregar a equipe/)
    expect(store.error).not.toMatch(/network|error|500/i)
  })

  it('cancelar convite recarrega a lista sem ligar o carregamento', async () => {
    api.cancelInvitation.mockResolvedValue({})
    api.getEmployeesAndInvites.mockResolvedValue({ data: { activeEmployees: [], pendingInvitations: [] } })
    const store = useEmployeesStore()
    store.pendingInvitations = [{ _id: 'i1' }]
    const pending = store.cancelPendingInvitation('i1')
    expect(store.isLoading).toBe(false)
    expect(await pending).toEqual({ success: true })
    expect(store.pendingInvitations).toEqual([])
  })

  it('repassa a mensagem da API quando o cancelamento falha', async () => {
    api.cancelInvitation.mockRejectedValue(apiError('Convite pendente não encontrado.'))
    const result = await useEmployeesStore().cancelPendingInvitation('i1')
    expect(result).toEqual({ success: false, error: 'Convite pendente não encontrado.' })
  })

  it('repassa o limite do plano ao alterar o cargo e usa texto de apoio sem resposta', async () => {
    const store = useEmployeesStore()
    api.updateEmployeeRole.mockRejectedValue(apiError('Limite de médicos atingido para o plano Básico.'))
    expect((await store.updateEmployeeRole('u1', 'medico')).error).toBe('Limite de médicos atingido para o plano Básico.')
    api.deactivateEmployee.mockRejectedValue(new Error('timeout'))
    const removal = await store.deactivateEmployee('u1')
    expect(removal.error).toMatch(/Não foi possível remover/)
    expect(removal.error).not.toMatch(/timeout/i)
  })

  it('devolve o motivo do convite recusado', async () => {
    api.inviteEmployee.mockRejectedValue(apiError('Já existe um convite pendente para este e-mail.'))
    const result = await useEmployeesStore().inviteEmployee({ email: 'a@b.co', role: 'gerente' })
    expect(result).toEqual({ success: false, error: 'Já existe um convite pendente para este e-mail.' })
  })
})
