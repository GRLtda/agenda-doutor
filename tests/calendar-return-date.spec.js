// Agendar retorno a partir do fim do atendimento: abre no dia sugerido e grava o tipo Retorno.
import { expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ create: vi.fn().mockResolvedValue({ success: true }) }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ query: {} }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { _id: 'd1', role: 'owner' } }) }))
vi.mock('@/stores/patients', () => ({ usePatientsStore: () => ({ allPatients: [{ _id: 'p1', name: 'Ana' }], searchResults: [], fetchAllPatients: vi.fn() }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: { staff: [], workingHours: [] }, fetchClinic: vi.fn(), fetchUnits: vi.fn() }) }))
vi.mock('@/stores/appointments', () => ({ useAppointmentsStore: () => ({ isLoading: false, createAppointment: mocks.create, checkConflict: vi.fn().mockResolvedValue({ success: true, conflict: false }) }) }))
vi.mock('@/api/units', () => ({ listUnits: vi.fn().mockResolvedValue({ data: { units: [] } }), formatUnitAddress: () => '' }))
vi.mock('@/api/appointments', () => ({ checkConflict: vi.fn().mockResolvedValue({ data: { data: { hasConflict: false } } }) }))
import { checkConflict } from '@/api/appointments'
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

it('profissional ocupado: avisa, só marca depois de confirmar e trocar o horário pede de novo', async () => {
  mocks.create.mockClear()
  checkConflict.mockResolvedValue({ data: { conflict: true, reason: 'doctor_busy', message: 'O profissional já tem um atendimento nesse horário.' } })
  const wrapper = shallowMount(CreateAppointmentModal, { props: { initialData: { patient: 'p1', doctor: 'd1', _mode: 'reschedule', date: new Date(2027, 0, 22) } }, global: { directives: { autoAnimate: {} }, stubs: { StepDrawer: { template: '<div><slot /></div>' }, PatientPanel: false, AppButton: false } } })
  await flushPromises()
  const state = wrapper.vm.$.setupState
  const choose = async (startTime, endTime) => {
    state.appointmentData.startTime = startTime
    await flushPromises() // o início recalcula o fim
    state.appointmentData.endTime = endTime
    await vi.waitFor(() => expect(wrapper.text()).toContain('já tem um paciente nesse horário'), { timeout: 2000 })
  }
  state.currentStep = 2
  await choose('10:00', '10:30')
  expect(state.appointmentData.startTime).toBe('10:00') // não pula sozinho para outro horário

  await state.handleSubmit()
  expect(mocks.create).not.toHaveBeenCalled()

  await wrapper.get('.overlap-button').trigger('click')
  expect(wrapper.text()).toContain('Encaixe confirmado')
  await state.handleSubmit()
  expect(mocks.create.mock.calls[0][0]).toMatchObject({ patient: 'p1', allowDoctorOverlap: true })

  await choose('11:00', '11:30')
  expect(wrapper.text()).not.toContain('Encaixe confirmado')
  expect(wrapper.find('.overlap-button').exists()).toBe(true)

  // Ocupado só na hora de salvar: volta ao aviso em vez de travar.
  await wrapper.get('.overlap-button').trigger('click')
  mocks.create.mockResolvedValueOnce({ success: false, error: { response: { status: 409, data: { error: { code: 'APPOINTMENT_DOCTOR_CONFLICT', message: 'x' } } } } })
  await state.handleSubmit()
  expect(wrapper.find('.overlap-button').exists()).toBe(true)
})
