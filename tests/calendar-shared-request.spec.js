// A agenda é buscada uma vez por mudança, e uma resposta antiga nunca substitui a nova.
import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), blocks: vi.fn(), createBlock: vi.fn() }))
vi.mock('@/api/appointments', () => ({
  getAppointments: api.list, createAppointment: api.create, updateAppointment: vi.fn(), rescheduleAppointment: vi.fn(),
  getAppointmentById: vi.fn(), deleteAppointment: vi.fn(), getPatientAppointments: vi.fn(),
}))
vi.mock('@/api/schedule-blocks', () => ({
  getScheduleBlocks: api.blocks, createScheduleBlock: api.createBlock, updateScheduleBlock: vi.fn(), deleteScheduleBlock: vi.fn(),
  previewScheduleBlockConflicts: vi.fn(), getScheduleBlockConflicts: vi.fn(),
}))
vi.mock('@/stores/dashboard', () => ({ useDashboardStore: () => ({ fetchDashboardStats: vi.fn() }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ error: vi.fn() }) }))
const { useAppointmentsStore } = await import('@/stores/appointments')
const { useScheduleBlocksStore } = await import('@/stores/scheduleBlocks')

const deferred = () => { let resolve; const promise = new Promise((done) => { resolve = done }); return { promise, resolve } }
beforeEach(() => {
  setActivePinia(createPinia())
  Object.values(api).forEach((mock) => mock.mockReset())
  api.create.mockResolvedValue({})
  api.createBlock.mockResolvedValue({})
})

it('criar um agendamento recarrega a agenda uma vez só', async () => {
  const store = useAppointmentsStore()
  api.list.mockResolvedValue({ data: [] })
  await store.fetchAppointmentsByDate('2030-01-01', '2030-01-07')
  api.list.mockClear()
  const answer = deferred()
  api.list.mockReturnValue(answer.promise)

  await store.createAppointment({})
  // A tela também pede ao salvar e ao fechar.
  const views = [1, 2].map(() => store.fetchAppointmentsByDate('2030-01-01', '2030-01-07'))
  answer.resolve({ data: [{ _id: 'novo' }] })
  await Promise.all(views)
  expect(api.list).toHaveBeenCalledOnce()
  expect(store.appointments).toEqual([{ _id: 'novo' }])
  expect(store.isLoading).toBe(false)
})

it('busca que saiu antes da gravação não serve: a agenda é pedida de novo', async () => {
  const store = useAppointmentsStore()
  const old = deferred()
  api.list.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ data: [{ _id: 'novo' }] })
  const first = store.fetchAppointmentsByDate('2030-01-01', '2030-01-07')
  await store.createAppointment({})
  await vi.waitFor(() => expect(store.appointments).toEqual([{ _id: 'novo' }]))
  old.resolve({ data: [] })
  await first
  expect(api.list).toHaveBeenCalledTimes(2)
  expect(store.appointments).toEqual([{ _id: 'novo' }])
})

it('trocar de semana ignora a resposta atrasada da anterior', async () => {
  const store = useAppointmentsStore()
  const slow = deferred()
  api.list.mockReturnValueOnce(slow.promise).mockResolvedValueOnce({ data: [{ _id: 'semana-2' }] })
  const first = store.fetchAppointmentsByDate('2030-01-01', '2030-01-07')
  await store.fetchAppointmentsByDate('2030-01-08', '2030-01-14')
  slow.resolve({ data: [{ _id: 'semana-1' }] })
  await first
  expect(store.appointments).toEqual([{ _id: 'semana-2' }])
})

it('criar um bloqueio recarrega os bloqueios uma vez só', async () => {
  const store = useScheduleBlocksStore()
  api.blocks.mockResolvedValue([{ _id: 'b1' }])
  const load = () => store.fetchBlocksByDate('2030-01-01', '2030-01-07')
  await load()
  api.blocks.mockClear()
  const saving = store.createBlock({})
  await Promise.resolve()
  await saving
  expect(api.blocks).toHaveBeenCalledOnce()
  await Promise.all([load(), load()])
  expect(api.blocks).toHaveBeenCalledTimes(2)
  expect(store.blocks).toEqual([{ _id: 'b1' }])
})
