// Pacientes na v2: tira o envelope e devolve às telas o formato que elas usam.
import { beforeEach, expect, it, vi } from 'vitest'
import { createPatient, getAllPatients } from '@/api/patients'
import { getNotesByPatient } from '@/api/patientNotes'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/index', () => ({ default: client }))

const ok = (data) => ({ data: { success: true, data } })
const pagination = { page: 1, limit: 10, total: 12, pages: 2 }
beforeEach(() => vi.clearAllMocks())

it('entrega lista, cadastro e anotações sem o envelope', async () => {
  client.get
    .mockResolvedValueOnce(ok({ patients: [{ _id: '1' }], pagination, professionalCount: 1 }))
    .mockResolvedValueOnce(ok({ notes: [{ _id: 'n' }], pagination }))
  client.post.mockResolvedValue(ok({ patient: { _id: '2' } }))

  expect((await getAllPatients({ page: 1, professional: '' })).data).toEqual({ data: [{ _id: '1' }], professionalCount: 1, ...pagination })
  expect(client.get).toHaveBeenLastCalledWith('/v2/patients', { params: { page: 1 } })
  expect((await getNotesByPatient('1')).data.pagination).toEqual({ page: 1, limit: 10, totalCount: 12, totalPages: 2, hasMore: true })
  expect((await createPatient({ name: 'Ana' })).data).toEqual({ _id: '2' })
})
