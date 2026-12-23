import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const api = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/api', () => ({ default: api }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({}) }))
vi.mock('@/api/clinics', () => ({ createClinic: vi.fn(), updateClinic: vi.fn(), uploadClinicLogo: vi.fn() }))
vi.mock('@/api/storage', () => ({ getStorageSummary: vi.fn(), getStorageDetails: vi.fn() }))
import { useClinicStore } from '@/stores/clinic'

beforeEach(() => { setActivePinia(createPinia()) })

it('pedidos simultâneos da situação da assinatura viram uma só chamada, e o seguinte busca de novo', async () => {
  let release
  api.get.mockReturnValueOnce(new Promise((resolve) => { release = resolve }))
  const store = useClinicStore()
  const requests = [store.getSubscriptionStatus(), store.getSubscriptionStatus(), store.getSubscriptionStatus()]
  expect(api.get).toHaveBeenCalledTimes(1)
  release({ data: {} })
  await Promise.all(requests)
  api.get.mockResolvedValueOnce({ data: {} })
  await store.getSubscriptionStatus()
  expect(api.get).toHaveBeenCalledTimes(2)
})
