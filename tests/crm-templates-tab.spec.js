// Marketing → Modelos de mensagem: grupos, busca e exclusão. Docs: docs/modelos-whatsapp.md
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { usePermissionsStore } from '@/stores/permissions'
import * as api from '@/api/crm'
import { deleteWarning, groupTemplates, templateDetail } from '@/features/marketing/templateGroups'
import TemplatesTab from '@/views/pages/marketing/pages/TemplatesTab.vue'

vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
vi.mock('vue-router', async original => ({ ...await original(), useRoute: () => route, useRouter: () => router }))
const { route, router } = vi.hoisted(() => ({ route: { query: {} }, router: { push: vi.fn(), replace: vi.fn() } }))
vi.mock('@/api/crm', () => ({ listMessageTemplates: vi.fn(), deleteMessageTemplate: vi.fn(), getTemplateVariables: vi.fn().mockResolvedValue({ data: [] }) }))

const use = (type, isActive) => [{ source: 'automatic_message', id: type, type, name: type, isActive }]
const templates = [
  { _id: '1', name: 'Feriado', content: 'Olá, {primeiro_nome}!', usages: [] },
  { _id: '2', name: 'Orçamento', content: 'Segue', usages: use('BUDGET', false) },
  { _id: '3', name: 'Confirmação', content: 'Marcada', usages: use('APPOINTMENT_CONFIRMATION', true) },
]
async function show(...permissions) {
  usePermissionsStore().applyFromServer({ isOwner: false, permissions })
  const w = mount(TemplatesTab, { global: { stubs: { TemplateEditor: true, AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' } } } })
  await flushPromises()
  return w
}

describe('modelos de mensagem', () => {
  beforeEach(() => { vi.clearAllMocks(); route.query = {}; setActivePinia(createPinia()); api.listMessageTemplates.mockResolvedValue({ data: templates }) })

  it('separa em uso, desligado e sem uso, e busca sem acento', () => {
    expect(groupTemplates(templates).map(({ key, items }) => [key, items[0]._id])).toEqual([['on', '3'], ['off', '2'], ['free', '1']])
    expect(groupTemplates(templates, 'orcamento').flatMap(({ items }) => items.map(({ _id }) => _id))).toEqual(['2'])
    expect(templateDetail(templates[0])).toBe('Olá, Marina!')
  })
  it('sem permissão de editar, só mostra', async () => {
    const w = await show('marketing.view')
    expect(w.text()).toContain('Confirmação')
    expect(w.text()).not.toMatch(/Editar|Novo/)
  })
  it('a pergunta de excluir usa os nomes da tela e só então desliga o que usava', async () => {
    const w = await show('marketing.view', 'marketing.edit')
    const dialog = w.getComponent({ name: 'AppConfirmDialog' })
    await w.get('.dropdown-item.delete').trigger('click')
    expect(dialog.props('confirmLabel')).toBe('Excluir mesmo assim')
    expect(dialog.props('description')).toContain('Usado em: Consulta marcada.')
    expect(api.deleteMessageTemplate).not.toHaveBeenCalled()
    api.deleteMessageTemplate.mockResolvedValueOnce({})
    dialog.vm.$emit('confirm')
    await flushPromises()
    expect(api.deleteMessageTemplate).toHaveBeenCalledExactlyOnceWith('3', { unlink: true })
    expect(deleteWarning(templates[0])).toBe('')
  })
  it('lista velha: a API avisa o uso e a pessoa confirma de novo', async () => {
    api.listMessageTemplates.mockResolvedValue({ data: [templates[0]] })
    const w = await show('marketing.view', 'marketing.edit')
    api.deleteMessageTemplate.mockRejectedValueOnce({ response: { status: 409, data: { error: { code: 'TEMPLATE_IN_USE', message: 'Em uso agora.' } } } })
    const dialog = w.getComponent({ name: 'AppConfirmDialog' })
    await w.get('.dropdown-item.delete').trigger('click')
    expect(dialog.props('confirmLabel')).toBe('Excluir')
    dialog.vm.$emit('confirm')
    await flushPromises()
    expect(api.deleteMessageTemplate).toHaveBeenLastCalledWith('1', { unlink: false })
    expect(dialog.props('confirmLabel')).toBe('Excluir mesmo assim')
  })
  it('vindo de uma mensagem, salvar volta para ela', async () => {
    route.query = { editar: '3', mensagem: 'APPOINTMENT_CONFIRMATION' }
    const w = await show('marketing.view', 'marketing.edit')
    w.getComponent({ name: 'TemplateEditor' }).vm.$emit('save')
    expect(router.push).toHaveBeenCalledWith({ name: 'marketing-mensagens', query: { mensagem: 'APPOINTMENT_CONFIRMATION' } })
  })
})
