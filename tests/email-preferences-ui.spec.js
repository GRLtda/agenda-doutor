import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({
  api: { get: vi.fn(), put: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

vi.mock('@/api/emailPreferences', () => ({
  getEmailPreferences: () => mocks.api.get(),
  updateEmailPreferences: (payload) => mocks.api.put(payload),
}))
vi.mock('vue-toastification', () => ({ useToast: () => mocks.toast }))

import EmailPreferences from '@/components/profile/EmailPreferences.vue'

const snapshot = {
  types: [
    { type: 'password-reset', label: 'Código para redefinir a senha', description: 'Código de seis dígitos.', category: 'security', categoryLabel: 'Segurança e acesso', mandatory: true, userConfigurable: false, globallyEnabled: true, disabledByAdmin: false, stored: null, enabled: true },
    { type: 'platform-notice', label: 'Comunicados da plataforma', description: 'Comunicados oficiais.', category: 'announcement', categoryLabel: 'Comunicados', mandatory: false, userConfigurable: true, globallyEnabled: true, disabledByAdmin: false, stored: null, enabled: true },
    { type: 'whatsapp-disconnection', label: 'Desconexão do WhatsApp', description: 'Aviso de desconexão.', category: 'operational', categoryLabel: 'Operacionais', mandatory: false, userConfigurable: true, globallyEnabled: false, disabledByAdmin: true, stored: false, enabled: false },
  ],
  consent: { marketing: false, updatedAt: null },
}

let wrapper
const open = async () => {
  wrapper = mount(EmailPreferences)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  mocks.api.get.mockResolvedValue({ data: JSON.parse(JSON.stringify(snapshot)) })
  mocks.api.put.mockImplementation(async (payload) => ({ data: JSON.parse(JSON.stringify(snapshot)) }))
  mocks.toast.success.mockClear()
  mocks.toast.error.mockClear()
})

afterEach(() => wrapper?.unmount())

describe('preferências de e-mail', () => {
  it('agrupa por categoria e marca obrigatórios como sempre enviados', async () => {
    wrapper = await open()
    const text = wrapper.text()
    expect(text).toContain('Segurança e acesso')
    expect(text).toContain('Comunicados')
    expect(text).toContain('Sempre enviado: é essencial para a segurança da sua conta.')
  })

  it('tipo desativado pela administração aparece travado e preserva a escolha', async () => {
    wrapper = await open()
    const item = wrapper.findAll('.preference-item').find((item) => item.text().includes('Desconexão do WhatsApp'))
    expect(item.text()).toContain('Desativado pela administração. Sua escolha fica guardada')
    // Sem switch editável para o item travado.
    const switchesInItem = item.findAll('input[type="checkbox"]')
    expect(switchesInItem.length).toBe(0)
  })

  it('salva preferências escolhidas e mostra confirmação', async () => {
    mocks.api.put.mockImplementation(async () => ({ data: JSON.parse(JSON.stringify(snapshot)) }))
    wrapper = await open()
    // Desliga comunicados (começa ativado pelo padrão) e salva.
    const noticeItem = wrapper.findAll('.preference-item').find((item) => item.text().includes('Comunicados da plataforma'))
    await noticeItem.find('input[type="checkbox"]').setValue(false)
    const saveButton = wrapper.findAll('.preferences-footer button').find((button) => button.text().includes('Salvar'))
    await saveButton.trigger('click')
    await flushPromises()
    expect(mocks.api.put).toHaveBeenCalled()
    expect(mocks.toast.success).toHaveBeenCalledWith('Preferências de e-mail salvas!')
  })

  it('não salva quando não há mudanças', async () => {
    wrapper = await open()
    expect(wrapper.find('.preferences-footer').exists()).toBe(false)
  })

  it('falha de carregamento oferece tentar de novo', async () => {
    mocks.api.get.mockRejectedValueOnce(new Error('offline'))
    wrapper = await open()
    expect(wrapper.text()).toContain('Não foi possível carregar suas preferências de e-mail')
    const retry = wrapper.text().match(/Tentar de novo/)
    expect(retry).toBeTruthy()
  })

  it('erro de salvamento cai em toast amigável', async () => {
    mocks.api.put.mockRejectedValueOnce({ response: { data: { error: { message: 'Não foi possível salvar agora.' } } } })
    wrapper = await open()
    const noticeItem = wrapper.findAll('.preference-item').find((item) => item.text().includes('Comunicados da plataforma'))
    await noticeItem.find('input[type="checkbox"]').setValue(false)
    const saveButton = wrapper.findAll('.preferences-footer button').find((button) => button.text().includes('Salvar'))
    await saveButton.trigger('click')
    await flushPromises()
    expect(mocks.toast.error).toHaveBeenCalledWith('Não foi possível salvar agora.')
  })
})
