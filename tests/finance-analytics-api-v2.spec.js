import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const http = { get: vi.fn() }
vi.mock('@/api', () => ({ default: http }))

const { useFinanceStore } = await import('@/stores/finance')

describe('indicadores do financeiro na v2', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('lê o envelope e, na falha, mostra o motivo sem manter números antigos', async () => {
    const store = useFinanceStore()
    http.get.mockResolvedValueOnce({ data: { data: { revenueSummary: { totalRevenue: 200 } } } })
    await store.fetchDashboardData('custom', '2030-01-01', '2030-01-31')
    expect(http.get).toHaveBeenLastCalledWith('/v2/financeiro/analise', expect.anything())
    expect(store.revenueSummary.totalRevenue).toBe(200)

    http.get.mockRejectedValueOnce({ response: { status: 400, data: { error: { message: 'Escolha um período de até 5 anos.' } } } })
    await store.fetchDashboardData('custom', '2000-01-01', '2030-01-31')
    expect(store.error).toBe('Escolha um período de até 5 anos.')
    expect(store.revenueSummary.totalRevenue).toBe(0)
  })

  it('os rankings vêm da mesma resposta, sem outra consulta', async () => {
    const store = useFinanceStore()
    http.get.mockResolvedValueOnce({ data: { data: {
      topClients: [{ _id: 'a', proceduresCount: 2 }],
      revenueByProcedure: [{ _id: 'Toxina', totalRevenue: 900, count: 1 }, { _id: 'Limpeza', totalRevenue: 300, count: 4 }],
    } } })
    await store.fetchDashboardData('custom', '2030-01-01', '2030-01-31')
    expect(http.get).toHaveBeenCalledOnce()
    expect(store.topClients).toHaveLength(1)
    expect(store.topProcedures.map((item) => item._id)).toEqual(['Limpeza', 'Toxina'])

    http.get.mockRejectedValueOnce(new Error('rede'))
    await store.fetchDashboardData('custom', '2030-01-01', '2030-01-31')
    expect(store.topProcedures).toEqual([])
    expect(store.error).not.toBe('')
  })
})
