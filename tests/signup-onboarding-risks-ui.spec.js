// Riscos do onboarding nas telas: CEP fora de ordem, clínica criada com a
// resposta perdida e checkout recusado para quem já assina.
// Documentação: docs/onboarding-visual.md#riscos-do-fluxo
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { describeOnboardingError } from '@/utils/onboardingErrors'

const mocks = vi.hoisted(() => ({ create: null, update: null, upload: null, fetchUser: null, user: null, cep: null }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ createClinic: (...a) => mocks.create(...a), updateClinicDetails: (...a) => mocks.update(...a), uploadLogo: (...a) => mocks.upload(...a) }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.user }))
vi.mock('@/api/external', () => ({ fetchAddressByCEP: (...a) => mocks.cep(...a) }))
const { default: StepCreateClinic } = await import('@/components/pages/onboarding/steps/StepCreateClinic.vue')

const FormInput = {
  props: ['modelValue', 'error', 'label'],
  emits: ['update:modelValue'],
  template: '<label><span>{{ label }}</span><input :class="{ \'has-error\': error }" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" /><small v-if="error" class="err">{{ error }}</small></label>',
}
const mountStep = () => mount(StepCreateClinic, { global: { stubs: { FormInput } } })
const inputs = (wrapper) => wrapper.findAll('input:not([type=file])')
async function fill(wrapper) {
  const values = ['Clínica Teste', 'Ana', '', '01001-000', 'Rua A', '10', 'Centro', 'São Paulo', 'SP']
  for (const [i, v] of values.entries()) await inputs(wrapper)[i].setValue(v)
}
const savedClinic = { _id: 'c1', name: 'Clínica Teste', responsibleName: 'Ana', address: { cep: '01001-000', street: 'Rua A', number: '10', district: 'Centro', city: 'São Paulo', state: 'SP' } }

beforeEach(() => {
  mocks.user = reactive({ user: { clinic: null }, fetchUser: vi.fn(async () => ({})) })
  mocks.create = vi.fn().mockResolvedValue({ success: true })
  mocks.update = vi.fn().mockResolvedValue({ success: true })
  mocks.upload = vi.fn().mockResolvedValue({ success: true })
  mocks.cep = vi.fn(async () => null)
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
  globalThis.URL.revokeObjectURL = vi.fn()
})

describe('CEP', () => {
  it('a resposta de um CEP antigo que chega depois não sobrescreve o endereço', async () => {
    const resolvers = {}
    mocks.cep = vi.fn((cep) => new Promise((resolve) => { resolvers[cep] = resolve }))
    const wrapper = mountStep()
    const cep = inputs(wrapper)[3]
    await cep.setValue('01310-100')
    await cep.setValue('04538-133')
    resolvers['04538133']({ street: 'Av. Faria Lima', neighborhood: 'Itaim', city: 'São Paulo', state: 'SP' })
    await flushPromises()
    resolvers['01310100']({ street: 'Av. Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' })
    await flushPromises()
    expect(inputs(wrapper)[4].element.value).toBe('Av. Faria Lima')
  })

  it('voltando dos horários, o CEP salvo não refaz a busca nem apaga o endereço editado', async () => {
    mocks.user.user.clinic = { ...savedClinic, address: { ...savedClinic.address, street: 'Rua A, fundos' } }
    mocks.cep = vi.fn(async () => ({ street: 'Rua da Busca', neighborhood: 'X', city: 'Y', state: 'Z' }))
    const wrapper = mountStep()
    await flushPromises()
    expect(mocks.cep).not.toHaveBeenCalled()
    expect(inputs(wrapper)[4].element.value).toBe('Rua A, fundos')
  })
})

describe('clínica criada com a resposta perdida', () => {
  it('rede caiu na criação mas a clínica foi salva: confere a conta e segue', async () => {
    mocks.create.mockResolvedValue({ success: false, error: {} })
    mocks.user.fetchUser = vi.fn(async () => { mocks.user.user.clinic = { ...savedClinic } })
    const wrapper = mountStep()
    await fill(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mocks.user.fetchUser).toHaveBeenCalledTimes(1)
    expect(mocks.update).not.toHaveBeenCalled() // nada mudou: não regrava
    expect(wrapper.find('.ob-notice').exists()).toBe(false)
    expect(wrapper.emitted('success')).toHaveLength(1)
  })

  it('reenvio que encontrou a clínica grava só o que mudou e segue', async () => {
    mocks.create.mockResolvedValue({ success: false, error: { response: { status: 400, data: { code: 'CLINIC_ALREADY_EXISTS', message: 'Este usuário já possui uma clínica configurada.' } } } })
    mocks.user.fetchUser = vi.fn(async () => { mocks.user.user.clinic = { ...savedClinic, name: 'Nome Antigo' } })
    const wrapper = mountStep()
    await fill(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mocks.update).toHaveBeenCalledTimes(1)
    expect(mocks.update.mock.calls[0][0].name).toBe('Clínica Teste')
    expect(wrapper.emitted('success')).toHaveLength(1)
  })

  it('sem clínica na conta, mostra o erro de conexão de sempre', async () => {
    mocks.create.mockResolvedValue({ success: false, error: {} })
    const wrapper = mountStep()
    await fill(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.ob-notice').text()).toContain('Sem conexão')
    expect(wrapper.emitted('success')).toBeUndefined()
  })

  it('erro de campo não consulta a conta', async () => {
    mocks.create.mockResolvedValue({ success: false, error: { response: { status: 400, data: { code: 'CLINIC_VALIDATION_ERROR', action: 'fix_fields', fields: { name: 'Nome obrigatório.' } } } } })
    const wrapper = mountStep()
    await fill(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mocks.user.fetchUser).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Nome obrigatório.')
  })

  it('duplo clique em salvar cria uma vez', async () => {
    let finish
    mocks.create = vi.fn(() => new Promise((resolve) => { finish = resolve }))
    const wrapper = mountStep()
    await fill(wrapper)
    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    finish({ success: true })
    await flushPromises()
    expect(mocks.create).toHaveBeenCalledTimes(1)
  })
})

describe('checkout recusado para quem já assina', () => {
  const envelope = (code, action) => ({ response: { status: 409, data: { success: false, error: { code, message: '', details: { action, retryable: false } } } } })

  it('ALREADY_SUBSCRIBED leva ao painel, sem "fale com o suporte"', () => {
    const n = describeOnboardingError('checkout', envelope('ALREADY_SUBSCRIBED', 'panel'))
    expect(n.title).toBe('Sua assinatura já está ativa')
    expect(n.actions).toEqual(['panel'])
  })

  it('SUBSCRIPTION_PAST_DUE oferece trocar o cartão', () => {
    const n = describeOnboardingError('checkout', envelope('SUBSCRIPTION_PAST_DUE', 'update_card'))
    expect(n.title).toBe('Atualize o cartão da assinatura')
    expect(n.actions).toEqual(['update_card', 'support'])
  })
})
