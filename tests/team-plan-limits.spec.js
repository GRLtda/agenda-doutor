import { expect, it, vi } from 'vitest'

const get = vi.hoisted(() => vi.fn())
vi.mock('@/api/index', () => ({ default: { get } }))
import { getPlanLimits } from '@/api/employees'

it('total de médicos do plano existe mesmo com a API que não o envia', async () => {
  get.mockResolvedValueOnce({ data: { data: { planLimits: { maxDoctors: 10, availableSlots: 9 } } } })
  expect((await getPlanLimits()).includedDoctors).toBe(11)
  get.mockResolvedValueOnce({ data: { data: { planLimits: { maxDoctors: 2, includedDoctors: 3 } } } })
  expect((await getPlanLimits()).includedDoctors).toBe(3)
})
