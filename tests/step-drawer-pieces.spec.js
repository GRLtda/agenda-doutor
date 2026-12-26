// @vitest-environment jsdom
// Peças do conteúdo das gavetas: docs/componentes-compartilhados.md
import { afterEach, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { usePermissionsStore } from '@/stores/permissions'
import ChoiceList from '@/components/global/ChoiceList.vue'
import MoneyLines from '@/components/global/MoneyLines.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import SwitchRow from '@/components/global/SwitchRow.vue'
import CheckoutModal from '@/components/modals/CheckoutModal.vue'
import DiscountMode from '@/components/modals/DiscountMode.vue'

let wrapper
afterEach(() => wrapper?.unmount())
const names = ['Ana', 'Beatriz', 'Caio', 'Débora', 'Elis', 'Fábio']
const options = names.map((label, index) => ({ value: `v${index}`, label, disabled: index === 5 }))
const open = (component, props) => (wrapper = mount(component, { props }))

it('lista: busca sem acento, escolhe e só mostra a busca quando há muitas opções', async () => {
  open(ChoiceList, { options, label: 'Pacientes', modelValue: '' })
  const search = wrapper.find('input:not([type=radio])')
  await search.setValue('debora')
  expect(wrapper.findAll('input[type=radio]')).toHaveLength(1)
  await wrapper.find('input[type=radio]').setValue()
  expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['v3'])
  await wrapper.setProps({ options: options.slice(0, 2) })
  expect(wrapper.find('input:not([type=radio])').exists()).toBe(false)
})

it('lista: vazio, falha com nova tentativa e opção desligada', async () => {
  open(ChoiceList, { options: [], label: 'Pacientes', modelValue: '', empty: 'Nenhum paciente.' })
  expect(wrapper.text()).toContain('Nenhum paciente.')
  await wrapper.setProps({ failure: 'Não carregou.' })
  expect(wrapper.text()).toContain('Não carregou.')
  await wrapper.findAll('button').at(-1).trigger('click')
  expect(wrapper.emitted('retry')).toHaveLength(1)
  await wrapper.setProps({ failure: '', options })
  expect(wrapper.findAll('input[type=radio]')[5].element.disabled).toBe(true)
})

it('resumo esconde o que está vazio; conta marca desconto e total', () => {
  open(SummaryRows, { rows: [{ key: 'a', label: 'Horário', value: '14:00' }, { key: 'b', label: 'Observação', value: '' }] })
  expect(wrapper.text()).toContain('Horário')
  expect(wrapper.text()).not.toContain('Observação')
  wrapper.unmount()
  open(MoneyLines, { rows: [{ key: 'd', label: 'Desconto', value: 'R$ 10', isLess: true }, { key: 't', label: 'Total', value: 'R$ 90', isTotal: true }] })
  expect(wrapper.find('.is-less').text()).toBe('Desconto−R$ 10')
  expect(wrapper.find('.is-total').text()).toBe('TotalR$ 90')
})

it('linha de ligar responde ao toque no nome e respeita desligado', async () => {
  open(SwitchRow, { label: 'Dia inteiro', modelValue: false })
  await wrapper.find('.words').trigger('click')
  expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
  await wrapper.setProps({ disabled: true })
  await wrapper.find('.words').trigger('click')
  expect(wrapper.emitted('update:modelValue')).toHaveLength(1)
})

it('desconto só avisa quando troca de lado', async () => {
  open(DiscountMode, { percent: true })
  const [percent, money] = wrapper.findAll('button')
  await percent.trigger('click')
  expect(wrapper.emitted('change')).toBeUndefined()
  await money.trigger('click')
  expect(wrapper.emitted('change')).toEqual([['brl']])
})

it('finalizar: passar pelos campos sem escrever não muda custo nem valor', async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  usePermissionsStore().applyFromServer({ permissionsVersion: 't', permissions: ['financeiro.valores'], permissionScopes: { 'financeiro.valores': 'all' }, isOwner: false })
  wrapper = mount(CheckoutModal, {
    props: { procedures: [{ _id: 'x', procedureId: 'p', name: 'Toxina', quantity: 1, originalValue: 33.33, finalValue: 33.33 }], patientId: 'p', appointmentId: 'a', patientName: 'Bia', appointmentDate: 'hoje', appointmentTime: '10:00' },
    global: { plugins: [pinia], directives: Object.fromEntries(['phone-mask', 'cpf-mask', 'cnpj-mask', 'cep-mask'].map(name => [name, {}])), stubs: { StepDrawer: { name: 'StepDrawer', template: '<div><slot /></div>' }, StyledSelect: true } },
  })
  const drawer = wrapper.findComponent({ name: 'StepDrawer' })
  await wrapper.find('details input[maxlength="300"]').trigger('blur')
  drawer.vm.$emit('update:step', 2)
  await wrapper.vm.$nextTick()
  await wrapper.findAll('.payment .chips button').at(-1).trigger('click')
  const amount = wrapper.find('#checkout-amount')
  await amount.trigger('focus')
  await amount.trigger('blur')
  await wrapper.find('.payment .app-button').trigger('click')
  drawer.vm.$emit('finish')
  const [payload] = wrapper.emitted('confirm')[0]
  expect(payload.procedureCostAdjustments).toEqual([])
  expect(payload.paymentMethods[0].amount).toBe(33.33 / 2)
  await amount.setValue('12a,5')
  expect(amount.element.value).toBe('12,5')
})
