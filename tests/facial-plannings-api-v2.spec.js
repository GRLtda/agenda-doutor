import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const http = { get: vi.fn(), post: vi.fn(), put: vi.fn() }
vi.mock('@/api/index', () => ({ default: http }))

const api = await import('@/api/facial-plannings')
const { useFacialPlanningsStore } = await import('@/stores/facialPlannings')

const page = (items, pages) => ({ data: { success: true, data: { plannings: items, pagination: { pages } } } })

describe('planejamento facial na v2', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('junta todas as páginas do histórico', async () => {
    http.get.mockResolvedValueOnce(page([{ _id: 'a' }], 2)).mockResolvedValueOnce(page([{ _id: 'b' }], 2))
    const { data } = await api.listFacialPlanningsByPatient('p1')
    expect(data.map((item) => item._id)).toEqual(['a', 'b'])
    expect(http.get).toHaveBeenLastCalledWith('/v2/facial-plannings/patient/p1', { params: { page: 2, limit: 100 } })
  })

  it('não deixa planejamentos de outro paciente quando a carga falha', async () => {
    const store = useFacialPlanningsStore()
    http.get.mockResolvedValueOnce(page([{ _id: 'a' }], 1))
    await store.fetchByPatient('p1')
    http.get.mockRejectedValueOnce(new Error('rede'))
    const result = await store.fetchByPatient('p2')
    expect(store.plannings).toEqual([])
    expect(result.error).toContain('conexão')
  })

  it('mostra o motivo do campo recusado ao salvar', async () => {
    const store = useFacialPlanningsStore()
    http.post.mockRejectedValueOnce({
      response: { status: 400, data: { success: false, error: { message: 'Confira os campos.', details: { fields: [{ field: 'points.0.x', message: 'Posição fora do mapa.' }] } } } },
    })
    expect((await store.save({ patientId: 'p1', points: [] })).error).toBe('Posição fora do mapa.')
  })
})
