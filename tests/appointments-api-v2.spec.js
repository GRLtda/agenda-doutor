// Agendamentos na v2: tira o envelope, junta as páginas e não manda campo vazio.
import { beforeEach, expect, it, vi } from 'vitest'
import { checkConflict, createAppointment, getAppointments, updateAppointment } from '@/api/appointments'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/index', () => ({ default: client }))

const ok = (data) => ({ data: { success: true, data } })
beforeEach(() => vi.clearAllMocks())

it('entrega o período inteiro, os atendimentos e o conflito sem o envelope', async () => {
  client.get
    .mockResolvedValueOnce(ok({ appointments: [{ _id: '1' }], pagination: { pages: 2 } }))
    .mockResolvedValueOnce(ok({ appointments: [{ _id: '2' }], pagination: { pages: 2 } }))
    .mockResolvedValueOnce(ok({ conflict: false }))
  client.post.mockResolvedValue(ok({ appointment: { _id: '3' } }))
  client.patch.mockResolvedValue(ok({ appointment: { _id: '3', status: 'Iniciado' } }))

  expect((await getAppointments({ startDate: '2030-01-01', endDate: '2030-01-31' })).data).toEqual([{ _id: '1' }, { _id: '2' }])
  expect((await checkConflict('p', 'a', 'b')).data).toEqual({ conflict: false })
  expect(client.get).toHaveBeenLastCalledWith('/v2/appointments/check-conflict', { params: { patientId: 'p', startTime: 'a', endTime: 'b', doctorId: undefined, ignoreId: undefined } })
  expect((await createAppointment({ patient: 'p', doctor: '', unitId: '', notes: '' })).data).toEqual({ _id: '3' })
  expect(client.post).toHaveBeenCalledWith('/v2/appointments', { patient: 'p', notes: '' })
  expect((await updateAppointment('3', { status: 'Iniciado' })).data.status).toBe('Iniciado')
  expect(client.patch).toHaveBeenCalledWith('/v2/appointments/3', { status: 'Iniciado' })
})
