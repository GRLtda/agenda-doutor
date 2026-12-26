// Marketing → Mensagens automáticas. Docs: docs/mensagens-automaticas.md
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { usePermissionsStore } from '@/stores/permissions'
import { automaticMessages } from '@/features/marketing/automaticMessages'
import * as api from '@/api/crm'
import MessagesTab from '@/views/pages/marketing/pages/MessagesTab.vue'

const { route, router, toast } = vi.hoisted(() => ({ route: { query: {} }, router: { push: vi.fn(), replace: vi.fn() }, toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
vi.mock('vue-router', async original => ({ ...await original(), useRoute: () => route, useRouter: () => router }))
vi.mock('@/api/crm', () => ({ listMessageSettings: vi.fn(), upsertMessageSetting: vi.fn(), listMessageTemplates: vi.fn(), checkWhatsAppStatus: vi.fn() }))

const template = { _id: 't1', name: 'Consulta Confirmada', content: 'Olá!' }
const types = ['WORKFLOW_AUTOMATION', 'PATIENT_BIRTHDAY', 'APPOINTMENT_3_MINS_BEFORE', 'APPOINTMENT_CONFIRMATION']
const picker = { name: 'MessageTextPicker', props: ['open', 'modelValue'], emits: ['update:open', 'update:modelValue', 'create'], template: '<div v-if="open" class="picker" />' }
async function show(...permissions) {
  usePermissionsStore().applyFromServer({ isOwner: false, permissions })
  const w = mount(MessagesTab, { global: { stubs: { RouterLink: true, MessageTextPicker: picker } } })
  await flushPromises()
  return w
}
const box = w => w.find('input[aria-label="Enviar Consulta marcada"]')

describe('mensagens automáticas', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    route.query = {}
    setActivePinia(createPinia())
    api.listMessageSettings.mockResolvedValue({ data: { availableTypes: types, settings: [{ type: 'APPOINTMENT_CONFIRMATION', isActive: true, template }] } })
    api.listMessageTemplates.mockResolvedValue({ data: [template] })
  })

  it('segue a jornada, esconde tipos internos e aceita tipo novo', () => {
    expect(automaticMessages([...types, 'NOVO']).map(item => item.type)).toEqual(['APPOINTMENT_CONFIRMATION', 'PATIENT_BIRTHDAY', 'NOVO'])
  })
  it('desliga na hora e mantém o modelo', async () => {
    const w = await show('marketing.view', 'marketing.edit')
    api.upsertMessageSetting.mockResolvedValue({ data: { type: 'APPOINTMENT_CONFIRMATION', isActive: false, template } })
    await box(w).setValue(false)
    await flushPromises()
    expect(api.upsertMessageSetting).toHaveBeenCalledWith({ type: 'APPOINTMENT_CONFIRMATION', templateId: 't1', isActive: false })
    expect(box(w).element.checked).toBe(false)
    expect(toast.success).toHaveBeenCalledWith('Consulta marcada: envio desligado.')
  })
  it('falha ao salvar: a chave volta e o erro aparece', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = await show('marketing.view', 'marketing.edit')
    api.upsertMessageSetting.mockRejectedValue({ response: { status: 500, data: {} } })
    await box(w).setValue(false)
    await flushPromises()
    expect(box(w).element.checked).toBe(true)
    expect(toast.error).toHaveBeenCalled()
  })
  it('sem texto, ligar abre a escolha em vez de salvar; escolher já liga', async () => {
    const w = await show('marketing.view', 'marketing.edit')
    expect(w.find('.picker').exists()).toBe(false)
    await w.find('input[aria-label="Enviar Aniversário"]').setValue(true)
    expect(w.find('.picker').exists()).toBe(true)
    await flushPromises()
    expect(w.find('input[aria-label="Enviar Aniversário"]').element.checked).toBe(false) // fechar sem escolher deixa desligada
    expect(api.upsertMessageSetting).not.toHaveBeenCalled()
    api.upsertMessageSetting.mockResolvedValue({ data: { type: 'PATIENT_BIRTHDAY', isActive: true, template } })
    w.findComponent(picker).vm.$emit('update:modelValue', 't1')
    await flushPromises()
    expect(api.upsertMessageSetting).toHaveBeenCalledWith({ type: 'PATIENT_BIRTHDAY', templateId: 't1', isActive: true })
  })
  it('trocar o texto de uma desligada não liga o envio', async () => {
    api.listMessageSettings.mockResolvedValue({ data: { availableTypes: types, settings: [{ type: 'APPOINTMENT_CONFIRMATION', isActive: false, template }] } })
    api.upsertMessageSetting.mockResolvedValue({ data: { type: 'APPOINTMENT_CONFIRMATION', isActive: false, template: { _id: 't2' } } })
    const w = await show('marketing.view', 'marketing.edit')
    w.findComponent(picker).vm.$emit('update:modelValue', 't2')
    await flushPromises()
    expect(api.upsertMessageSetting).toHaveBeenCalledWith({ type: 'APPOINTMENT_CONFIRMATION', templateId: 't2', isActive: false })
  })
  it('modelos fora do ar: não diz "Sem texto" e tenta de novo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api.listMessageTemplates.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    const w = await show('marketing.view', 'marketing.edit')
    expect(w.text()).not.toContain('Sem texto')
    expect(w.get('[role="alert"]').text()).toContain('Não carregou')
    await w.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(w.get('.phone-chat').text()).toContain('Olá!')
  })
  it('editar leva a mensagem junto e a volta abre a mesma', async () => {
    const w = await show('marketing.view', 'marketing.edit')
    await w.findAll('button').find(b => b.text() === 'Editar').trigger('click')
    expect(router.push).toHaveBeenCalledWith({ name: 'marketing-modelos', query: { editar: 't1', mensagem: 'APPOINTMENT_CONFIRMATION' } })
    route.query = { mensagem: 'PATIENT_BIRTHDAY' }
    expect((await show('marketing.view', 'marketing.edit')).get('.opened h2').text()).toBe('Aniversário')
  })
  it('avisa quando o WhatsApp não está conectado, inclusive com o QR Code esperando', async () => {
    const warn = async status => { api.checkWhatsAppStatus.mockResolvedValue({ data: { status } }); return (await show('marketing.view', 'marketing.conexao')).find('.connection-warning') }
    expect((await warn('CONNECTED')).exists()).toBe(false)
    expect((await warn('QRCODE')).text()).toContain('Falta terminar de conectar')
    expect((await warn('DISCONNECTED')).text()).toContain('desconectado')
  })
  it('só leitura mostra o estado, sem chave', async () => {
    const w = await show('marketing.view')
    expect(w.find('input[type=checkbox]').exists()).toBe(false)
    expect(w.text()).toContain('Ligada')
  })
})
