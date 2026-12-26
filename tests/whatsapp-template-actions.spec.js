import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import TemplateEditor from '@/components/pages/marketing/TemplateEditor.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'

const mocks = vi.hoisted(() => ({ store: null, access: vi.fn(), toast: { error: vi.fn() } }))
vi.mock('@/api/crm', () => ({ getAppointmentConfirmationAccess: () => mocks.access() }))
vi.mock('@/stores/crmTemplates', () => ({ useCrmTemplatesStore: () => mocks.store }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: {} }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: { _id: 'preview-clinic', name: 'Clínica de teste' } }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => mocks.toast }))
let wrapper
const fixture = (button) => ({ name: 'Lembrete de amanhã', content: 'Olá, confirme sua consulta.',
  interactive: { enabled: true, type: 'buttons', buttons: [button] } })
async function open(button) {
  mocks.store.getTemplateById.mockResolvedValue({ success: true, data: fixture(button) })
  wrapper = mount(TemplateEditor, { props: { templateId: 'template' }, attachTo: document.body })
  await flushPromises()
}
async function save() {
  await wrapper.findAll('button').find(b => b.text().includes('Salvar modelo')).trigger('click')
  await flushPromises()
  return mocks.store.updateTemplate.mock.calls[0][1]
}
beforeEach(() => {
  mocks.access.mockResolvedValue({ data: { enabled: true } })
  mocks.store = reactive({ isLoading: false, availableVariables: [], fetchVariables: vi.fn(),
    getTemplateById: vi.fn(), updateTemplate: vi.fn().mockResolvedValue({ success: true }), createTemplate: vi.fn() })
})
afterEach(() => { wrapper?.unmount(); document.body.innerHTML = ''; vi.clearAllMocks() })

it('permite escolher Confirmar consulta, preenche o texto e salva a ação no botão', async () => {
  await open({ type: 'reply', displayText: '', id: '' })
  wrapper.findComponent(StyledSelect).vm.$emit('update:modelValue', 'confirm_appointment')
  await flushPromises()
  expect(wrapper.get('input[aria-label="Texto do botão 1"]').element.value).toBe('Confirmar consulta')
  expect(wrapper.find('input[aria-label="ID interno do botão 1"]').exists()).toBe(false)
  expect(wrapper.text()).toContain('Envios de teste não alteram atendimentos')
  const payload = await save()
  expect(payload.interactive.buttons[0]).toMatchObject({ type: 'reply', action: 'confirm_appointment', displayText: 'Confirmar consulta' })
  expect(wrapper.emitted('save')).toHaveLength(1)
})

it('mantém a ação ao reabrir e preserva o texto personalizado', async () => {
  await open({ type: 'reply', displayText: 'Vou comparecer', action: 'confirm_appointment' })
  expect(wrapper.findComponent(StyledSelect).props('modelValue')).toBe('confirm_appointment')
  expect((await save()).interactive.buttons[0]).toMatchObject({ action: 'confirm_appointment', displayText: 'Vou comparecer' })
})

it('modelos antigos continuam como resposta comum e link não carrega ação clínica', async () => {
  await open({ type: 'reply', displayText: 'Mais informações', id: 'info' })
  expect(wrapper.findComponent(StyledSelect).props('modelValue')).toBe('none')
  expect((await save()).interactive.buttons[0]).toMatchObject({ action: 'none', id: 'info' })
  mocks.store.updateTemplate.mockClear()
  wrapper.findComponent(StyledSelect).vm.$emit('update:modelValue', 'confirm_appointment')
  await wrapper.get('.button-type-control input[value="url"]').setValue()
  await wrapper.get('input[aria-label="URL do botão 1"]').setValue('https://example.test')
  expect((await save()).interactive.buttons[0]).toMatchObject({ type: 'url', action: 'none' })
})

it('oculta a ação fora do piloto ou quando a consulta de acesso falha, mantendo respostas comuns', async () => {
  mocks.access.mockResolvedValue({ data: { enabled: false } })
  await open({ type: 'reply', displayText: 'Informações', id: 'info' })
  expect(wrapper.findComponent(StyledSelect).exists()).toBe(false)
  expect((await save()).interactive.buttons[0]).toMatchObject({ action: 'none', id: 'info' })
  wrapper.unmount()
  mocks.access.mockRejectedValue(new Error('unavailable'))
  await open({ type: 'reply', displayText: 'Informações', id: 'info' })
  expect(wrapper.findComponent(StyledSelect).exists()).toBe(false)
})

it('insere o campo no cursor, mostra o exemplo na conversa e não salva sem nome', async () => {
  mocks.store.availableVariables = [{ variable: '{primeiro_nome}', description: 'Primeiro nome do paciente.' }]
  await open({ type: 'reply', displayText: 'Quero', id: 'q' })
  const text = wrapper.get('textarea')
  await text.setValue('Oi, !')
  text.element.setSelectionRange(4, 4)
  await wrapper.get('.variable').trigger('click')
  await flushPromises()
  expect(text.element.value).toBe('Oi, {primeiro_nome}!')
  expect(wrapper.text()).toContain('20 caracteres')
  expect(wrapper.get('.phone-chat .bubble').text()).toContain('Oi, Marina!')
  expect(wrapper.get('.phone-chat .bubble').text()).toContain('Quero')
  await wrapper.get('input[placeholder="Ex: Confirmação de consulta"]').setValue('')
  await wrapper.findAll('button').find(b => b.text().includes('Salvar modelo')).trigger('click')
  expect(mocks.store.updateTemplate).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Escreva um nome.')
  await wrapper.findAll('button').find(b => b.text() === 'Cancelar').trigger('click')
  expect(wrapper.emitted('close')).toHaveLength(1)
})
