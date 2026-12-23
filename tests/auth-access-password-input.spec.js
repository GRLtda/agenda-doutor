// Sair do campo de senha guarda o valor (inclusive o preenchido pelo navegador) e não quebra a tela.
import { expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PasswordInput from '@/components/global/PasswordInput.vue'

it('ao sair do campo envia o valor digitado', async () => {
  const wrapper = mount(PasswordInput, { props: { modelValue: '' } })
  const input = wrapper.find('input')
  input.element.value = 'preenchida-pelo-navegador'
  await input.trigger('blur')
  expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['preenchida-pelo-navegador'])
})
