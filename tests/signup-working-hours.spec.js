// Etapa de horários do onboarding (StepWorkingHours.vue): atalhos, validação e erros.
import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ update: null }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ updateClinicDetails: (...a) => mocks.update(...a) }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { clinic: {} } }) }))
const { default: StepWorkingHours } = await import('@/components/pages/onboarding/steps/StepWorkingHours.vue')

const mountStep = () => mount(StepWorkingHours, { global: { stubs: { WorkingHoursFields: true } } })

beforeEach(() => { mocks.update = vi.fn().mockResolvedValue({ success: true }) })

it('padrão Seg a Sex 09h–18h: 5 dias e 45h; atalho de todos os dias muda o resumo', async () => {
  const wrapper = mountStep()
  expect(wrapper.find('.summary').text()).toContain('5 / 7')
  expect(wrapper.find('.summary').text()).toContain('45,0h')
  await wrapper.findAll('.chip')[2].trigger('click')
  expect(wrapper.find('.summary').text()).toContain('7 / 7')
  expect(wrapper.find('.summary').text()).toContain('84,0h')
})

it('salva só os dias abertos e avança', async () => {
  const wrapper = mountStep()
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(mocks.update.mock.calls[0][0].workingHours).toHaveLength(5)
  expect(wrapper.emitted('success')).toHaveLength(1)
})

it('falha de conexão e erro de servidor mostram aviso e mantêm os horários', async () => {
  const wrapper = mountStep()
  mocks.update.mockResolvedValue({ success: false, error: {} })
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(wrapper.find('.ob-notice').text()).toContain('Sem conexão com a internet')
  mocks.update.mockResolvedValue({ success: false, error: { response: { status: 500, data: {} } } })
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(wrapper.find('.ob-notice').text()).toContain('Não foi possível salvar os horários')
  expect(wrapper.emitted('success')).toBeUndefined()
})

it('voltar emite back', async () => {
  const wrapper = mountStep()
  await wrapper.findAll('.ob-ghost').at(-1).trigger('click')
  expect(wrapper.emitted('back')).toHaveLength(1)
})
