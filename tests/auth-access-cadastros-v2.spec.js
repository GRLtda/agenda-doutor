// Painel, histórico, armazenamento e aulas na v2: a camada de API tira o envelope.
import { beforeEach, expect, it, vi } from 'vitest'
import { getDashboardSummary } from '@/api/summary'
import { getAuditLogs } from '@/api/audit'
import { getStorageSummary, getStorageDetails } from '@/api/storage'
import { getTutorialCatalog } from '@/api/tutorials'

const client = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/api/index', () => ({ default: client }))

const ok = (data) => ({ data: { success: true, data } })
beforeEach(() => vi.clearAllMocks())

it('entrega o mesmo formato que as telas já liam', async () => {
  client.get
    .mockResolvedValueOnce(ok({ stats: { totalPatients: 2 } }))
    .mockResolvedValueOnce(ok({ logs: [1], displayOptions: {}, pagination: { page: 1, pages: 1, total: 1, limit: 20 } }))
    .mockResolvedValueOnce(ok({ summary: { plan: 'basic' } }))
    .mockResolvedValueOnce(ok({ categories: [] }))
    .mockResolvedValueOnce(ok({ lessons: [] }))

  expect((await getDashboardSummary()).data.stats.totalPatients).toBe(2)
  expect((await getAuditLogs({ page: 1 })).data).toEqual({ data: [1], displayOptions: {}, page: 1, pages: 1, total: 1, limit: 20 })
  expect((await getStorageSummary()).data.plan).toBe('basic')
  expect((await getStorageDetails()).data).toEqual([])
  expect(await getTutorialCatalog()).toEqual({ lessons: [] })
  expect(client.get.mock.calls.map(([url]) => url)).toEqual(['/v2/summary', '/v2/audit', '/v2/storage/summary', '/v2/storage/details', '/v2/tutorials'])
})
