// @vitest-environment jsdom
// Formulários do estoque: motivos aceitos pela API e descrição. docs/estoque.md
import { expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import MovAdm from '@/components/estoque/EstoqueFormMovAdm.vue'
import Produto from '@/components/estoque/EstoqueFormProduto.vue'

// Lista de motivos de `baixaAdministrativaSchema` (api-clinic).
const ACCEPTED = ['VENCIMENTO', 'AVARIA', 'AJUSTE_INVENTARIO', 'PERDA']

it('baixa administrativa envia só motivos que a API aceita e mostra a recusa no campo', async () => {
  const wrapper = mount(MovAdm, { props: { modelValue: { produtoId: '', loteId: '', motivo: '', quantidade: null, observacao: '' } } })
  for (const button of wrapper.findAll('.motivo-btn')) await button.trigger('click')
  expect(wrapper.emitted('update:modelValue').map(([form]) => form.motivo)).toEqual(ACCEPTED)
  wrapper.vm.setErrors({ motivo: 'Escolha o motivo.' })
  await wrapper.vm.$nextTick()
  expect(wrapper.find('.error-msg').text()).toBe('Escolha o motivo.')
})

it('produto tem descrição', async () => {
  const wrapper = mount(Produto, { props: { modelValue: { nome: 'Toxina', unidadeMedida: 'ML' } } })
  await wrapper.find('textarea').setValue('Guardar gelado')
  expect(wrapper.emitted('update:modelValue').at(-1)[0].descricao).toBe('Guardar gelado')
})
