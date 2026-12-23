import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import Answer from '@/views/public/AnswerAnamnesisView.vue'

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), token: '' }))
vi.mock('@/api/index', () => ({ default: mocks }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { token: mocks.token } }) }))
vi.mock('vue-toastification', () => ({ useToast: () => ({ error: vi.fn(), success: vi.fn() }) }))
vi.mock('canvas-confetti', () => ({ default: vi.fn() }))

const token = 'AbCd-12_3456'
const url = '/v2/anamneses/public/' + token
const valid = { data: { data: { form: { template: { name: 'Ficha teste', questions: [
  { qId: 'q1', title: 'Teste', questionType: 'text' },
] } } } } }
beforeEach(() => {
  vi.resetAllMocks()
  mocks.token = token
})
async function open() {
  const wrapper = mount(Answer, { global: { plugins: [createPinia()] } })
  await flushPromises()
  return wrapper
}
it.each(['', '*', '**'])('preserva o código ao abrir e enviar com sufixo "%s"', async suffix => {
  mocks.token += suffix
  mocks.get.mockResolvedValue(valid)
  mocks.put.mockRejectedValue({ response: { status: 410 } })
  const view = await open()
  expect(mocks.get).toHaveBeenCalledWith(url, { skipAuth: true })
  await view.get('input').setValue('Teste')
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(mocks.put).toHaveBeenCalledWith(url, expect.anything(), { skipAuth: true })
  expect(view.text()).toContain('Este link expirou')
})
it.each([[404, 'Não encontramos este formulário'], [409, 'já respondeu este formulário'], [410, 'Este link expirou']])('distingue a resposta %s', async (status, text) => {
  mocks.get.mockRejectedValue({ response: { status } })
  const view = await open()
  expect(view.text()).toContain(text)
  expect(view.find('button').exists()).toBe(false)
})
it.each([undefined, 429, 503])('permite nova tentativa após falha %s', async status => {
  mocks.get.mockRejectedValueOnce({ response: status && { status } }).mockResolvedValueOnce(valid)
  const view = await open()
  expect(view.text()).not.toMatch(/expir/i)
  await view.get('button').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Ficha teste')
})
it('não anuncia expiração se faltar o modelo', async () => {
  mocks.get.mockResolvedValue({ data: { data: { form: { template: null } } } })
  expect((await open()).text()).toContain('Formulário indisponível')
})
