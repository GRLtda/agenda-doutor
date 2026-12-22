import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const http = { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }
const toast = { error: vi.fn(), success: vi.fn() }
vi.mock('@/api/index', () => ({ default: http }))
vi.mock('vue-toastification', () => ({ useToast: () => toast }))

const api = await import('@/api/crm')
const { useCrmTemplatesStore } = await import('@/stores/crmTemplates')
const { useCrmLogsStore } = await import('@/stores/crmLogs')

const ok = (data) => ({ data: { success: true, data } })

describe('CRM na v2', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('junta as páginas de modelos e mostra o motivo da recusa', async () => {
    const store = useCrmTemplatesStore()
    http.get
      .mockResolvedValueOnce(ok({ templates: [{ _id: 'a' }], pagination: { pages: 2 } }))
      .mockResolvedValueOnce(ok({ templates: [{ _id: 'b' }], pagination: { pages: 2 } }))
    await store.fetchTemplates()
    expect(store.templates.map((item) => item._id)).toEqual(['a', 'b'])
    expect(http.get).toHaveBeenLastCalledWith('/v2/crm/templates', { params: { page: 2, limit: 100 } })

    http.post.mockRejectedValueOnce({ response: { status: 409, data: { error: { message: 'Um modelo com este nome já existe nesta clínica.' } } } })
    const result = await store.createTemplate({ name: 'x', content: 'y' })
    expect(result.error).toBe('Um modelo com este nome já existe nesta clínica.')
  })

  it('adapta o histórico à paginação da v2', async () => {
    const store = useCrmLogsStore()
    http.get.mockResolvedValueOnce(ok({ logs: [{ _id: 'l' }], pagination: { total: 30, page: 2, limit: 25 } }))
    await store.fetchLogs(2, { status: '' })
    expect(http.get).toHaveBeenLastCalledWith('/v2/crm/logs', { params: { page: 2, limit: 25 } })
    expect(store.pagination).toEqual({ total: 30, page: 2, limit: 25, pages: 2 })
  })

  it('lê o envio de confirmação sem o envelope', async () => {
    http.get.mockResolvedValueOnce(ok({ enabled: true }))
    expect((await api.getAppointmentConfirmationAccess()).data.enabled).toBe(true)
  })
})
