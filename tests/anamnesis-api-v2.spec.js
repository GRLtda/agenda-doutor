import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }))
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
vi.mock('@/api/index', () => ({ default: http }))
vi.mock('vue-toastification', () => ({ useToast: () => toast }))

const { useAnamnesisStore } = await import('@/stores/anamnesis')

const v2 = (data) => ({ data: { success: true, data } })
const failure = (status, error) => ({ response: { status, data: { success: false, message: error.message, error } } })

describe('anamnese na v2', () => {
  beforeEach(() => { vi.clearAllMocks(); setActivePinia(createPinia()) })

  it('lista todas as páginas do paciente', async () => {
    http.get
      .mockResolvedValueOnce(v2({ anamneses: [{ _id: 'a' }], pagination: { page: 1, pages: 2 } }))
      .mockResolvedValueOnce(v2({ anamneses: [{ _id: 'b' }], pagination: { page: 2, pages: 2 } }))
    const store = useAnamnesisStore()
    await store.fetchAnamnesisForPatient('p1')
    expect(store.patientAnamneses.map((item) => item._id)).toEqual(['a', 'b'])
    expect(http.get).toHaveBeenLastCalledWith('/v2/anamneses/patient/p1', { params: { page: 2, limit: 100 } })
  })

  it('devolve o motivo em texto quando as respostas não são salvas', async () => {
    http.put.mockRejectedValueOnce(failure(400, { message: 'Confira os campos.', details: { fields: [{ field: 'answers', message: 'Responda ao menos uma pergunta.' }] } }))
    const result = await useAnamnesisStore().updateAnamnesisResponse('p1', 'r1', { answers: [], status: 'Preenchido' })
    expect(result.error).toBe('Responda ao menos uma pergunta.')
    expect(http.put).toHaveBeenCalledWith('/v2/anamneses/patient/p1/r1', { answers: [] })
  })

  it('mostra o motivo ao excluir um modelo em uso', async () => {
    http.delete.mockRejectedValueOnce(failure(409, { message: 'Não é possível remover: existem respostas vinculadas a este modelo.', details: {} }))
    await useAnamnesisStore().deleteTemplate('t1')
    expect(toast.error).toHaveBeenCalledWith('Não é possível remover: existem respostas vinculadas a este modelo.')
  })
})
