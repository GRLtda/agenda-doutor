// Atendimento marcado para outro dia pede confirmação; sem cobrança, finaliza na primeira etapa. docs/atendimento.md
import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { isFutureDay, useEarlyStart } from '@/composables/useEarlyStart'
import EarlyStartDialog from '@/components/pages/atendimentos/EarlyStartDialog.vue'

vi.mock('@/composables/useMoneyMask', () => ({ useMoneyMask: () => ({ maskMoney: (value, format) => format(value), canSeeValues: () => true }) }))
import CheckoutModal from '@/components/modals/CheckoutModal.vue'

const DAY = 86400000
let wrapper
afterEach(() => { wrapper?.unmount(); document.body.innerHTML = '' })

it('só o dia conta: mais tarde hoje não é antecipado, amanhã é', () => {
  const now = new Date(2026, 11, 23, 9)
  expect(isFutureDay(new Date(2026, 11, 23, 23, 30), now)).toBe(false)
  expect(isFutureDay(new Date(2026, 11, 22, 10), now)).toBe(false)
  expect(isFutureDay(new Date(2026, 11, 24, 0, 5), now)).toBe(true)
  expect(isFutureDay(undefined, now)).toBe(false)
  expect(isFutureDay('sem data', now)).toBe(false)
})

it('hoje segue direto; outro dia espera a resposta da pessoa', async () => {
  const early = useEarlyStart()
  expect(await early.confirmEarly({ startTime: new Date() })).toBe(true)

  wrapper = mount(EarlyStartDialog, { props: { early }, attachTo: document.body })
  const click = async (label) => {
    [...document.querySelectorAll('.confirm-panel button')].find((button) => button.textContent.trim() === label).click()
    await flushPromises()
  }
  const target = { startTime: new Date(Date.now() + 8 * DAY), patient: { name: 'Bia Rocha' } }

  const refused = early.confirmEarly(target)
  await flushPromises()
  expect(document.querySelector('.confirm-panel').textContent).toContain('Bia Rocha está marcado para')
  await click('Voltar')
  expect(await refused).toBe(false)

  const accepted = early.confirmEarly(target)
  await flushPromises()
  await click('Atender agora')
  expect(await accepted).toBe(true)
})

const checkout = (procedures) => mount(CheckoutModal, {
  props: { procedures, patientId: 'p', appointmentId: 'a', patientName: 'Bia', appointmentDate: '23/12/2026', appointmentTime: '10:00' },
  global: { stubs: { StepDrawer: { name: 'StepDrawer', props: ['steps', 'step'], template: '<div><slot name="aside" /><slot /></div>' }, StyledSelect: true, CurrencyInput: true } },
})

it('sem cobrança tem uma etapa só e mantém o retorno recomendado', async () => {
  wrapper = checkout([])
  const drawer = wrapper.findComponent({ name: 'StepDrawer' })
  expect(drawer.props('steps')).toHaveLength(1)
  expect(wrapper.text()).toContain('Retorno recomendado')
  drawer.vm.$emit('finish')
  await flushPromises()
  const [payload] = wrapper.emitted('confirm')[0]
  expect(payload.paymentPlan).toMatchObject({ mode: 'PAID_NOW', paymentsNow: [], installments: [] })
})

it('com valor a cobrar continuam as três etapas', () => {
  wrapper = checkout([{ _id: 'x', name: 'Toxina', quantity: 1, value: 900, finalValue: 900, unitPrice: 900 }])
  expect(wrapper.findComponent({ name: 'StepDrawer' }).props('steps')).toHaveLength(3)
})
