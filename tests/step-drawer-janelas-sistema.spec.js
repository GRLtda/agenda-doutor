// Comportamento das janelas de dinheiro, funil, chat e automações com o conteúdo novo. O que elas enviam está em step-drawer-payloads-sistema.spec.js.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({
  searchPatients: vi.fn(),
  listImportableFacialPlannings: vi.fn(),
  createTemplate: vi.fn(),
  chat: { tags: [], quickReplies: [], can: () => true, loadTags: vi.fn(), loadQuickReplies: vi.fn(), saveTag: vi.fn(), removeTag: vi.fn() },
}))
vi.mock('@/api/patients', () => ({ searchPatients: mocks.searchPatients }))
vi.mock('@/api/facial-plannings', () => ({ listImportableFacialPlannings: mocks.listImportableFacialPlannings, importFacialPlanningToAppointment: vi.fn() }))
vi.mock('@/stores/chat', () => ({ useChatStore: () => mocks.chat }))
vi.mock('@/stores/anamnesis', () => ({ useAnamnesisStore: () => ({ createTemplate: mocks.createTemplate }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))

import ChipChoice from '@/components/global/ChipChoice.vue'
import MoneyField from '@/components/global/MoneyField.vue'
import ChatPatientPicker from '@/features/chat/components/ChatPatientPicker.vue'
import ChatTagsDrawer from '@/features/chat/components/ChatTagsDrawer.vue'
import ChatQuickRepliesDrawer from '@/features/chat/components/ChatQuickRepliesDrawer.vue'
import CreateAnamnesisModal from '@/components/pages/configuracoes/modals/CreateAnamnesisModal.vue'
import AppDateField from '@/components/global/AppDateField.vue'
import ImportFacialPlanningDrawer from '@/components/pages/appointments/ImportFacialPlanningDrawer.vue'

const StepDrawer = { name: 'StepDrawer', props: ['finishDisabled', 'loading', 'error'], template: '<div><slot :step="1" /></div>' }
const open = async (component, props = {}) => {
  const wrapper = mount(component, { props, global: { stubs: { StepDrawer, AppConfirmDialog: true } } })
  await flushPromises()
  return wrapper
}
const button = (wrapper, text) => wrapper.findAll('button').find(item => item.text() === text)

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  Object.assign(mocks.chat, { tags: [], quickReplies: [] })
})

describe('peças', () => {
  it('ChipChoice marca a escolhida, avisa ao tocar de novo nela e respeita a bloqueada', async () => {
    const wrapper = mount(ChipChoice, { props: { label: 'Modelo', modelValue: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B', disabled: true, title: 'Sem consulta' }] } })
    const [first, second] = wrapper.findAll('[role=radio]')
    expect(first.attributes('aria-checked')).toBe('true')
    await first.trigger('click')
    await second.trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([['a']])
    expect(second.attributes('title')).toBe('Sem consulta')
  })

  it('MoneyField liga o nome e o erro ao campo', () => {
    const wrapper = mount(MoneyField, { props: { label: 'Valor', modelValue: 12.5, error: 'Informe o valor.' } })
    const input = wrapper.get('input')
    expect(wrapper.get('label').attributes('for')).toBe(input.attributes('id'))
    expect(input.element.value.replace(/\s/g, ' ')).toBe('R$ 12,50')
    expect(wrapper.get(`#${input.attributes('aria-describedby')}`).text()).toBe('Informe o valor.')
  })
})

describe('buscar paciente no chat e no funil', () => {
  it('escolhido fica sozinho, o erro aparece junto e Trocar reabre a busca', async () => {
    mocks.searchPatients.mockResolvedValue({ data: { data: [{ _id: 'p1', name: 'Bia Rocha', phone: '' }] } })
    const wrapper = mount(ChatPatientPicker, { props: { modelValue: null, initialSearch: 'bia', 'onUpdate:modelValue': value => wrapper.setProps({ modelValue: value }) } })
    await vi.waitFor(() => expect(wrapper.find('input[type=radio]').exists()).toBe(true))
    await wrapper.get('input[type=radio]').setValue()
    expect(wrapper.props('modelValue')).toMatchObject({ id: 'p1', name: 'Bia Rocha' })
    expect(wrapper.find('input').exists()).toBe(false)
    await wrapper.setProps({ fieldError: 'Este paciente não tem celular cadastrado.' })
    expect(wrapper.get('[role=alert]').text()).toContain('não tem celular')
    await button(wrapper, 'Trocar').trigger('click')
    expect(wrapper.props('modelValue')).toBe(null)
    expect(wrapper.text()).toContain('Bia Rocha')
  })
})

describe('listas do chat', () => {
  it.each([[ChatTagsDrawer, 'loadTags', 'Nenhuma tag ainda.'], [ChatQuickRepliesDrawer, 'loadQuickReplies', 'Nenhuma resposta ainda.']])('vazia explica o que criar; falha deixa tentar de novo', async (component, load, empty) => {
    mocks.chat[load].mockResolvedValue()
    expect((await open(component)).text()).toContain(empty)
    mocks.chat[load].mockRejectedValueOnce(new Error('caiu'))
    const wrapper = await open(component)
    await button(wrapper, 'Tentar de novo').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
  })

  it('apagar tag pergunta antes', async () => {
    mocks.chat.tags = [{ id: 't1', name: 'Lead', colorKey: 'blue', contactsCount: 1 }]
    const wrapper = await open(ChatTagsDrawer)
    await wrapper.get('[aria-label="Apagar a tag Lead"]').trigger('click')
    expect(mocks.chat.removeTag).not.toHaveBeenCalled()
    wrapper.findComponent({ name: 'AppConfirmDialog' }).vm.$emit('confirm')
    expect(mocks.chat.removeTag).toHaveBeenCalledWith('t1')
  })
})

it('importar planejamento: falha tenta de novo na própria janela e só libera com um escolhido', async () => {
  mocks.listImportableFacialPlannings.mockRejectedValueOnce(new Error('caiu')).mockResolvedValue({ data: [{ _id: 'fp1', title: 'Terço superior', updatedAt: '2026-12-20T12:00:00Z', points: [{}] }] })
  const wrapper = await open(ImportFacialPlanningDrawer, { patientId: 'p1', appointmentId: 'a1' })
  await button(wrapper, 'Tentar de novo').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('1 ponto')
  expect(wrapper.getComponent(StepDrawer).props('finishDisabled')).toBe(true)
  await wrapper.get('input[type=radio]').setValue()
  expect(wrapper.getComponent(StepDrawer).props('finishDisabled')).toBe(false)
})

describe('modelo de anamnese', () => {
  const template = { name: 'Facial', questions: [{ qId: 'q1', title: 'Fuma?', questionType: 'yes_no', options: [], conditionalQuestions: [{ showWhenAnswerIs: 'true', questions: [{ qId: 'q2', title: 'Quanto?', questionType: 'text' }] }] }] }
  const openTemplate = async data => {
    const wrapper = await open(CreateAnamnesisModal, { templateToDuplicate: data })
    await vi.waitFor(() => expect(wrapper.find('.question').exists()).toBe(true))
    return { wrapper, drawer: wrapper.getComponent(StepDrawer) }
  }

  it('dois toques em salvar criam um modelo só; depois da falha dá para tentar de novo', async () => {
    let fail
    mocks.createTemplate.mockReturnValueOnce(new Promise((_, reject) => { fail = reject })).mockResolvedValue()
    const { wrapper, drawer } = await openTemplate(template)
    drawer.vm.$emit('finish')
    drawer.vm.$emit('finish')
    await flushPromises()
    expect(mocks.createTemplate).toHaveBeenCalledTimes(1)
    expect(drawer.props('loading')).toBe(true)
    fail(new Error('caiu'))
    await flushPromises()
    expect(drawer.props('loading')).toBe(false)
    expect(drawer.props('error')).toBeTruthy()
    drawer.vm.$emit('finish')
    await flushPromises()
    expect(mocks.createTemplate).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('salvar com erro escondido abre o grupo da pergunta', async () => {
    const broken = structuredClone(template)
    broken.questions[0].conditionalQuestions[0].questions[0].title = ''
    const { wrapper, drawer } = await openTemplate(broken)
    expect(wrapper.find('.group').exists()).toBe(false)
    drawer.vm.$emit('finish')
    await flushPromises()
    expect(wrapper.get('.group').text()).toContain('Escreva a pergunta.')
    expect(mocks.createTemplate).not.toHaveBeenCalled()
  })
})

it('AppDateField com min: dia anterior avisa ao sair do campo; sem min nada muda', async () => {
  const wrapper = mount(AppDateField, { props: { label: 'Validade', min: '2027-01-10' } })
  await wrapper.get('input').setValue('09/01/2027')
  await wrapper.get('input').trigger('blur')
  expect(wrapper.get('[role=alert]').text()).toBe('Escolha a partir de 10/01/2027.')
  await wrapper.setProps({ min: '' })
  expect(wrapper.find('[role=alert]').exists()).toBe(false)
})
