// Marketing → Mensagens automáticas. Docs: docs/mensagens-automaticas.md
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { usePermissionsStore } from '@/stores/permissions'
import { automaticMessages } from '@/features/marketing/automaticMessages'
import * as api from '@/api/crm'
import MessagesTab from '@/views/pages/marketing/pages/MessagesTab.vue'

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('vue-toastification', () => ({ useToast: () => toast }))
vi.mock('vue-router', async original => ({ ...await original(), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/api/crm', () => ({ listMessageSettings: vi.fn(), upsertMessageSetting: vi.fn(), listMessageTemplates: vi.fn() }))

const template = { _id: 't1', name: 'Consulta Confirmada', content: 'Olá!' }
const types = ['WORKFLOW_AUTOMATION', 'PATIENT_BIRTHDAY', 'APPOINTMENT_3_MINS_BEFORE', 'APPOINTMENT_CONFIRMATION']
const drawer = { name: 'AutomaticMessageDrawer', props: ['name'], emits: ['save', 'close'], template: '<div class="drawer">{{ name }}</div>' }
async function show(...permissions) {
  usePermissionsStore().applyFromServer({ isOwner: false, permissions })
  const w = mount(MessagesTab, { global: { stubs: { RouterLink: true, AutomaticMessageDrawer: drawer } } })
  await flushPromises()
  return w
}
const box = w => w.find('input[aria-label="Enviar Confirmação de Agendamento"]')

describe('mensagens automáticas', () => {
  beforeEach(() => {
    vi.clearAllMocks()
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
    expect(toast.success).toHaveBeenCalledWith('Confirmação de Agendamento: envio desligado.')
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
  it('sem modelo, ligar abre a escolha em vez de salvar', async () => {
    const w = await show('marketing.view', 'marketing.edit')
    await w.find('input[aria-label="Enviar Mensagem de Aniversário"]').setValue(true)
    expect(w.find('.drawer').text()).toBe('Mensagem de Aniversário')
    expect(api.upsertMessageSetting).not.toHaveBeenCalled()
  })
  it('só leitura mostra o estado, sem chave', async () => {
    const w = await show('marketing.view')
    expect(w.find('input[type=checkbox]').exists()).toBe(false)
    expect(w.text()).toContain('Ativo')
  })
})
