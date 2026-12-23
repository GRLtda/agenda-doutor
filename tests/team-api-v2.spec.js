// Equipe na v2: tira o envelope e junta as páginas.
import { beforeEach, expect, it, vi } from 'vitest'
import { getEmployeesAndInvites, getInvitationDetails, inviteEmployee } from '@/api/employees'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/index', () => ({ default: client }))

const ok = (data) => ({ data: { success: true, data } })
beforeEach(() => vi.clearAllMocks())

it('entrega equipe, convite e detalhes sem o envelope', async () => {
  client.get
    .mockResolvedValueOnce(ok({ activeEmployees: [{ _id: '1' }], pendingInvitations: [{ _id: 'c' }], pagination: { pages: 2 } }))
    .mockResolvedValueOnce(ok({ activeEmployees: [{ _id: '2' }], pendingInvitations: [{ _id: 'c' }], pagination: { pages: 2 } }))
    .mockResolvedValueOnce(ok({ invitation: { email: 'a@b.c', role: 'medico' } }))
  client.post.mockResolvedValue(ok({ invitation: { token: 't' } }))

  expect((await getEmployeesAndInvites()).data).toEqual({ activeEmployees: [{ _id: '1' }, { _id: '2' }], pendingInvitations: [{ _id: 'c' }], declinedInvitations: [] })
  expect((await getInvitationDetails('tok')).data.email).toBe('a@b.c')
  expect(client.get).toHaveBeenLastCalledWith('/v2/employees/invitations/tok')
  expect((await inviteEmployee({ email: 'a@b.c', role: 'medico' })).data.invitation.token).toBe('t')
})
