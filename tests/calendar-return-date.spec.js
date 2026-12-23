// Agendar retorno a partir do fim do atendimento: abre no dia sugerido e grava o tipo Retorno.
import { expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ create: vi.fn().mockResolvedValue({ success: true }) }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ query: {} }) }))
vi.mock('vue-toastification', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { _id: 'd1', role: 'owner' } }) }))
vi.mock('@/stores/patients', () => ({ usePatientsStore: () => ({ allPatients: [{ _id: 'p1', name: 'Ana' }], searchResults: [], fetchAllPatients: vi.fn() }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: { staff: [], workingHours: [] }, fetchClinic: vi.fn(), fetchUnits: vi.fn() }) }))
vi.mock('@/stores/appointments', () => ({ useAppointmentsStore: () => ({ isLoading: false, createAppointment: mocks.create, checkConflict: vi.fn().mockResolvedValue({ success: true, conflict: false }) }) }))
vi.mock('@/api/units', () => ({ listUnits: vi.fn().mockResolvedValue({ data: { units: [] } }), formatUnitAddress: () => '' }))
vi.mock('@/api/appointments', () => ({ checkConflict: vi.fn().mockResolvedValue({ data: { data: { hasConflict: false } } }) }))
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'

it('usa a data recomendada e o tipo Retorno', async () => {
  const date = new Date(2027, 0, 22)
  const wrapper = shallowMount(CreateAppointmentModal, { props: { initialData: { patient: 'p1', doctor: 'd1', _mode: 'reschedule', date } }, global: { directives: { autoAnimate: {} } } })
  await flushPromises()
  const data = wrapper.vm.$.setupState.appointmentData
  expect(data.date.toDateString()).toBe(date.toDateString())
  expect(data.type).toBe('Retorno')
  Object.assign(data, { startTime: '10:00', endTime: '10:30' })
  await wrapper.vm.$.setupState.handleSubmit()

  expect(mocks.create).toHaveBeenCalledOnce()
  expect(mocks.create.mock.calls[0][0]).toMatchObject({ type: 'Retorno', isReturn: true })
})
