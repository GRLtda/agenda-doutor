import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const http = { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }
vi.mock('@/api/index', () => ({ default: http }))

const { useBudgetsStore } = await import('@/stores/budgets')

const page = (budgets, pages) => ({ data: { success: true, data: { budgets, pagination: { pages } } } })
const refused = (status, message, fields = []) => ({
  response: { status, data: { success: false, message, error: { code: 'X', message, details: { fields } } } },
})

describe('orçamentos na v2', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('junta as páginas e não deixa orçamentos de outro paciente quando falha', async () => {
    const store = useBudgetsStore()
    http.get.mockResolvedValueOnce(page([{ _id: 'a' }], 2)).mockResolvedValueOnce(page([{ _id: 'b' }], 2))
    await store.fetchBudgetsByPatient('p1')
    expect(store.budgets.map((b) => b._id)).toEqual(['a', 'b'])
    expect(http.get).toHaveBeenLastCalledWith('/v2/budgets/patient/p1', { params: { page: 2, limit: 100 } })

    http.get.mockRejectedValueOnce(new Error('rede'))
    await store.fetchBudgetsByPatient('p2')
    expect(store.budgets).toEqual([])
    expect(store.loadError).not.toBe('')
  })

  it('devolve o motivo da recusa e o campo', async () => {
    const store = useBudgetsStore()
    http.post.mockRejectedValueOnce(refused(400, 'Confira os campos.', [{ field: 'name', message: 'Dê um nome ao orçamento.' }]))
    const result = await store.createBudget({})
    expect(result.fields.name).toBe('Dê um nome ao orçamento.')
    expect(result.error).toBe('Dê um nome ao orçamento.')
  })

  it('lê o erro do PDF, que chega como arquivo', async () => {
    const store = useBudgetsStore()
    const body = new Blob(['{}'])
    // O Blob do jsdom não tem `text()`; o do navegador tem.
    body.text = async () => JSON.stringify({ error: { message: 'Orçamento não encontrado.' } })
    http.get.mockRejectedValueOnce({ response: { status: 404, data: body } })
    expect((await store.downloadPdf('a')).error).toBe('Orçamento não encontrado.')
  })

  it('reenviar um aprovado não volta para enviado', async () => {
    const store = useBudgetsStore()
    store.budgets = [{ _id: 'a', status: 'APPROVED' }]
    http.post.mockResolvedValueOnce({ data: { data: { message: 'ok' } } })
    await store.sendBudgetWhatsApp('a')
    expect(store.budgets[0].status).toBe('APPROVED')
  })
})
