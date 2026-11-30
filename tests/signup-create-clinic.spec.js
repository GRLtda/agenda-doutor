// Etapa 1 (StepCreateClinic.vue): erros por campo, aviso geral e foto sem /me duplicado.
import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({ create: null, update: null, upload: null, fetchUser: null, user: null }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ createClinic: (...a) => mocks.create(...a), updateClinicDetails: (...a) => mocks.update(...a), uploadLogo: (...a) => mocks.upload(...a) }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: mocks.user, fetchUser: (...a) => mocks.fetchUser(...a) }) }))
vi.mock('@/api/external', () => ({ fetchAddressByCEP: async () => null }))
const { default: StepCreateClinic } = await import('@/components/pages/onboarding/steps/StepCreateClinic.vue')

const FormInput = {
  props: ['modelValue', 'error', 'label'],
  emits: ['update:modelValue'],
  template: '<label><span>{{ label }}</span><input :class="{ \'has-error\': error }" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" /><small v-if="error" class="err">{{ error }}</small></label>',
}
const mountStep = () => mount(StepCreateClinic, { global: { stubs: { FormInput } } })
async function fill(wrapper) {
  const inputs = wrapper.findAll('input:not([type=file])')
  const values = ['Clínica Teste', 'Ana', '', '01001-000', 'Rua A', '10', 'Centro', 'São Paulo', 'SP']
  for (const [i, v] of values.entries()) await inputs[i].setValue(v)
}

beforeEach(() => {
  mocks.user = { clinic: null }
  mocks.create = vi.fn().mockResolvedValue({ success: true })
  mocks.update = vi.fn().mockResolvedValue({ success: true })
  mocks.upload = vi.fn().mockResolvedValue({ success: true })
  mocks.fetchUser = vi.fn().mockResolvedValue({})
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
  globalThis.URL.revokeObjectURL = vi.fn()
})

it('erro de campo da API aparece no campo, sem aviso geral', async () => {
  mocks.create.mockResolvedValue({ success: false, error: { response: { status: 409, data: { code: 'CLINIC_DUPLICATE', message: 'Duplicado.', action: 'fix_fields', fields: { cnpj: 'CNPJ já cadastrado.' } } } } })
  const wrapper = mountStep()
  await fill(wrapper)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(wrapper.text()).toContain('CNPJ já cadastrado.')
  expect(wrapper.find('.ob-notice').exists()).toBe(false)
  expect(wrapper.emitted('success')).toBeUndefined()
})

it('falha geral mostra aviso com tentar de novo, que reenvia', async () => {
  mocks.create.mockResolvedValueOnce({ success: false, error: { response: { status: 503, data: { code: 'CLINIC_SETUP_FAILED', message: 'Tente novamente para retomar com segurança.', action: 'retry' } } } })
  const wrapper = mountStep()
  await fill(wrapper)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(wrapper.find('.ob-notice').text()).toContain('Tente novamente para retomar')
  await wrapper.findAll('.ob-notice-btn').find((b) => b.text().includes('Tentar novamente')).trigger('click')
  await flushPromises()
  expect(mocks.create).toHaveBeenCalledTimes(2)
  expect(wrapper.emitted('success')).toHaveLength(1)
})

it('com foto: cria sem recarregar o /me e recarrega só no envio da foto', async () => {
  const wrapper = mountStep()
  await fill(wrapper)
  const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'f.png', { type: 'image/png' })
  const input = wrapper.find('input[type=file]')
  Object.defineProperty(input.element, 'files', { value: [file] })
  await input.trigger('change')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(mocks.create.mock.calls[0][1]).toEqual({ refresh: false })
  expect(mocks.upload).toHaveBeenCalledTimes(1)
  expect(mocks.upload.mock.calls[0][1]).toBeUndefined()
  expect(wrapper.emitted('success')).toHaveLength(1)
})

it('foto recusada pela API: clínica salva, mensagem na foto e continuar sem foto', async () => {
  mocks.upload.mockResolvedValue({ success: false, error: { response: { status: 400, data: { code: 'LOGO_INVALID_IMAGE', message: 'Não conseguimos ler essa imagem.', action: 'fix_fields' } } } })
  const wrapper = mountStep()
  await fill(wrapper)
  const input = wrapper.find('input[type=file]')
  Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'f.png', { type: 'image/png' })] })
  await input.trigger('change')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(wrapper.text()).toContain('Não conseguimos ler essa imagem.')
  expect(mocks.fetchUser).toHaveBeenCalledTimes(1) // sincroniza que a clínica existe
  await wrapper.findAll('button').find((b) => b.text().includes('Continuar sem foto')).trigger('click')
  expect(wrapper.emitted('success')).toHaveLength(1)
  // Reenviar não cria a clínica de novo.
  expect(mocks.create).toHaveBeenCalledTimes(1)
})

it('foto inválida localmente nem chega à API', async () => {
  const wrapper = mountStep()
  const input = wrapper.find('input[type=file]')
  Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'f.gif', { type: 'image/gif' })] })
  await input.trigger('change')
  expect(wrapper.text()).toContain('Esse formato não é aceito')
})
