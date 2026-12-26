// @vitest-environment jsdom
// Formulários do estoque: motivos aceitos pela API e descrição. docs/estoque.md
import { expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import Amount from '@/components/estoque/AmountField.vue'
import MovAdm from '@/components/estoque/EstoqueFormMovAdm.vue'
import Produto from '@/components/estoque/EstoqueFormProduto.vue'

// Lista de motivos de `baixaAdministrativaSchema` (api-clinic).
const ACCEPTED = ['VENCIMENTO', 'AVARIA', 'AJUSTE_INVENTARIO', 'PERDA']

it('baixa administrativa envia só motivos que a API aceita e mostra a recusa no campo', async () => {
  const wrapper = mount(MovAdm, { props: { modelValue: { produtoId: '', loteId: '', motivo: '', quantidade: null, observacao: '' } } })
  for (const button of wrapper.findAll('.reason')) await button.trigger('click')
  expect(wrapper.emitted('update:modelValue').map(([form]) => form.motivo)).toEqual(ACCEPTED)
  wrapper.vm.setErrors({ motivo: 'Escolha o motivo.' })
  await wrapper.vm.$nextTick()
  expect(wrapper.find('.error').text()).toBe('Escolha o motivo.')
})

it('produto tem descrição', async () => {
  const wrapper = mount(Produto, { props: { modelValue: { nome: 'Toxina', unidadeMedida: 'ML' } } })
  await wrapper.find('textarea').setValue('Guardar gelado')
  expect(wrapper.emitted('update:modelValue').at(-1)[0].descricao).toBe('Guardar gelado')
})

it('baixa recusa quantidade quebrada no campo quando o produto não aceita', async () => {
  const props = { modelValue: { produtoId: 'p1', loteId: 'l1', motivo: 'PERDA', quantidade: 1.5, observacao: '' }, lotes: [{ _id: 'l1', numeroLote: 'L1', saldoAtual: 9 }], produtos: [{ _id: 'p1', nome: 'Seringa', unidadeMedida: 'UNIDADE', aceitaFracao: false }] }
  const wrapper = mount(MovAdm, { props })
  expect(wrapper.vm.validate()).toBe(false)
  await wrapper.vm.$nextTick()
  expect(wrapper.find('.error-message').text()).toBe('"Seringa" não aceita quantidade quebrada. Informe um número inteiro.')
  await wrapper.setProps({ produtos: [{ ...props.produtos[0], aceitaFracao: true }] })
  expect(wrapper.vm.validate()).toBe(true)
})

it('quantidade usa vírgula na tela e continua indo como número', async () => {
  const wrapper = mount(Amount, { props: { modelValue: 2.5 } })
  const input = wrapper.get('input')
  expect(input.element.value).toBe('2,5')
  for (const [typed, sent] of [['0,75', 0.75], ['3.5', 3.5], ['1.500', 1500], ['', null]]) {
    await input.setValue(typed)
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([sent])
  }
})
