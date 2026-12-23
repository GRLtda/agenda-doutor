// Bloqueios de agenda na v2: envelope, páginas e conflitos dentro do erro.
import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useScheduleBlocksStore } from '@/stores/scheduleBlocks'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/index', () => ({ default: client }))

const ok = (data) => ({ data: { success: true, data } })
beforeEach(() => { vi.clearAllMocks(); setActivePinia(createPinia()) })

it('lê todas as páginas do período', async () => {
  client.get
    .mockResolvedValueOnce(ok({ scheduleBlocks: [{ _id: '1' }], pagination: { pages: 2 } }))
    .mockResolvedValueOnce(ok({ scheduleBlocks: [{ _id: '2' }], pagination: { pages: 2 } }))
  const store = useScheduleBlocksStore()
  expect((await store.fetchBlocksByDate('2030-03-01', '2030-03-07')).success).toBe(true)
  expect(store.blocks.map((b) => b._id)).toEqual(['1', '2'])
  expect(client.get).toHaveBeenLastCalledWith('/v2/schedule-blocks', { params: { startDate: '2030-03-01', endDate: '2030-03-07', doctor: undefined, page: 2 } })
})

it('entrega o resumo de conflitos e usa PATCH na edição', async () => {
  client.post.mockResolvedValue(ok({ conflictSummary: { conflicts: [{ appointmentId: 'a' }] } }))
  client.patch.mockResolvedValue(ok({ scheduleBlock: { _id: '1' }, conflictSummary: { conflictingAppointmentsCount: 0 } }))
  const store = useScheduleBlocksStore()
  expect((await store.previewBlockConflicts({})).data.conflictSummary.conflicts).toHaveLength(1)
  expect((await store.updateBlock('1', { title: 'x' })).data.conflictSummary.conflictingAppointmentsCount).toBe(0)
  expect(client.patch).toHaveBeenCalledWith('/v2/schedule-blocks/1', { title: 'x' })
})
