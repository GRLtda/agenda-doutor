import { afterEach, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import VerificationCodeInput from '@/components/global/VerificationCodeInput.vue'

const wrappers = []
function create(props = {}) {
  const Host = defineComponent({
    components: { VerificationCodeInput }, data: () => ({ value: props.modelValue || '' }),
    template: '<VerificationCodeInput v-model="value" v-bind="options" />',
    computed: { options: () => props },
  })
  const w = mount(Host, { attachTo: document.body, global: { directives: { 'phone-mask': () => {}, 'cpf-mask': () => {}, 'cnpj-mask': () => {}, 'cep-mask': () => {} } } })
  wrappers.push(w)
  return w
}
afterEach(() => wrappers.splice(0).forEach(w => w.unmount()))
const values = w => w.findAll('input').map(f => f.element.value)

it('seis casas, teclado numérico, preenchimento automático e rótulos acessíveis', () => {
  const w = create()
  expect(w.findAll('input')).toHaveLength(6)
  expect(w.find('input').attributes('autocomplete')).toBe('one-time-code')
  w.findAll('input').forEach((f, index) => {
    expect(f.attributes('inputmode')).toBe('numeric')
    expect(f.attributes('aria-label')).toContain(`dígito ${index + 1} de 6`)
  })
})
it('digitação aceita apenas números, avança e seleciona a próxima casa', async () => {
  const w = create()
  await w.findAll('input')[0].setValue('1')
  expect(document.activeElement).toBe(w.findAll('input')[1].element)
  await w.findAll('input')[1].setValue('x')
  expect(values(w)).toEqual(['1', '', '', '', '', ''])
  await w.findAll('input')[1].setValue('2')
  expect(w.vm.value).toBe('12')
  expect(document.activeElement).toBe(w.findAll('input')[2].element)
})
it('colar código com espaços ou traços distribui os seis números', async () => {
  const w = create()
  await w.findAll('input')[0].trigger('paste', { clipboardData: { getData: () => '123-456 abc' } })
  expect(values(w)).toEqual(['1', '2', '3', '4', '5', '6'])
  expect(w.vm.value).toBe('123456')
  expect(document.activeElement).toBe(w.findAll('input')[5].element)
})
it('autofill com código inteiro e excesso de caracteres mantém só seis dígitos', async () => {
  const w = create()
  await w.findAll('input')[0].setValue('987654321')
  expect(w.vm.value).toBe('987654')
  expect(values(w)).toEqual(['9', '8', '7', '6', '5', '4'])
})
it('setas não provocam novo avanço ao perder foco; backspace preserva casas vazias', async () => {
  const w = create()
  await w.find('input').setValue('123456')
  await w.findAll('input')[5].trigger('keydown', { key: 'ArrowLeft' })
  expect(document.activeElement).toBe(w.findAll('input')[4].element)
  await w.findAll('input')[4].trigger('keydown', { key: 'Backspace' })
  expect(values(w)).toEqual(['1', '2', '3', '4', '', '6'])
  await w.findAll('input')[4].trigger('keydown', { key: 'Backspace' })
  expect(values(w)).toEqual(['1', '2', '3', '', '', '6'])
  expect(document.activeElement).toBe(w.findAll('input')[3].element)
  await w.findAll('input')[3].setValue('4')
  await w.findAll('input')[4].setValue('5')
  expect(w.vm.value).toBe('123456')
})
it('erros são descritos nos campos e desabilitado impede edição', async () => {
  const w = create({ error: 'Confira o código recebido.', disabled: true })
  const error = w.find('[role=alert]')
  expect(error.text()).toBe('Confira o código recebido.')
  w.findAll('input').forEach(f => {
    expect(f.attributes('disabled')).toBeDefined()
    expect(f.attributes('aria-invalid')).toBe('true')
    expect(f.attributes('aria-describedby')).toBe(error.attributes('id'))
  })
  await w.find('input').trigger('paste', { clipboardData: { getData: () => '123456' } })
  expect(w.vm.value).toBe('')
})
